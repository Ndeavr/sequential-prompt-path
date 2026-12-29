import { describe, it, expect } from "vitest";
import { classifyKeyDiagnose } from "../../supabase/functions/_shared/providerHealthSemantics";

const SEND_ONLY = '{"statusCode":401,"message":"This API key is restricted to only send emails","name":"restricted_api_key"}';
const INVALID = '{"statusCode":401,"message":"API key is invalid","name":"validation_error"}';
const base = { present: true, gatewayKey: true, hasWhitespace: false };

describe("resend-key-diagnose classification", () => {
  it("401 send-only on both probes => send_only_scope_unverified_send, domain UNKNOWN, never gateway_unreachable", () => {
    const v = classifyKeyDiagnose({ ...base, apiKeys: { status: 401, body: SEND_ONLY }, domains: { status: 401, body: SEND_ONLY } });
    expect(v.root_cause).toBe("send_only_scope_unverified_send");
    expect(v.domain_state).toBe("unknown");
    expect(v.repair).not.toMatch(/Full access|reconnect|Rotate/i);
  });
  it("401 invalid => auth rejected, not healthy", () => {
    const v = classifyKeyDiagnose({ ...base, apiKeys: { status: 401, body: INVALID }, domains: { status: 401, body: INVALID } });
    expect(v.root_cause).toBe("gateway_auth_rejected");
  });
  it("mixed send-only + invalid stays a failure", () => {
    const v = classifyKeyDiagnose({ ...base, apiKeys: { status: 401, body: SEND_ONLY }, domains: { status: 401, body: INVALID } });
    expect(v.root_cause).toBe("gateway_auth_rejected");
  });
  it("200 with verified domain => ok_gateway", () => {
    const v = classifyKeyDiagnose({ ...base, apiKeys: { status: 200 }, domains: { status: 200, verified: "unpro.ca" } });
    expect(v).toMatchObject({ root_cause: "ok_gateway", domain_state: "verified" });
  });
  it("200 without verified domain => no_verified_domain", () => {
    const v = classifyKeyDiagnose({ ...base, apiKeys: { status: 200 }, domains: { status: 200, verified: null } });
    expect(v.root_cause).toBe("no_verified_domain");
  });
});

import { classifyResendAuthProbe, classifyResendProbe } from "../../supabase/functions/_shared/providerHealthSemantics";

describe("Resend — sonde d'authentification sans envoi", () => {
  it("un refus de validation d'une demande vide prouve que la clé est acceptée", () => {
    expect(classifyResendAuthProbe(422, '{"statusCode":422,"message":"Missing `to` field.","name":"missing_required_field"}')).toBe("authenticated");
    expect(classifyResendAuthProbe(422, { name: "validation_error", message: "Invalid `from` field." })).toBe("authenticated");
  });
  it("401/403 ou clé invalide : refusé; tout autre état reste inconnu, jamais « ok »", () => {
    expect(classifyResendAuthProbe(401, INVALID)).toBe("rejected");
    expect(classifyResendAuthProbe(403, "{}")).toBe("rejected");
    expect(classifyResendAuthProbe(400, INVALID)).toBe("rejected");
    expect(classifyResendAuthProbe(200, "{}")).toBe("unknown");
    expect(classifyResendAuthProbe(500, "boom")).toBe("unknown");
    expect(classifyResendAuthProbe(null, null)).toBe("unknown");
    expect(classifyResendAuthProbe(422, "unrelated")).toBe("unknown");
  });
  it("96 lectures de domaines refusées à une clé d'envoi restreinte ne sont pas 96 envois échoués", () => {
    const v = classifyResendProbe({ keyPresent: true, httpStatus: 401, responseBody: SEND_ONLY });
    expect(v).toMatchObject({ code: "SENDING_CAPABLE_RESTRICTED_KEY", hard_block: false });
    expect(classifyResendProbe({ keyPresent: true, httpStatus: 401, responseBody: INVALID })).toMatchObject({ code: "INVALID_AUTH", hard_block: true });
  });
});
