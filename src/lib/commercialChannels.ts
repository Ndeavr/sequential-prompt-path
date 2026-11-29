export interface ChannelEvidence {
  email: string | null; mobile_phone: string | null; phone: string | null;
  email_suppressed: boolean | null; phone_suppressed: boolean | null;
  valid_email_evidence_count: number | null; valid_phone_evidence_count: number | null;
  compliance_review_required: boolean | null; last_sms_at: string | null;
}
export function commercialChannelStatus(r: ChannelEvidence, channel: "email" | "sms", now = Date.now()) {
  if (channel === "email" ? r.email_suppressed : r.phone_suppressed) return { status: "exclu", reason: "Désabonnement / suppression" };
  if (!(channel === "email" ? r.email : r.mobile_phone)) return { status: "a_revoir", reason: channel === "email" ? "Courriel absent" : "Mobile confirmé absent" };
  if (channel === "sms" && r.last_sms_at && now - Date.parse(r.last_sms_at) < 30 * 86400_000) return { status: "a_revoir", reason: "Délai SMS de 30 jours" };
  if (r.compliance_review_required) return { status: "a_revoir", reason: "Conformité à vérifier" };
  if (!(channel === "email" ? r.valid_email_evidence_count : r.valid_phone_evidence_count)) return { status: "a_revoir", reason: "Preuve validée manquante" };
  return { status: "admissible", reason: "Preuve du canal présente; contrôle final d’envoi requis" };
}