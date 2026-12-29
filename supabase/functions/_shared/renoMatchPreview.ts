/** Pure extension of match-lead: qualification never creates leads or scores. */
export type FinancingPreference = "yes" | "not_needed" | "indifferent";
export function financingPreference(value: unknown): FinancingPreference | null {
  const text = String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/[.!?]+$/, "");
  if (["yes", "oui"].includes(text)) return "yes";
  if (["not_needed", "non", "pas necessaire"].includes(text)) return "not_needed";
  if (["indifferent", "peu importe"].includes(text)) return "indifferent";
  return null;
}
export function validateRenoPreview(body: Record<string, unknown>) {
  if (body.action !== "reno_preview" && body.action !== "mcp_reno_preview") return null;
  if (typeof body.propertyId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.propertyId)) throw Error("invalid_property");
  const categories = ["isolation", "toiture", "plomberie", "peinture", "thermopompe", "cloture", "abri-auto"];
  if (!categories.includes(String(body.category))) throw Error("invalid_category");
  const p = body.project_context;
  if (!p || typeof p !== "object" || Array.isArray(p)) throw Error("invalid_project");
  const project: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(p)) {
    if (!["service", "problem", "surface", "area", "material", "timing", "priority", "budget", "paintingLocation", "projectScope", "surfaceCondition", "insulation_zone", "preferred_material", "language", "financingPreference"].includes(key)) continue;
    if (value !== null && (typeof value !== "string" || value.length > 500)) throw Error("invalid_project_fact");
    project[key] = value;
  }
  if (project.financingPreference != null && !financingPreference(project.financingPreference)) throw Error("invalid_financing_preference");
  project.financingPreference = financingPreference(project.financingPreference);
  return { propertyId: body.propertyId, category: String(body.category), project };
}
export interface FinancingRule { contractor_id: string; rule_key?: string; source?: string; confirmed_by_contractor?: boolean; payload?: Record<string, unknown> }
export function reliableFinancing(id: string, rules: FinancingRule[]): boolean | null {
  // Snapshot booleans default false and scraped descriptions carry no attestation.
  const values = rules.filter(r => r.contractor_id === id && r.rule_key === "financing" && r.source === "declared" && r.confirmed_by_contractor === true && typeof r.payload?.has_financing === "boolean").map(r => r.payload?.has_financing);
  return values.length && values.every(v => v === values[0]) ? values[0] as boolean : null;
}
export function resolveRenoCandidates<T extends { id: string }>(rankedEligible: T[], rules: FinancingRule[], preference: unknown) {
  const pref = financingPreference(preference);
  const known = rankedEligible.map(c => reliableFinancing(c.id, rules));
  const ask = !pref && known.includes(true) && known.includes(false);
  const ranked = pref === "yes" ? [...rankedEligible].sort((a, b) => Number(reliableFinancing(b.id, rules) === true) - Number(reliableFinancing(a.id, rules) === true)) : rankedEligible;
  return { question: ask ? "financing" : null, winner: ask ? null : ranked[0] ?? null, ranked };
}