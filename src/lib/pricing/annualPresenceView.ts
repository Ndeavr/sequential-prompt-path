/**
 * Affichage de la Présence IA annuelle sur le plan personnalisé.
 * La décision vient du serveur (`my_annual_presence_decision`); le paiement
 * la recalcule. Taxes calculées par ligne, comme Stripe (TPS 5 %, TVQ 9,975 %).
 */
import { quebecTaxes } from "@/lib/pricing/planGoalModel";

export const ANNUAL_PRESENCE_CENTS = 35000;

export type PresenceDecisionView =
  | { state: "unknown" }
  | { state: "required"; expired: boolean }
  | { state: "covered"; reason: "valid_annual_presence" | "historical_subscription" | "historical_activation"; validUntil: string | null };

export function readPresenceDecision(rpc: unknown): PresenceDecisionView {
  const r = rpc as { required?: unknown; reason?: unknown; valid_until?: unknown } | null | undefined;
  if (!r || typeof r.required !== "boolean" || typeof r.reason !== "string") return { state: "unknown" };
  // Droit antérieur en revue : rien n'est présumé dû ni payé à l'affichage.
  if ((r as { blocked?: unknown }).blocked === true) return { state: "unknown" };
  if (r.required) return { state: "required", expired: r.reason === "annual_presence_expired" };
  if (r.reason === "valid_annual_presence" || r.reason === "historical_subscription" || r.reason === "historical_activation") {
    return { state: "covered", reason: r.reason, validUntil: typeof r.valid_until === "string" ? r.valid_until : null };
  }
  return { state: "unknown" };
}

const dateLabel = (iso: string, lang: "fr" | "en") => new Intl.DateTimeFormat(lang === "en" ? "en-CA" : "fr-CA", { timeZone: "America/Toronto", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

export const PLAN_PRESENCE_INCLUDED = {
  fr: "Profil et 12 mois de Présence IA (valeur de 350 $) inclus dans ce forfait, sans supplément.",
  en: "Profile and 12 months of AI Presence ($350 value) included with this plan at no extra charge.",
} as const;

/**
 * Décision du 25 déc. 2026 : tout forfait de rendez-vous payant comprend le
 * profil et 12 mois de Présence IA. Aucune ligne 350 $ n'est ajoutée : le
 * premier paiement est le forfait et ses taxes, rien d'autre.
 */
export function annualPresenceLines(planCents: number, d: PresenceDecisionView, lang: "fr" | "en" = "fr") {
  const today = quebecTaxes(planCents);
  const en = lang === "en";
  const note =
    d.state === "covered"
      ? d.reason === "valid_annual_presence" && d.validUntil
        ? en ? `AI Presence already valid until ${dateLabel(d.validUntil, "en")}: nothing added to this plan.` : `Présence IA déjà valide jusqu'au ${dateLabel(d.validUntil, "fr")} : rien n'est ajouté à ce forfait.`
        : en ? "Your current rights already cover AI Presence: nothing added to this plan." : "Vos droits actuels couvrent déjà la Présence IA : rien n'est ajouté à ce forfait."
      : PLAN_PRESENCE_INCLUDED[lang];
  return { includePresence: false as const, bundled: d.state !== "covered", today, note };
}
