import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { probeResendHealth } from "../../supabase/functions/_shared/resendHealthProbe";

const SEND_ONLY = '{"statusCode":401,"message":"This API key is restricted to only send emails","name":"restricted_api_key"}';
const INVALID = '{"statusCode":401,"message":"API key is invalid","name":"validation_error"}';
const MISSING_FIELD = '{"statusCode":422,"message":"Missing `to` field.","name":"missing_required_field"}';
const DOMAINS = (status: string) => JSON.stringify({ data: [{ name: "mail.example.test", status }] });

type Call = { url: string; method: string; headers: Record<string, string>; body?: string };
function fakeFetch(routes: Record<string, [number, string] | Error>) {
  const calls: Call[] = [];
  const impl = async (url: string, init: RequestInit = {}) => {
    const method = (init.method ?? "GET").toUpperCase();
    calls.push({ url, method, headers: init.headers as Record<string, string>, body: init.body as string | undefined });
    const hit = routes[`${method} ${new URL(url).pathname.replace(/^\/resend/, "")}`];
    if (!hit) throw new Error("unexpected call");
    if (hit instanceof Error) throw hit;
    return new Response(hit[1], { status: hit[0] });
  };
  return { impl, calls };
}

describe("shared Resend health probe", () => {
  it("routes a connector key through the gateway and never to the provider directly", async () => {
    const f = fakeFetch({ "GET /domains": [200, DOMAINS("verified")] });
    const h = await probeResendHealth({ resendKey: "lovc_synthetic", lovableKey: "gateway-synthetic", fetchImpl: f.impl });
    expect(f.calls[0].url).toBe("https://connector-gateway.lovable.dev/resend/domains");
    expect(f.calls[0].headers["X-Connection-Api-Key"]).toBe("lovc_synthetic");
    expect(h).toMatchObject({ level: "green", code: "OK", auth: "authenticated", route: "lovable_gateway", delivery_confirmed: false });
  });
  it("routes a native key to the provider", async () => {
    const f = fakeFetch({ "GET /domains": [200, DOMAINS("verified")] });
    const h = await probeResendHealth({ resendKey: "re_synthetic", fetchImpl: f.impl });
    expect(f.calls[0].url).toBe("https://api.resend.com/domains");
    expect(h.route).toBe("resend_direct");
  });
  it("send-only key: authenticated by the empty-body probe, yellow, never green, nothing sent", async () => {
    const f = fakeFetch({ "GET /domains": [401, SEND_ONLY], "POST /emails": [422, MISSING_FIELD] });
    const h = await probeResendHealth({ resendKey: "lovc_synthetic", lovableKey: "g", fetchImpl: f.impl });
    expect(h).toMatchObject({ level: "yellow", code: "SENDING_CAPABLE_RESTRICTED_KEY", auth: "authenticated", introspection_available: false, http_status: 401, auth_probe_http_status: 422 });
    expect(f.calls[1].body).toBe("{}");
  });
  it("send-only read refusal followed by a refused send credential is red", async () => {
    const f = fakeFetch({ "GET /domains": [401, SEND_ONLY], "POST /emails": [401, INVALID] });
    const h = await probeResendHealth({ resendKey: "lovc_synthetic", lovableKey: "g", fetchImpl: f.impl });
    expect(h).toMatchObject({ level: "red", code: "INVALID_AUTH", auth: "rejected" });
  });
  it("send-only with an inconclusive auth probe stays unknown, not authenticated", async () => {
    const f = fakeFetch({ "GET /domains": [401, SEND_ONLY], "POST /emails": [500, "oops"] });
    const h = await probeResendHealth({ resendKey: "lovc_synthetic", lovableKey: "g", fetchImpl: f.impl });
    expect(h).toMatchObject({ level: "yellow", code: "AUTH_UNKNOWN", auth: "unknown" });
  });
  it("an ordinary 401 is a refused credential and makes no second call", async () => {
    const f = fakeFetch({ "GET /domains": [401, INVALID] });
    const h = await probeResendHealth({ resendKey: "re_synthetic", fetchImpl: f.impl });
    expect(h).toMatchObject({ level: "red", code: "INVALID_AUTH", auth: "rejected" });
    expect(f.calls).toHaveLength(1);
  });
  it("accepted key without a verified domain is not green", async () => {
    const f = fakeFetch({ "GET /domains": [200, DOMAINS("not_started")] });
    const h = await probeResendHealth({ resendKey: "re_synthetic", fetchImpl: f.impl });
    expect(h).toMatchObject({ level: "yellow", code: "NO_VERIFIED_DOMAIN", auth: "authenticated" });
  });
  it("network failure and provider outage are never green", async () => {
    const net = await probeResendHealth({ resendKey: "re_synthetic", fetchImpl: fakeFetch({ "GET /domains": new Error("down") }).impl });
    expect(net).toMatchObject({ level: "yellow", code: "UNKNOWN_STATE", auth: "unknown" });
    const out = await probeResendHealth({ resendKey: "re_synthetic", fetchImpl: fakeFetch({ "GET /domains": [503, "x"] }).impl });
    expect(out).toMatchObject({ level: "red", code: "PROVIDER_FAILURE" });
  });
  it("missing key or missing gateway key is red without any call", async () => {
    const f = fakeFetch({});
    expect((await probeResendHealth({ resendKey: "", fetchImpl: f.impl })).code).toBe("MISSING_CREDENTIALS");
    expect((await probeResendHealth({ resendKey: "lovc_synthetic", lovableKey: "", fetchImpl: f.impl })).code).toBe("MISSING_GATEWAY_KEY");
    expect(f.calls).toHaveLength(0);
  });
  it("never returns anything derived from the key", async () => {
    const f = fakeFetch({ "GET /domains": [401, SEND_ONLY], "POST /emails": [422, MISSING_FIELD] });
    const h = await probeResendHealth({ resendKey: "lovc_SECRETVALUE", lovableKey: "GATEWAYSECRET", fetchImpl: f.impl });
    expect(JSON.stringify(h)).not.toMatch(/SECRETVALUE|GATEWAYSECRET|lovc_/);
  });
  it("health surfaces use the shared probe and expose no key fragment", () => {
    for (const fn of ["system-health-probe", "check-outbound-health", "founder-health-snapshot", "auto-repair-tick"]) {
      const src = readFileSync(`supabase/functions/${fn}/index.ts`, "utf8");
      expect(src, fn).toContain("probeResendHealth(");
      expect(src, fn).not.toContain("api.resend.com/domains");
    }
    for (const fn of ["provider-health-check", "email-sender-health", "email-health-v2", "outreach-repair-messaging", "outreach-health-agent"]) {
      const src = readFileSync(`supabase/functions/${fn}/index.ts`, "utf8");
      expect(src, fn).not.toMatch(/key_prefix|first4|last4|RESEND_KEY\.slice|resendKey\.slice|key\.slice/);
    }
  });
});
