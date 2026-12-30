// @vitest-environment node
import { describe, it, expect } from "vitest";
import { captureMetaConsentEvidence } from "../../supabase/functions/_shared/caslEvidence";
import { observeMetaConsent } from "../../supabase/functions/_shared/metaLeadConsent";

const form = { formId: "100000000000001", version: "v1", email: { key: "email", text: "Email fixture" }, sms: { key: "sms", text: "SMS fixture" } };
const event = observeMetaConsent({
  id: "lead-test", form_id: form.formId, created_time: "2026-01-01T12:00:00Z",
  custom_disclaimer_responses: [{ checkbox_key: "email", is_checked: "1" }, { checkbox_key: "sms", is_checked: "1" }],
}, "lead-test", form)!;
const input = { observation: event, formSourceUrl: "https://graph.facebook.com/v25.0/100000000000001", channel: "email" as const, destination: "fixture@example.invalid", contractor_lead_id: "11111111-1111-4111-8111-111111111111" };

function database() {
  const rows = new Map<string, any>();
  let readError = false;
  let writes = 0;
  const db = { from: (table: string) => {
    expect(table).toBe("casl_consent_evidence");
    return {
      select: () => ({ eq: (_key: string, id: string) => ({ maybeSingle: async () => readError ? { data: null, error: { code: "read" } } : { data: rows.get(id) ?? null, error: null } }) }),
      insert: (row: any) => ({ select: () => ({ maybeSingle: async () => {
        if (rows.has(row.id)) return { data: null, error: { code: "23505" } };
        rows.set(row.id, row); writes++;
        return { data: { id: row.id }, error: null };
      } }) }),
    };
  }};
  return { db, rows, count: () => writes, failReads: () => { readError = true; } };
}
describe("Meta evidence replay", () => {
  it("does not reuse a prior implicit proof; captures only a pending explicit observation", async () => {
    const h = database();
    h.rows.set("old", { lawful_basis: "implicit_public_conspicuous", destination_normalized: input.destination });
    const r = await captureMetaConsentEvidence(h.db, input);
    expect(r.ok).toBe(true);
    expect(r.evidence_id).not.toBe("old");
    expect(h.rows.get(r.evidence_id!)).toMatchObject({ lawful_basis: "express_written", is_valid: false, source_type: "meta_lead_form", source_url: input.formSourceUrl });
    expect(h.rows.get(r.evidence_id!)).not.toHaveProperty("reviewer_id");
  });
  it("deduplicates simultaneous replays with the same event identity", async () => {
    const h = database();
    const results = await Promise.all([captureMetaConsentEvidence(h.db, input), captureMetaConsentEvidence(h.db, input)]);
    expect(results.every(r => r.ok)).toBe(true);
    expect(results[0].evidence_id).toBe(results[1].evidence_id);
    expect(h.count()).toBe(1);
  });
  it("records independent channel decisions", async () => {
    const h = database();
    const email = await captureMetaConsentEvidence(h.db, input);
    const sms = await captureMetaConsentEvidence(h.db, { ...input, channel: "phone_sms", destination: "+15145550123" });
    expect(email.ok && sms.ok).toBe(true);
    expect(email.evidence_id).not.toBe(sms.evidence_id);
    expect(h.count()).toBe(2);
  });
  it("rejects absent selections, changed destination or anchor, and invalidated replays", async () => {
    const h = database();
    const r = await captureMetaConsentEvidence(h.db, input);
    expect((await captureMetaConsentEvidence(h.db, { ...input, observation: { ...event, email: { ...event.email, decision: "missing" } } })).ok).toBe(false);
    expect((await captureMetaConsentEvidence(h.db, { ...input, destination: "other@example.invalid" })).ok).toBe(false);
    expect((await captureMetaConsentEvidence(h.db, { ...input, contractor_lead_id: "22222222-2222-4222-8222-222222222222" })).ok).toBe(false);
    h.rows.get(r.evidence_id!).invalidated_at = "2026-01-02T00:00:00Z";
    expect((await captureMetaConsentEvidence(h.db, input)).ok).toBe(false);
    expect(h.count()).toBe(1);
  });
  it("requires exact credential-free provenance matching the authenticated form", async () => {
    const h = database();
    for (const formSourceUrl of ["", "https://facebook.com", "https://graph.facebook.com/v25.0/100000000000002", input.formSourceUrl + "?access_token=synthetic", input.formSourceUrl + "#fragment", input.formSourceUrl.replace("https:", "http:"), "https://graph.facebook.com.example.invalid/v25.0/100000000000001"]) {
      expect((await captureMetaConsentEvidence(h.db, { ...input, formSourceUrl })).error).toBe("invalid_meta_form_source");
    }
    expect(h.count()).toBe(0);
    expect((await captureMetaConsentEvidence(h.db, input)).ok).toBe(true);
    expect((await captureMetaConsentEvidence(h.db, { ...input, formSourceUrl: input.formSourceUrl.replace("v25.0", "v26.0") })).error).toBe("meta_evidence_conflict");
    expect(h.count()).toBe(1);
  });
  it("preserves both checkbox decisions in the pending selected-channel evidence", async () => {
    const h = database();
    const observation = { ...event, sms: { ...event.sms, decision: "not_selected" as const } };
    const r = await captureMetaConsentEvidence(h.db, { ...input, observation });
    expect(r.ok).toBe(true);
    const proof = JSON.parse(h.rows.get(r.evidence_id!).business_relevance_explanation);
    expect(proof.channel_decisions.email.decision).toBe("selected");
    expect(proof.channel_decisions.phone_sms.decision).toBe("not_selected");
    expect((await captureMetaConsentEvidence(h.db, { ...input, observation, channel: "phone_sms", destination: "+15145550123" })).ok).toBe(false);
    expect(h.count()).toBe(1);
  });
  it("fails closed when the canonical evidence table cannot be read", async () => {
    const h = database(); h.failReads();
    expect((await captureMetaConsentEvidence(h.db, input)).ok).toBe(false);
    expect(h.count()).toBe(0);
  });
});
