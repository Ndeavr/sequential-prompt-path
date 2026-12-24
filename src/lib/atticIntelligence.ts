/** Pure attic estimates. Representative coefficients are not installation specifications. */
export type AtticLanguage = "fr" | "en";
export const ATTIC_SOURCES = {
  materials: "https://www.canada.ca/en/environment-climate-change/services/energy-efficiency/home-energy-efficiency/keeping-heat.html",
  program: "https://www.quebec.ca/habitation-territoire/chauffage-consommation-energie/aide-financiere-renovation-ecoenergetique/renoclimat/nouveautes-adaptation-inondations",
  guide: "https://cdn-contenu.quebec.ca/cdn-contenu/environnement/transition-energetique/residentiel-renoclimat/renoclimat-guide-participant.pdf",
  attestation: "https://cdn-contenu.quebec.ca/cdn-contenu/environnement/transition-energetique/residentiel-renoclimat/attestation-conformite-travaux-Renoclimat.pdf",
  notification: "https://app.cyberimpact.com/clients/45733/subscribe-forms/218273F9-CC70-4DB4-8ACC-9D3B4D17B2FB",
} as const;
export const ATTIC_MATERIALS = [
  { id: "fiberglass-blown", fr: "Fibre de verre soufflée", en: "Blown fiberglass", average: 2.9, min: 2.7, max: 3.6, assembly: "loose" },
  { id: "fiberglass-batt", fr: "Fibre de verre en matelas", en: "Fiberglass batts", average: 3.2, min: 3.1, max: 4.3, assembly: "batt" },
  { id: "cellulose", fr: "Cellulose soufflée (tassée)", en: "Blown cellulose (settled)", average: 3.6, min: 3, max: 3.8, assembly: "loose" },
  { id: "mineral-wool-batt", fr: "Laine minérale en matelas", en: "Mineral wool batts", average: 3.4, min: 3, max: 4, assembly: "batt" },
  { id: "mineral-wool-blown", fr: "Laine minérale soufflée", en: "Blown mineral wool", average: 3, min: 3, max: 3.8, assembly: "loose" },
  { id: "closed-cell", fr: "Polyuréthane à cellules fermées", en: "Closed-cell polyurethane", average: 6, min: 5.2, max: 6.5, assembly: "designed" },
  { id: "open-cell", fr: "Polyuréthane à cellules ouvertes", en: "Open-cell polyurethane", average: 3.6, min: 3.6, max: 3.8, assembly: "designed" },
  { id: "xps", fr: "Polystyrène extrudé (XPS)", en: "Extruded polystyrene (XPS)", average: 5, min: 5, max: 5, assembly: "designed" },
  { id: "eps-i", fr: "Polystyrène expansé, type I", en: "Expanded polystyrene, type I", average: 3.8, min: 3.8, max: 3.8, assembly: "designed" },
  { id: "eps-ii", fr: "Polystyrène expansé, type II", en: "Expanded polystyrene, type II", average: 4, min: 4, max: 4.4, assembly: "designed" },
] as const;
export type AtticMaterial = typeof ATTIC_MATERIALS[number]["id"] | "unknown" | "mixed" | "vermiculite" | "foil" | "other";
export const AREA_STEPS = [...Array.from({ length: 19 }, (_, i) => 600 + i * 50), ...Array.from({ length: 5 }, (_, i) => 1600 + i * 100)];
export const DEFAULT_ATTIC_DRAFT: AtticDraft = { area: "1000", currentR: "20", targetR: "60", dwelling: "house", currentMaterial: "unknown", thickness: "", thicknessUnit: "in", currentRSource: "entered", preferredMaterial: "unknown", cost: "", illustration: true };
export interface AtticDraft {
  areaMethod?: "satellite" | "roll";
  area: string; currentR: string; targetR: string; dwelling: "house" | "multi";
  currentMaterial: AtticMaterial; thickness: string; thicknessUnit: "in" | "cm";
  currentRSource: "entered" | "estimated"; preferredMaterial: AtticMaterial; cost: string; illustration: boolean;
}
export function nonnegative(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function estimateCurrentR(material: AtticMaterial, thickness: string, unit: "in" | "cm") {
  const m = ATTIC_MATERIALS.find(m => m.id === material); const t = nonnegative(thickness);
  if (!m || t === null) return null;
  const inches = unit === "cm" ? t / 2.54 : t;
  return { average: inches * m.average, min: inches * m.min, max: inches * m.max };
}
export function estimateAttic(draft: AtticDraft) {
  const area = nonnegative(draft.area), currentR = nonnegative(draft.currentR), targetR = nonnegative(draft.targetR);
  const cost = nonnegative(draft.cost);
  const valid = area !== null && currentR !== null && targetR !== null && targetR >= currentR && (!draft.cost.trim() || cost !== null);
  const addedR = currentR !== null && targetR !== null ? targetR - currentR : null;
  const eligible = valid && area >= 300 && targetR >= 60 && addedR !== null && addedR >= 20;
  const cap = draft.dwelling === "multi" ? 5000 : 2000;
  const grant = eligible ? Math.min(area * 1.75, cap, cost ?? Infinity) : null;
  const m = ATTIC_MATERIALS.find(m => m.id === draft.preferredMaterial);
  const addedThickness = m && addedR !== null && addedR >= 0 ? { average: addedR / m.average, min: addedR / m.max, max: addedR / m.min } : null;
  return { area, currentR, targetR, addedR, cost, valid, eligible, grant, cap, requiredTarget: currentR === null ? null : Math.max(60, currentR + 20), addedThickness };
}
export function buildAtticContext(draft: AtticDraft, language: AtticLanguage, sourcePage: string) {
  const e = estimateAttic(draft);
  return { language, service: "isolation", intent: "Améliorer l’isolation de mon entretoit", insulation_zone: "attic", illustration: draft.illustration, area: e.area,
    ...(draft.areaMethod ? { area_method: draft.areaMethod, area_verified: false } : {}),
    dwelling: draft.dwelling, current_material: draft.currentMaterial, current_thickness: nonnegative(draft.thickness), thickness_unit: draft.thicknessUnit,
    current_r: e.currentR, current_r_source: draft.currentRSource, current_r_range: draft.currentRSource === "estimated" ? estimateCurrentR(draft.currentMaterial, draft.thickness, draft.thicknessUnit) : null,
    target_r: e.targetR, added_r: e.addedR, preferred_material: draft.preferredMaterial, added_thickness: e.addedThickness,
    eligible_pretax_cost: e.cost, conditional_grant: e.grant, grant_confirmed: false, source_page: sourcePage,
    ...(draft.currentMaterial === "vermiculite" ? { contamination_suspected: "vermiculite" } : {}),
  };
}
export function atticClaraText(draft: AtticDraft, language: AtticLanguage, sourcePage: string): string {
  return (language === "fr" ? "Je veux améliorer l’isolation de mon entretoit. Voici mes réponses déclarées, à reprendre sans les redemander : " : "I want to improve my attic insulation. Reuse these declared answers without asking them again: ") +
    JSON.stringify(buildAtticContext(draft, language, sourcePage)) +
    "\nClarifier uniquement les risques, l’état ou l’urgence inconnus, une question à la fois. Aucune subvention ni disponibilité confirmée. Aucune demande, aucun contact ou rendez-vous sans mon action explicite.";
}