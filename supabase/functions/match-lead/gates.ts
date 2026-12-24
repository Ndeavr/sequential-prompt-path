/**
 * Portes dures et normalisations pures du jumelage canonique.
 * Fichier sans dépendance réseau : testable directement côté application.
 */
export function normCity(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .toString()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Les sous-catégories d'interface du calculateur ne sont pas des catégories
 * de service canoniques. Elles se rattachent toutes à `renovation-generale`
 * pour l'admissibilité, la sélection d'interface restant conservée telle
 * quelle dans le projet, la demande et l'administration.
 */
const UI_SUBCATEGORY_TO_CANONICAL: Record<string, string> = {
  cuisine: "renovation-generale",
  salle_de_bain: "renovation-generale",
  sous_sol: "renovation-generale",
  garage: "renovation-generale",
  aire_de_vie: "renovation-generale",
  renovation_complete: "renovation-generale",
};

export function canonicalCategorySlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = String(raw).trim();
  if (!key) return null;
  return UI_SUBCATEGORY_TO_CANONICAL[key] ?? key;
}

/** Licences explicitement invalides : exclusion dure. */
export const BAD_LICENCE_STATES = new Set([
  "expired",
  "suspended",
  "revoked",
  "not_found",
  "unverified",
  "rejected",
  "invalid",
]);

/** Réponses qui invalident définitivement un jumelage existant. */
export const REFUSED_RESPONSE_STATES = new Set([
  "declined",
  "rejected",
  "expired",
  "cancelled",
  "canceled",
]);

/** Territoire : seule une zone de service explicite qualifie l'entrepreneur. */
export function servesCityGate(
  areaCities: Iterable<string>,
  leadCity: string | null | undefined,
): boolean {
  const target = normCity(leadCity);
  if (!target) return false;
  for (const c of areaCities) {
    const area = normCity(c);
    if (area === target) return true;
    // A Montréal-wide territory covers LaSalle. Never expand the reverse direction.
    if (area === "montreal" && /^(?:montreal[ ,–-]+)?la[ -]?salle(?:[ ,–-]+montreal)?$/.test(target)) return true;
    // Zone régionale déclarée : « Rive-Sud » couvre ses villes explicites.
    if (area.replace(/[\s-]+/g, "-") === "rive-sud" && RIVE_SUD_CITIES.has(target.replace(/[\s-]+/g, "-"))) return true;
  }
  return false;
}

/** Villes de la Rive-Sud de Montréal couvertes par une zone « Rive-Sud ». */
export const RIVE_SUD_CITIES = new Set([
  "rive-sud", "longueuil", "brossard", "saint-lambert", "boucherville", "saint-hubert",
  "greenfield-park", "le-vieux-longueuil", "vieux-longueuil", "saint-bruno-de-montarville",
  "saint-bruno", "la-prairie", "candiac", "delson", "sainte-catherine", "saint-constant",
  "chateauguay", "chambly", "carignan", "varennes", "sainte-julie", "saint-basile-le-grand",
  "mercier", "lery",
]);

/**
 * Catégorie demandée ↔ catégories assignées. « peinture »/« peintre » générique
 * accepte une spécialité intérieure seulement si l'intérieur n'est pas exclu.
 */
export function categoryMatches(
  assigned: Set<string>,
  wanted: string | null | undefined,
  paintingLocation?: unknown,
): boolean {
  if (!wanted) return false;
  if (assigned.has(wanted)) return true;
  const w = normCity(wanted);
  if (!/^(peinture|peintres?|painting|painters?)$/.test(w)) return false;
  if (assigned.has("peinture")) return true;
  const loc = normCity(typeof paintingLocation === "string" ? paintingLocation : "");
  if (/exter|exterieur/.test(loc) && !/les deux|both|inter/.test(loc)) return assigned.has("peinture-exterieure");
  if (/les deux|both/.test(loc)) return assigned.has("peinture-interieure") && assigned.has("peinture-exterieure");
  return assigned.has("peinture-interieure");
}

export function rbqGatePasses(c: {
  rbq_number?: string | null;
  rbq_compliance_status?: string | null;
  rbq_verified_at?: string | null;
  rbq_expiry_date?: string | null;
}, now = Date.now()): boolean {
  if (!c.rbq_number || String(c.rbq_number).trim() === "") return false;
  if (c.rbq_compliance_status !== "verified") return false;
  if (!c.rbq_verified_at) return false;
  if (c.rbq_expiry_date && new Date(c.rbq_expiry_date).getTime() <= now) return false;
  return true;
}

/**
 * Propagation stricte des erreurs Supabase : aucune requête critique ne peut
 * dégénérer silencieusement en résultat vide. Retourne les données lorsque la
 * requête a réussi, lève une erreur descriptive sinon.
 */
export function assertQueryOk<T>(
  label: string,
  res: { data?: T | null; error?: { message?: string } | null } | null | undefined,
): T | null {
  if (!res) throw new Error(`${label}_failed: no_response`);
  if (res.error) throw new Error(`${label}_failed: ${res.error.message ?? "unknown_error"}`);
  return (res.data ?? null) as T | null;
}
