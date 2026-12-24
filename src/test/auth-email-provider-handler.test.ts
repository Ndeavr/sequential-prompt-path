import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { emailProviderResult } from "../../supabase/functions/_shared/emailProviderResult";

function harness(status: number, body: unknown) {
  let handler: ((request: Request) => Promise<Response>) | undefined;
  const logs: any[] = [];
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  const db = { from() { const q: any = {}; for (const method of ["select", "eq", "limit"]) q[method] = () => q;
    q.maybeSingle = async () => ({ data: logs.find(row => row.status === "sent") ?? null, error: null });
    q.insert = async (row: unknown) => { logs.push(row); return { error: null }; }; return q;
  } };
  const source = readFileSync("supabase/functions/auth-email-hook/index.ts", "utf8").replace(/^import[^\n]*\n/gm, "");
  const templates = Object.fromEntries(["SignupEmail", "InviteEmail", "MagicLinkEmail", "RecoveryEmail", "EmailChangeEmail", "ReauthenticationEmail"].map(name => [name, () => null]));
  runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText, {
    ...templates, React: { createElement: () => null }, renderAsync: async () => "synthetic email", parseEmailWebhookPayload: () => null,
    WebhookError: class extends Error {}, verifyWebhookRequest: async () => ({ payload: { run_id: "synthetic-hook-run", version: "1", data: { action_type: "magiclink", email: "qa@example.test", url: "https://example.test/confirm" } } }),
    Deno: { env: { get: () => "synthetic-only" }, serve: (fn: typeof handler) => { handler = fn; } }, createClient: () => db,
    Request, Response, URL, console, fetch, emailProviderResult,
  });
  return { fetch, logs, run: async () => { if (!handler) throw new Error("Missing handler"); const res = await handler(new Request("https://example.test/hook", { method: "POST" })); return { status: res.status, body: await res.json() }; } };
}
describe("existing auth email hook, provider intercepted", () => {
  it("returns permanent refusal without retries or successful-send records", async () => {
    const h = harness(401, { message: "API key invalid" });
    expect(await h.run()).toMatchObject({ status: 401, body: { retryable: false } });
    expect(h.fetch).toHaveBeenCalledTimes(1);
    expect(h.logs.some(row => row.status === "sent")).toBe(false);
  });
  it("records acceptance with its provider id, never delivered, and replays without sending", async () => {
    const h = harness(200, { id: "synthetic-provider-id" });
    expect(await h.run()).toMatchObject({ status: 200, body: { sent: true, delivered: false } });
    expect(h.logs.find(row => row.status === "sent").metadata.resend_id).toBe("synthetic-provider-id");
    expect(await h.run()).toMatchObject({ body: { replayed: true, delivered: false } });
    expect(h.fetch).toHaveBeenCalledTimes(1);
  });
});