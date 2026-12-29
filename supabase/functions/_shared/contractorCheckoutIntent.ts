/**
 * UNPRO — Intention d'un appel à `create-contractor-checkout`.
 *
 * Activation standard = offre canonique `entry_activation_350` (Présence IA —
 * Lancement : 350 $ CA avant taxes, paiement unique, 12 mois, aucun rendez-vous
 * inclus par défaut). Sa session Stripe n'est créée que par
 * `create-checkout-session` (auth, réservation, taxes, promos, webhook signé).
 *
 * Un forfait récurrent n'est jamais un défaut : il exige un choix explicite
 * (`explicit_plan_choice: true`). Un forfait nommé sans ce choix est REFUSÉ :
 * il n'est jamais ramené en silence à l'activation 350 $, qui reste réservée à
 * une demande sans forfait ou à ses codes canoniques. Pur : Deno et Vite.
 */
import { ACTIVATION_DAILY_CENTS } from "./activationDaily.ts";
import { PRESENCE_OFFERS } from "./presenceOffers.ts";

export const STANDARD_ACTIVATION_OFFER = "entry_activation_350" as const;
export const STANDARD_ACTIVATION_PATH = "/entrepreneurs/activation-350";

const STANDARD_CODES = new Set(["", STANDARD_ACTIVATION_OFFER, "activation_350", "launch_12m", "standard"]);
const EXPLICIT_SOURCES = new Set(["admin_plan_proposal", "contractor_ai_growth", "clara_chat"]);
export const DEFAULT_EXPLICIT_SOURCE = "contractor_plan_explicit";
/** Sources dont l'écran a affiché un prix : le prix attendu doit être transmis et identique au catalogue. */
const PRICE_BOUND_SOURCES = new Set(["clara_chat"]);

export type ContractorCheckoutIntent =
  | { kind: "standard_activation"; ignoredPlanCode: null }
  | { kind: "explicit_plan"; planCode: string; source: string }
  | { kind: "rejected"; reason: "plan_choice_not_confirmed" | "plan_code_invalid"; planCode: string | null };

export function resolveContractorCheckoutIntent(body: unknown): ContractorCheckoutIntent {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (b.plan_code !== undefined && b.plan_code !== null && typeof b.plan_code !== "string") {
    return { kind: "rejected", reason: "plan_code_invalid", planCode: null };
  }
  const code = typeof b.plan_code === "string" ? b.plan_code.trim().toLowerCase() : "";
  if (STANDARD_CODES.has(code)) return { kind: "standard_activation", ignoredPlanCode: null };
  if (!/^[a-z0-9_\u00e0-\u00ff-]{2,64}$/.test(code)) return { kind: "rejected", reason: "plan_code_invalid", planCode: null };
  if (b.explicit_plan_choice !== true) return { kind: "rejected", reason: "plan_choice_not_confirmed", planCode: code };
  const source = typeof b.source === "string" && EXPLICIT_SOURCES.has(b.source) ? b.source : DEFAULT_EXPLICIT_SOURCE;
  return { kind: "explicit_plan", planCode: code, source };
}

export type PlanExpectationError = "interval_unsupported" | "expected_price_required" | "expected_price_invalid" | "plan_price_mismatch" | "plan_code_mismatch";

/**
 * Compare ce que l'écran a montré (prix mensuel, cycle, code canonique attendu)
 * avec le forfait résolu par le catalogue serveur. Toute différence refuse la
 * session : on n'encaisse jamais un autre forfait, prix ou cycle que celui choisi.
 */
export function checkPlanExpectation(
  plan: { code: string; monthlyPrice: number },
  body: unknown,
  source: string,
): PlanExpectationError | null {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (b.interval !== undefined && b.interval !== "month") return "interval_unsupported";
  const expected = b.expected_monthly_price_cents;
  if (expected === undefined || expected === null) return PRICE_BOUND_SOURCES.has(source) ? "expected_price_required" : null;
  if (typeof expected !== "number" || !Number.isInteger(expected) || expected <= 0) return "expected_price_invalid";
  if (expected !== plan.monthlyPrice) return "plan_price_mismatch";
  const expectedCode = b.expected_canonical_plan_code;
  if (expectedCode !== undefined && expectedCode !== null && expectedCode !== plan.code) return "plan_code_mismatch";
  return null;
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

/** Métadonnées d'une session Stripe signée qui attestent l'activation standard. */
export function isStandardActivationMetadata(md: Record<string, unknown> | null | undefined): boolean {
  if (!md) return false;
  return md.offer === STANDARD_ACTIVATION_OFFER || md.plan_code === STANDARD_ACTIVATION_OFFER
    || (typeof md.presence_tier === "string" && md.presence_tier !== "")
    || (typeof md.entry_tax_contract === "string" && md.entry_tax_contract !== "");
}

/**
 * Code de forfait à consigner pour une session payée. Une activation 350 $ ne
 * reçoit jamais un forfait par défaut; les autres flux gardent leur repli.
 */
export function signedSessionPlanCode(
  md: Record<string, unknown> | null | undefined,
  fallback: string,
  ...others: Array<string | null | undefined>
): string {
  if (isStandardActivationMetadata(md)) return STANDARD_ACTIVATION_OFFER;
  const own = typeof md?.plan_code === "string" && md.plan_code ? md.plan_code : null;
  return own ?? others.find((x) => typeof x === "string" && x) ?? fallback;
}

/** SMS de réponse : même récapitulatif 350 $, droits énoncés avant paiement. */
export function standardActivationSms(firstName: string | null | undefined, url: string): string {
  const o = PRESENCE_OFFERS.launch_12m;
  const name = (firstName ?? "").trim();
  return `${name ? `${name}, voici` : "Voici"} votre lien pour activer votre profil UNPRO : ${o.subtotal / 100} $ + taxes, paiement unique, ${o.months} mois, soit l'équivalent arrondi de 0,${ACTIVATION_DAILY_CENTS} $ par jour (jamais facturé au jour). Aucun rendez-vous inclus par défaut. ${url}\n— Clara d'UNPRO`;
}
