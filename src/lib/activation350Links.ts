import { ATTRIBUTION_PARAMS } from "@/config/contractorFunnel";

/** Code affilié normalisé (lettres, chiffres, tirets), sinon null. */
export function normalizeRef(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().toUpperCase();
  return /^[A-Z0-9-]{2,64}$/.test(v) ? v : null;
}

/** Liens sortants de /entrepreneurs/activation-350, attribution conservée. */
export function buildActivation350Links(sp: URLSearchParams) {
  const carry = new URLSearchParams();
  for (const k of ATTRIBUTION_PARAMS) {
    const v = sp.get(k);
    if (v && k !== "ref") carry.set(k, v);
  }
  const ref = normalizeRef(sp.get("ref"));
  if (ref) carry.set("ref", ref);
  const proposal = sp.get("proposal");
  if (proposal && /^[0-9a-f]{64}$/.test(proposal)) carry.set("proposal", proposal);
  const audit = new URLSearchParams(carry);
  const activate = new URLSearchParams(carry);
  activate.set("from", "activation_350");
  // Activation de base : récapitulatif court sur la page elle-même, jamais le
  // questionnaire mensuel (objectifs/marges/capacité) réservé à l'option RDV.
  activate.set("activate", "1");
  // Option rendez-vous : même parcours existant, ouvert sur la vue personnalisée
  // (prix et volume calculés par le serveur, consentement séparé).
  // Le jeton d'une proposition activation_350 n'est valide que pour l'activation :
  // le serveur refuse un devis personnalisé qui le porte (invalid_proposal).
  const more = new URLSearchParams(carry);
  more.delete("proposal");
  more.set("from", "activation_350_more");
  more.set("view", "personalized");
  return {
    activate: `/entrepreneurs/activation-350?${activate}`,
    more: `/entrepreneur/devis-personnalise?${more}`,
    audit: `/entrepreneurs/audit-ia${audit.toString() ? `?${audit}` : ""}`,
  };
}

/**
 * A company preview is not an invitation or proof of ownership. Its `t`
 * belongs to the public prospect resolver, not to verified_prospect_tokens.
 * Start the existing organic checkout with only non-authorizing attribution;
 * the authenticated account and the server still establish identity/rights.
 */
export function buildPreviewActivation350Url(sp: URLSearchParams): string {
  const attribution = new URLSearchParams();
  const ref = normalizeRef(sp.get("ref"));
  if (ref) attribution.set("ref", ref);
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const) {
    const value = sp.get(key);
    if (value) attribution.set(key, value);
  }
  return buildActivation350Links(attribution).activate;
}
