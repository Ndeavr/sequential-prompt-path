// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const SID = "SM" + "a".repeat(32);
const PHONE = "+15145550123";
const ENV: Record<string, string> = {
  LOVABLE_API_KEY: "k", TWILIO_API_KEY: "t", TWILIO_FROM_NUMBER: "+15145550100",
  SUPABASE_URL: "https://example.test", SUPABASE_SERVICE_ROLE_KEY: "s",
  TWILIO_MESSAGING_SERVICE_SID: "MG" + "b".repeat(32),
};

type Opts = {
  env?: Record<string, string | undefined>;
  twilio?: { status: number; body: unknown } | "throw";
  limits?: Record<string, { count: number; window_start: string }>;
  insertError?: boolean;
  limitReadError?: boolean;
};

function load(o: Opts = {}) {
  const env = { ...ENV, ...(o.env ?? {}) };
  const sends: URLSearchParams[] = [];
  const logs: string[] = [];
  const rows: Record<string, any[]> = { otp_codes: [], sms_messages: [], otp_rate_limits: [] };
  const revoked: any[] = [];
  const sb = { from(table: string) {
    const c: any = {}; let key = ""; let upd: any = null; const filters: Record<string, unknown> = {};
    c.select = () => c; c.is = () => c;
    c.eq = (k: string, v: unknown) => { filters[k] = v; if (k === "key") key = String(v); return c; };
    c.update = (v: any) => { upd = v; return c; };
    c.insert = (v: any) => { rows[table].push(v); return Promise.resolve({ error: table === "otp_codes" && o.insertError ? { message: "x" } : null }); };
    c.maybeSingle = async () => o.limitReadError ? { data: null, error: { message: "x" } } : { data: o.limits?.[key] ?? null, error: null };
    c.then = (r: any) => { if (upd && table === "otp_codes" && filters.code_hash) revoked.push(filters.code_hash); return Promise.resolve({ data: null, error: null }).then(r); };
    return c;
  } };
  let handler: (req: Request) => Promise<Response> = async () => new Response();
  const src = readFileSync("supabase/functions/send-otp/index.ts", "utf8").replace(/^import[\s\S]*?;\n/gm, "");
  const collect = (...a: unknown[]) => logs.push(a.map(String).join(" "));
  runInNewContext(ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText, {
    serve: (h: any) => { handler = h; }, createClient: () => sb,
    Deno: { env: { get: (k: string) => env[k] } },
    fetch: async (_u: string, init: any) => {
      sends.push(init.body as URLSearchParams);
      if (o.twilio === "throw") throw new Error("net");
      const t = o.twilio ?? { status: 201, body: { sid: SID, status: "accepted" } };
      return new Response(JSON.stringify(t.body), { status: t.status });
    },
    crypto: webcrypto, TextEncoder, Uint8Array, Uint32Array, Response, URLSearchParams, Date, Set, Number, Array, JSON,
    console: { error: collect, log: collect, warn: collect },
  });
  const call = async (body: unknown = { phone: PHONE }, method = "POST") => {
    const res = await handler(new Request("https://example.test/send-otp", {
      method, headers: { "content-type": "application/json" }, body: method === "POST" ? JSON.stringify(body) : undefined,
    }));
    return { status: res.status, json: await res.json() };
  };
  return { call, sends, logs, rows, revoked };
}

const FALLBACK = (code: string) => ({ ok: false, fallback: true, code });
const codeOf = (h: ReturnType<typeof load>) => h.sends[0].get("Body")!.match(/\d{6}/)![0];

describe("send-otp response contract", () => {
  it("link mode answers delivery:link and texts a sign-in link, never a six-digit code", async () => {
    const h = load();
    expect(await h.call({ phone: PHONE, delivery: "link" })).toEqual({ status: 200, json: { ok: true, delivery: "link" } });
    expect(h.sends).toHaveLength(1);
    const body = h.sends[0].get("Body")!;
    expect(body).toMatch(/^UNPRO : connexion https:\/\/unpro\.ca\/login#sms=[0-9a-f-]{36} /);
    expect(body).not.toMatch(/\b\d{6}\b/);
    expect(h.logs.join(" ")).not.toMatch(/#sms=/);
    expect(h.revoked).toHaveLength(0);
  });

  it("answers ok:true only when the provider accepts and returns a message id", async () => {
    const h = load();
    // Le mode d'envoi fait partie du contrat : l'écran sait s'il attend un code ou un lien.
    expect(await h.call()).toEqual({ status: 200, json: { ok: true, delivery: "code" } });
    expect(h.sends).toHaveLength(1);
    expect(h.sends[0].get("Body")).toMatch(/\b\d{6}\b/);
    expect(h.sends[0].get("From")).toBe(ENV.TWILIO_FROM_NUMBER);
    expect(h.sends[0].has("MessagingServiceSid")).toBe(false);
    expect(h.revoked).toHaveLength(0);
  });

  it("sends one short GSM-7 segment without emoji", async () => {
    const h = load(); await h.call();
    const body = h.sends[0].get("Body")!;
    expect(body.length).toBeLessThanOrEqual(160);
    expect(body).toMatch(/^[A-Za-z0-9 .:,!?'-]+$/);
    expect(body.startsWith("UNPRO")).toBe(true);
  });

  it.each([
    ["provider refusal", { twilio: { status: 400, body: { code: 21704, message: "x" } } }, "unavailable"],
    ["missing message id", { twilio: { status: 201, body: { status: "accepted" } } }, "unavailable"],
    ["failed status with an id", { twilio: { status: 201, body: { sid: SID, status: "failed", error_code: 21704 } } }, "unavailable"],
    ["provider limit", { twilio: { status: 429, body: { code: 20429 } } }, "rate_limit"],
    ["network failure", { twilio: "throw" as const }, "unavailable"],
  ])("falls back on %s and revokes the unsent code", async (_n, opts, code) => {
    const h = load(opts as Opts);
    expect(await h.call()).toEqual({ status: 200, json: FALLBACK(code) });
    expect(h.revoked).toHaveLength(1);
    expect(h.rows.sms_messages.at(-1).status).toBe("failed");
  });

  it.each([
    ["phone limit", { limits: { [`phone:${PHONE}`]: { count: 3, window_start: new Date().toISOString() } } }, "rate_limit"],
    ["address limit", { limits: { "ip:unknown": { count: 10, window_start: new Date().toISOString() } } }, "rate_limit"],
    ["limit read failure", { limitReadError: true }, "unavailable"],
    ["code storage failure", { insertError: true }, "unavailable"],
    ["missing sender", { env: { TWILIO_FROM_NUMBER: undefined } }, "unavailable"],
    ["missing connection", { env: { TWILIO_API_KEY: undefined } }, "unavailable"],
  ])("falls back on %s without contacting the provider", async (_n, opts, code) => {
    const h = load(opts as Opts);
    expect(await h.call()).toEqual({ status: 200, json: FALLBACK(code) });
    expect(h.sends).toHaveLength(0);
  });

  it("falls back on an invalid number or method without sending", async () => {
    const h = load();
    expect(await h.call({ phone: "123" })).toEqual({ status: 200, json: FALLBACK("unavailable") });
    expect(await h.call({}, "GET")).toEqual({ status: 200, json: FALLBACK("unavailable") });
    expect(h.sends).toHaveLength(0);
  });

  it("never writes the code or the full number to logs or the message journal", async () => {
    for (const opts of [{}, { twilio: { status: 400, body: { code: 21704, message: PHONE } } }] as Opts[]) {
      const h = load(opts); await h.call();
      const code = codeOf(h);
      const trace = h.logs.join("\n") + JSON.stringify(h.rows.sms_messages.map((r) => r.message_body));
      expect(trace).not.toContain(code);
      expect(h.logs.join("\n")).not.toContain(PHONE);
      expect(h.rows.otp_codes[0].code_hash).not.toContain(code);
    }
  });
});
