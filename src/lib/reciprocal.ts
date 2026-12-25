import { supabase } from "@/integrations/supabase/client";
export const stages = {
  pending: ["Accord en attente", "Awaiting consent"],
  consented: ["Recherche autorisée", "Search authorized"],
  declined: ["Demande déclinée", "Declined"],
  withdrawn: ["Accord retiré", "Consent withdrawn"],
  booked: ["Rendez-vous lié", "Appointment linked"],
  signed: ["Contrat signé", "Contract signed"],
  lost: ["Sans contrat", "No contract"],
  cancelled: ["Annulé", "Cancelled"],
};
export type Stage = keyof typeof stages;
export type RecordView = {
  reference: string;
  stage: Stage;
  appointment_id?: string;
  contract_reference?: string;
  credit_status: string;
};
export type Project = {
  stage: Stage;
  service: string;
  city: string;
  description: string;
};
export type Action =
  | "inspect"
  | "consent"
  | "withdraw"
  | "decline"
  | "list"
  | "book"
  | "sign"
  | "grant"
  | "lose"
  | "cancel";
export function referralPath(reference: string, en: boolean) {
  return (
    "/projet-refere?lang=" +
    (en ? "en" : "fr") +
    "#" +
    encodeURIComponent(reference)
  );
}
export async function referral(action: Action, reference = "", value = "") {
  const args = {
    p_action: action,
    p_reference: reference,
    p_value: value.trim(),
  };
  const { data: raw, error } = await supabase.rpc(
    "reciprocal_referral" as never,
    args as never,
  );
  const data = raw as unknown as Record<string, unknown> | null;
  if (
    error ||
    data == null ||
    typeof data !== "object" ||
    ("error" in data && data.error) ||
    ("ok" in data && data.ok === false)
  )
    throw Error("unavailable");
  return data as unknown as Project | RecordView[];
}
export async function historyRows() {
  const data = await referral("list");
  if (!Array.isArray(data)) throw Error("unavailable");
  return data;
}
