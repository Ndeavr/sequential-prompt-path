/** Contact-free preview validation and explicit, declared material support. No persistence. */
const MATERIALS = new Set(["fiberglass-blown", "fiberglass-batt", "cellulose", "mineral-wool-batt", "mineral-wool-blown", "closed-cell", "open-cell", "xps", "eps-i", "eps-ii", "unknown", "mixed", "vermiculite", "foil", "other"]);
export function atticQueryLogText(project: unknown, query: string): string {
  return project && typeof project === "object" && (project as Record<string, unknown>).insulation_zone === "attic"
    ? "attic_insulation_contextual_turn" : query;
}
export function validateAtticPreview(body: Record<string, unknown>) {
  const a = body.address as Record<string, unknown> | undefined;
  const p = body.project_context as Record<string, unknown> | undefined;
  if (body.action !== "attic_preview" || !a || a.confirmed !== true || typeof a.address !== "string" || a.address.trim().length < 8 || a.address.length > 300 ||
    typeof a.city !== "string" || a.city.trim().length < 2 || a.city.length > 120 || !p || p.insulation_zone !== "attic" ||
    !MATERIALS.has(String(p.preferred_material)) || !MATERIALS.has(String(p.current_material)) ||
    !["fr", "en"].includes(String(p.language))) throw new Error("invalid_attic_preview");
  for (const key of ["area", "current_r", "target_r", "added_r", "eligible_pretax_cost", "current_thickness"]) {
    const v = p[key]; if (v !== null && v !== undefined && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) throw new Error("invalid_attic_number");
  }
  if (typeof p.current_r !== "number" || typeof p.target_r !== "number" || typeof p.added_r !== "number" || Math.abs(p.current_r + p.added_r - p.target_r) > 0.000001) throw new Error("invalid_attic_equation");
  if (p.illustration === true) throw new Error("illustration_requires_confirmation");
  const project = { ...p, ...(p.current_material === "vermiculite" ? { contamination_suspected: "vermiculite" } : {}) };
  return { address: a.address.trim(), city: a.city.trim(), project };
}
export interface AtticMaterialRule { rule_type: string; source?: string; confirmed_by_contractor?: boolean; payload?: Record<string, unknown> }
export function atticServiceSupported(rules: AtticMaterialRule[]): boolean {
  return rules.some(r => r.source === "declared" && r.confirmed_by_contractor === true && ["priority", "service_support"].includes(r.rule_type) &&
    (r.payload?.insulation_zone === "attic" || String(r.payload?.condition ?? "").startsWith("attic:") ||
      ["ajout_isolant_souffle", "inspection_entretoit", "isolation-entretoit"].includes(String(r.payload?.service_slug ?? ""))));
}
export function atticMaterialSupported(material: string, rules: AtticMaterialRule[]): boolean {
  if (material === "unknown") return true;
  if (!MATERIALS.has(material) || ["mixed", "vermiculite", "foil", "other"].includes(material)) return false;
  const declared = rules.filter(r => r.source === "declared" && r.confirmed_by_contractor === true);
  const matches = (r: AtticMaterialRule) => r.payload?.material_id === material || Array.isArray(r.payload?.materials) && r.payload.materials.includes(material);
  if (declared.some(r => r.rule_type === "hard_exclusion" && matches(r))) return false;
  // A missing material answer is unknown, never positive proof of product support.
  return declared.some(r => ["priority", "service_support"].includes(r.rule_type) && matches(r) &&
    (r.payload?.insulation_zone === "attic" || String(r.payload?.condition ?? "").startsWith("attic:")));
}