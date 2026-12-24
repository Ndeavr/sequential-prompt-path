// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";
import ts from "typescript";
import { z } from "zod";
import { describe, expect, it } from "vitest";

function harness({ failRead = false, failWrite = false, failConfirm = false, count = 0 } = {}) {
  const rows = new Map<string, any>();
  let writes = 0;
  let reads = 0;
  const db = { from: () => {
    let id = "";
    const q: any = {
      select: () => q, eq: (key: string, value: string) => { if (key === "id") id = value; return q; },
      contains: () => q, gte: async () => ({ count, error: failRead ? {} : null }),
      maybeSingle: async () => { reads++; return { data: rows.get(id) || null, error: failRead || (failConfirm && reads > 1) ? {} : null }; },
      upsert: async (row: any, options: any) => {
        if (failWrite) return { error: {} };
        if (!rows.has(row.id) || !options.ignoreDuplicates) { writes++; rows.set(row.id, { ...row, reference_code: "UNP-TEST-000001" }); }
        return { error: null };
      },
    };
    return q;
  } };
  const source = readFileSync("supabase/functions/process-form-submission/launchNotification.ts", "utf8").replace(/^import .*;\n/gm, "");
  const context: any = { exports: {}, z, crypto: webcrypto, TextEncoder, Response, Date };
  runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, context);
  const body = { action: "capture_launch_notification", first_name: "Test", email: "qa@example.invalid", source_page: "/reno-bulles", locale: "fr", consent: true, hp: "" };
  const run = (changes = {}, origin = "https://unpro.ca") => context.exports.captureLaunchNotification(new Request("https://synthetic.test", { headers: { Origin: origin } }), { ...body, ...changes }, db) as Promise<Response>;
  return { run, rows, writes: () => writes };
}

describe("existing form register launch capture (real handler, isolated storage)", () => {
  it("rejects an unapproved origin before writing", async () => { const h = harness(); expect((await h.run({}, "https://evil.invalid")).status).toBe(403); expect(h.writes()).toBe(0); });
  it("requires explicit consent", async () => { const h = harness(); expect((await h.run({ consent: false })).status).toBe(400); expect(h.writes()).toBe(0); });
  it("rejects a sensitive source instead of storing it", async () => { const h = harness(); expect((await h.run({ source_page: "/reno-bulles?token=private" })).status).toBe(400); expect(h.writes()).toBe(0); });
  it("rejects invalid email and honeypots without fake success", async () => { const h = harness(); expect((await h.run({ email: "bad" })).status).toBe(400); expect((await h.run({ hp: "bot" })).status).toBe(422); expect(h.writes()).toBe(0); });
  it("fails closed on a dedupe read failure", async () => { const h = harness({ failRead: true }); expect((await h.run()).status).toBe(503); expect(h.writes()).toBe(0); });
  it("bounds capture at five new requests per IP per hour", async () => { const h = harness({ count: 5 }); expect((await h.run()).status).toBe(429); expect(h.writes()).toBe(0); });
  it("does not confirm a failed write", async () => { const h = harness({ failWrite: true }); expect((await h.run()).status).toBe(503); });
  it("does not confirm an unreadable persisted receipt", async () => { const h = harness({ failConfirm: true }); expect((await h.run()).status).toBe(503); });
  it("persists only scoped notification consent without enqueueing or promotion", async () => {
    const h = harness(); const r = await h.run(); expect(r.status).toBe(200); expect(await r.json()).toEqual({ ok: true, reference_code: "UNP-TEST-000001" });
    const [row] = [...h.rows.values()];
    expect(row.status).toBe("notification_requested");
    expect(row.payload.consent_scope).toBe("one_launch_notification");
    expect(row.payload.marketing_opt_in).toBe(false);
    expect(row.source_page).toBe("/reno-bulles");
    expect(row.phone).toBeUndefined();
    expect(row.payload.reviewer_id).toBeUndefined();
  });
  it("deduplicates concurrent submissions and reload retries by primary key", async () => {
    const h = harness(); const results = await Promise.all([h.run(), h.run(), h.run()]);
    expect(results.map(r => r.status)).toEqual([200, 200, 200]);
    expect((await h.run()).status).toBe(200);
    expect(h.writes()).toBe(1); expect(h.rows.size).toBe(1);
  });
  it("the actual generic form processor refuses launch opt-ins before any send or update", async () => {
    let handler: ((req: Request) => Promise<Response>) | undefined;
    let writes = 0;
    const q: any = { select: () => q, eq: () => q,
      maybeSingle: async () => ({ data: { form_type: "launch_notification" }, error: null }),
      update: () => { writes++; throw new Error("unexpected update"); },
      insert: () => { writes++; throw new Error("unexpected insert"); },
    };
    const source = readFileSync("supabase/functions/process-form-submission/index.ts", "utf8").replace(/^import .*\n/gm, "");
    runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText, {
      Deno: { env: { get: () => "synthetic" }, serve: (f: typeof handler) => { handler = f; } },
      createClient: () => ({ from: () => q }), Response, console,
    });
    if (!handler) throw new Error("missing handler");
    const response = await handler(new Request("https://synthetic.test", { method: "POST", body: JSON.stringify({ submission_id: "synthetic-id" }) }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "launch_notification_not_open" });
    expect(writes).toBe(0);
  });
});