/**
 * UNPRO — Intention d'un appel à `create-contractor-checkout`.
 *
 * Activation standard = offre canonique `entry_activation_350` (Présence IA —
 * Lancement : 350 $ CA avant taxes, paiement unique, 12 mois, aucun rendez-vous
 * inclus par défaut). Sa session Stripe n'est créée que par
 * `create-checkout-session` (auth, réservation, taxes, promos, webhook signé).
 *
 * Un forfait récurrent n'est jamais un défaut : il exige un choix explicite
 * (`explicit_plan_choice: true`). Pur : importable par Deno et Vite.
 */
import { PRESENCE_OFFERS } from "./presenceOffers.ts";

export const STANDARD_ACTIVATION_OFFER = "entry_activation_350" as const;
export const STANDARD_ACTIVATION_PATH = "/entrepreneurs/activation-350";

const STANDARD_CODES = new Set(["", STANDARD_ACTIVATION_OFFER, "activation_350", "launch_12m", "standard"]);
const EXPLICIT_SOURCES = new Set(["admin_plan_proposal", "contractor_ai_growth"]);
export const DEFAULT_EXPLICIT_SOURCE = "contractor_plan_explicit";

export type ContractorCheckoutIntent =
  | { kind: "standard_activation"; ignoredPlanCode: string | null }
  | { kind: "explicit_plan"; planCode: string; source: string };

export function resolveContractorCheckoutIntent(body: unknown): ContractorCheckoutIntent {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const code = typeof b.plan_code === "string" ? b.plan_code.trim().toLowerCase() : "";
  if (STANDARD_CODES.has(code)) return { kind: "standard_activation", ignoredPlanCode: null };
  if (b.explicit_plan_choice !== true) return { kind: "standard_activation", ignoredPlanCode: code };
  const source = typeof b.source === "string" && EXPLICIT_SOURCES.has(b.source) ? b.source : DEFAULT_EXPLICIT_SOURCE;
  return { kind: "explicit_plan", planCode: code, source };
}

const ALLOWED_ORIGIN = /^https:\/\/((www\.|app\.)?unpro\.ca|unpro\.lovable\.app|[a-z0-9-]+--[a-z0-9-]+\.lovable\.app|[a-z0-9-]+\.lovableproject\.com)$/;

/** Origine de retour : jamais une origine arbitraire fournie par l'appelant. */
export function safeCheckoutOrigin(origin: string | null | undefined): string {
  const o = (origin ?? "").trim().replace(/\/$/, "");
  return ALLOWED_ORIGIN.test(o) ? o : "https://unpro.ca";
}

/** Lien du récapitulatif canonique (droits et taxes affichés avant paiement). */
export function standardActivationUrl(origin?: string | null): string {
  const path = `${STANDARD_ACTIVATION_PATH}?from=activation_350&activate=1`;
  return origin === undefined ? path : `${safeCheckoutOrigin(origin)}${path}`;
}

/** Résumé non autoritaire de l'offre standard; les montants viennent de PRESENCE_OFFERS. */
export function standardActivationOffer() {
  const o = PRESENCE_OFFERS.launch_12m;
  return {
    offer: STANDARD_ACTIVATION_OFFER,
    currency: "cad",
    one_time: true,
    subtotal_cents: o.subtotal,
    tax_cents_qc: o.tax,
    total_cents_qc: o.total,
    presence_months: o.months,
    included_appointments: 0,
  };
}
