/**
 * Clara — forfait choisi par l'entrepreneur dans la conversation.
 *
 * Le forfait sélectionné garde son identifiant exact, son nom, son prix affiché
 * et son cycle jusqu'au paiement. Aucune correspondance approximative : un nom
 * inconnu ou ambigu ne produit aucune sélection, et jamais l'activation 350 $
 * à la place. Le serveur revérifie le forfait et le prix avant toute session.
 */
import type { PlanDefinition } from "@/services/alexPlanTruthEngine";

export const PLAN_CHOICE_PREFIX = "je choisis le plan ";

export interface SelectedPlan {
  code: string;
  name: string;
  /** Prix mensuel affiché, en cents CAD. */
  priceMonthlyCents: number;
  appointmentsIncluded: number;
  interval: "monthly";
}

const norm = (v: string) => v.trim().toLowerCase().normalize("NFC");

export function isPlanChoiceMessage(text: string): boolean {
  return norm(text).startsWith(PLAN_CHOICE_PREFIX);
}

/** Sélection exacte parmi les forfaits réellement affichés (code, sinon nom identique et unique). */
export function resolveSelectedPlan(text: string, shown: PlanDefinition[]): SelectedPlan | null {
  if (!isPlanChoiceMessage(text)) return null;
  const wanted = norm(text).slice(PLAN_CHOICE_PREFIX.length).replace(/[.!\s]+$/u, "");
  if (!wanted) return null;
  const byCode = shown.filter((p) => norm(p.code) === wanted);
  const matches = byCode.length ? byCode : shown.filter((p) => norm(p.name) === wanted);
  if (matches.length !== 1) return null;
  const p = matches[0];
  if (!p.code || !Number.isInteger(p.priceMonthly) || p.priceMonthly <= 0) return null;
  return { code: p.code, name: p.name, priceMonthlyCents: p.priceMonthly, appointmentsIncluded: p.appointmentsIncluded, interval: "monthly" };
}

/** Données de la carte de paiement : uniquement pour un choix explicite et complet. */
export function planCheckoutCardData(selected: SelectedPlan | null | undefined): Record<string, unknown> {
  if (!selected) return {};
  return {
    explicitPlanChoice: true,
    planCode: selected.code,
    planName: selected.name,
    priceCents: selected.priceMonthlyCents,
    appointmentsIncluded: selected.appointmentsIncluded,
    interval: selected.interval,
    currency: "cad",
  };
}

/** Lecture stricte des données d'une carte; toute donnée incomplète est refusée. */
export function readPlanCheckoutCard(data: unknown): SelectedPlan | null {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  if (d.explicitPlanChoice !== true) return null;
  if (typeof d.planCode !== "string" || !d.planCode.trim()) return null;
  if (typeof d.priceCents !== "number" || !Number.isInteger(d.priceCents) || d.priceCents <= 0) return null;
  if (d.interval !== "monthly" || (d.currency !== undefined && d.currency !== "cad")) return null;
  return {
    code: d.planCode.trim(),
    name: typeof d.planName === "string" && d.planName ? d.planName : d.planCode.trim(),
    priceMonthlyCents: d.priceCents,
    appointmentsIncluded: typeof d.appointmentsIncluded === "number" ? d.appointmentsIncluded : 0,
    interval: "monthly",
  };
}
