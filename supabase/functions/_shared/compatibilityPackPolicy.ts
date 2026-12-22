/** Server-owned domain selection. A historical default is not evidence of a trade. */
export const ALLOWED_COMPATIBILITY_PACKS = ["excavation_fondation", "isolation_entretoit", "peinture_interieure", "plomberie", "toiture", "electricite", "metier_specifique"] as const;
export type CompatibilityPackId = typeof ALLOWED_COMPATIBILITY_PACKS[number];
export function normalizeCompatibilityTerm(value: unknown): string {
  return typeof value === "string" ? value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() : "";
}
function detectPack(value: unknown): CompatibilityPackId | null {
  const s = normalizeCompatibilityTerm(value);
  if (/\b(peinture interieure|interior paint(?:ing)?|peintre interieur)\b/.test(s)) return "peinture_interieure";
  if (/\b(peinture exterieure|exterior paint(?:ing)?)\b/.test(s)) return "metier_specifique";
  if (/\b(peinture|peintre|painting|painter)\b/.test(s)) return "metier_specifique";
  if (/\b(isolation|insulation|entretoit|isolant|attic|vermiculite)\b/.test(s)) return "isolation_entretoit";
  if (/\b(excavation|excavateur|fondations?|foundation|drain francais|drainage)\b/.test(s)) return "excavation_fondation";
  if (/\b(plomberie|plombier|plumbing|plumber)\b/.test(s)) return "plomberie";
  if (/\b(toiture|couvreur|roofing|roofer)\b/.test(s)) return "toiture";
  if (/\b(electricite|electricien|electrical|electrician)\b/.test(s)) return "electricite";
  return null;
}
export function resolveCompatibilityPack(_stored: unknown, specialty: unknown, services: string[] = []): CompatibilityPackId {
  const primary = normalizeCompatibilityTerm(specialty);
  // Explicit specialty is authoritative. Unknown/multi-trade labels don't inherit a foreign pack.
  if (primary) {
    // Compound records stay constrained to their listed services rather than guessing one trade.
    const parts = typeof specialty === "string" ? specialty.split(/[,;/|+]|\bet\b|\band\b/i).map(detectPack).filter(Boolean) : [];
    if (new Set(parts).size > 1) return "metier_specifique";
    return detectPack(primary) ?? "metier_specifique";
  }
  const detected = new Set(services.map(detectPack).filter(Boolean));
  return detected.size === 1 && services.every(s => detectPack(s) !== null)
    ? [...detected][0]! : "metier_specifique";
}
export function validateCompatibilityPack(requested: unknown, stored: unknown, specialty: unknown, services: string[], _admin: boolean): string {
  const resolved = resolveCompatibilityPack(stored, specialty, services);
  if (requested == null) return resolved;
  if (typeof requested !== "string" || !ALLOWED_COMPATIBILITY_PACKS.some(p => p === requested)) throw new Error("invalid_trade_pack");
  if (requested !== resolved) throw new Error("trade_pack_not_authorized");
  return resolved;
}
