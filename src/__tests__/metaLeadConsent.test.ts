import { describe, it, expect } from "vitest";
import { observeMetaConsent } from "../../supabase/functions/_shared/metaLeadConsent";

const form = {
  formId: "form-test",
  version: "fixture-v1",
  email: { key: "email_optional", text: "Email choice fixture" },
  sms: { key: "sms_optional", text: "SMS choice fixture" },
};
const payload = {
  id: "lead-test",
  form_id: form.formId,
  created_time: "2026-01-01T12:00:00Z",
};
const observe = (responses: unknown) => observeMetaConsent({
  ...payload, custom_disclaimer_responses: responses,
}, payload.id, form);
describe("Meta checkbox observations", () => {
  it("reads documented Graph string values independently", () => {
    const value = observe([
      { checkbox_key: form.email.key, is_checked: "1" },
      { checkbox_key: form.sms.key, is_checked: "" },
    ]);
    expect(value?.email.decision).toBe("selected");
    expect(value?.sms.decision).toBe("not_selected");
    expect(value?.email.text).toBe(form.email.text);
    expect(value?.version).toBe(form.version);
    expect(value?.submittedAt).toBe("2026-01-01T12:00:00.000Z");
  });
  it("reads boolean test values without granting the other channel", () => {
    expect(observe([{ checkbox_key: form.sms.key, is_checked: true }])?.sms.decision).toBe("selected");
    expect(observe([{ checkbox_key: form.sms.key, is_checked: true }])?.email.decision).toBe("missing");
  });
  it("does not infer consent from contact fields or absent answers", () => {
    const value = observeMetaConsent({ ...payload, field_data: [{ name: "email", values: ["example@example.invalid"] }] }, payload.id, form);
    expect(value?.email.decision).toBe("missing");
    expect(value?.sms.decision).toBe("missing");
    expect(observe([])?.email.decision).toBe("missing");
  });
  it("rejects duplicate and ambiguous checkbox answers", () => {
    expect(observe([{ checkbox_key: form.email.key, is_checked: "1" }, { checkbox_key: form.email.key, is_checked: "" }])?.email.decision).toBe("invalid");
    for (const value of ["true", "yes", 1, null, undefined]) {
      expect(observe([{ checkbox_key: form.email.key, is_checked: value }])?.email.decision).toBe("invalid");
    }
    expect(observe({ email_optional: true })?.email.decision).toBe("invalid");
  });
  it("rejects wrong lead, wrong form, missing date or ambiguous configuration", () => {
    expect(observeMetaConsent(payload, "other-lead", form)).toBeNull();
    expect(observeMetaConsent({ ...payload, form_id: "other-form" }, payload.id, form)).toBeNull();
    expect(observeMetaConsent({ ...payload, created_time: "bad" }, payload.id, form)).toBeNull();
    expect(observeMetaConsent(payload, payload.id, { ...form, sms: form.email })).toBeNull();
    expect(observeMetaConsent(payload, payload.id, { ...form, version: "" })).toBeNull();
  });
});
