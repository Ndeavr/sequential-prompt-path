/** Parse checkbox observations from an already authenticated Meta Graph API response.
 * This is not a webhook verifier, CRM writer, or permission to send.
 * The caller must bind the form ID and checkbox definitions to an approved,
 * immutable form version retrieved through the authorized provider account.
 */
export type CheckboxDefinition = Readonly<{ key: string; text: string }>;
export type ApprovedMetaForm = Readonly<{
  formId: string;
  version: string;
  email: CheckboxDefinition;
  sms: CheckboxDefinition;
}>;
type Decision = "selected" | "not_selected" | "missing" | "invalid";
type Observation = Readonly<{
  key: string;
  text: string;
  decision: Decision;
}>;
export type MetaConsentObservation = Readonly<{
  provider: "meta";
  leadId: string;
  formId: string;
  version: string;
  submittedAt: string;
  email: Observation;
  sms: Observation;
}>;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const nonempty = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
function decision(responses: unknown, key: string): Decision {
  if (responses === undefined || responses === null) return "missing";
  if (!Array.isArray(responses)) return "invalid";
  const matches = responses.filter((row: unknown) => record(row) && row.checkbox_key === key);
  if (matches.length === 0) return "missing";
  if (matches.length !== 1) return "invalid";
  const value: unknown = matches[0].is_checked;
  if (value === "1" || value === true) return "selected";
  if (value === "" || value === "0" || value === false) return "not_selected";
  return "invalid";
}
export function observeMetaConsent(
  payload: unknown,
  expectedLeadId: string,
  form: ApprovedMetaForm,
): MetaConsentObservation | null {
  if (!record(payload) || !nonempty(expectedLeadId) ||
      payload.id !== expectedLeadId || !nonempty(form.formId) ||
      payload.form_id !== form.formId || !nonempty(form.version) ||
      !nonempty(form.email.key) || !nonempty(form.sms.key) ||
      form.email.key === form.sms.key ||
      !nonempty(form.email.text) || !nonempty(form.sms.text) ||
      !nonempty(payload.created_time)) return null;
  const submitted = Date.parse(payload.created_time);
  if (!Number.isFinite(submitted)) return null;
  const observe = (definition: CheckboxDefinition): Observation => ({
    key: definition.key,
    text: definition.text,
    decision: decision(payload.custom_disclaimer_responses, definition.key),
  });
  return {
    provider: "meta",
    leadId: expectedLeadId,
    formId: form.formId,
    version: form.version,
    submittedAt: new Date(submitted).toISOString(),
    email: observe(form.email),
    sms: observe(form.sms),
  };
}
