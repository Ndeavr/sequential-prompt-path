// UNPRO consumer-only MCP adapter. No service key, CRM, booking or payment write.
export const categories = ["isolation", "toiture", "plomberie", "peinture", "thermopompe", "cloture", "abri-auto"] as const;
export type Category = typeof categories[number];
export type Language = "fr" | "en";
export type Project = {
  property_id?: string;
  category: Category;
  service: string;
  problem: string;
  timing: string;
  language: Language;
  paintingLocation?: "interieur" | "exterieur" | "les deux";
  insulation_zone?: "attic" | "other";
  preferred_material?: string;
  financingPreference?: "yes" | "not_needed" | "indifferent";
};
type Config = { base: string; key: string; token: string; request?: typeof fetch };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
export const startUrl = "https://unpro.ca/conversation?utm_source=unpro_mcp&utm_medium=ai_assistant";
export const contractorUrl = "https://unpro.ca/entrepreneurs?utm_source=unpro_mcp&utm_medium=ai_assistant";

export function handoff(language: Language, status: string) {
  return {
    status, booking_confirmed: false, continue_url: startUrl,
    message: language === "en"
      ? "Continue with Clara to qualify your property and project, review the recommendation and confirm a real appointment. No appointment is reserved."
      : "Continuez avec Clara pour qualifier votre propriété et votre projet, valider le jumelage et confirmer un véritable rendez-vous. Aucun rendez-vous n’est réservé.",
  };
}

async function call(config: Config, path: string, init: RequestInit = {}) {
  // All paths are internal constants. Never forward tokens to redirects.
  const base = new URL(config.base);
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash || base.pathname !== "/") throw Error("configuration_unavailable");
  if (!config.key || !config.token) throw Error("authentication_required");
  const response = await (config.request ?? fetch)(new URL(path, base), {
    ...init, redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { Authorization: "Bearer " + config.token, apikey: config.key, "Content-Type": "application/json" },
  });
  if (!response.ok) throw Error("backend_unavailable");
  return await response.json() as unknown;
}

/** Minimal authenticated property choices — no street, postal code, contact, coordinates or documents. */
export async function listProperties(config: Config, consent: boolean) {
  if (!consent) return { status: "consent_required", properties: [] };
  const user = await call(config, "/auth/v1/user");
  if (!record(user) || typeof user.id !== "string" || !uuid.test(user.id)) throw Error("authentication_required");
  const query = new URLSearchParams({ select: "id,city", user_id: "eq." + user.id, is_active: "eq.true", limit: "20", order: "id.asc" });
  const rows = await call(config, "/rest/v1/properties?" + query);
  if (!Array.isArray(rows) || rows.length > 20) throw Error("invalid_response");
  const properties = rows.map(row => {
    if (!record(row) || typeof row.id !== "string" || !uuid.test(row.id)) throw Error("invalid_response");
    return { property_id: row.id, city: typeof row.city === "string" ? row.city.slice(0, 120) : null };
  });
  return { status: "choose_property", properties, continue_url: startUrl };
}

/** Single verified candidate from the canonical matcher; never browse/rank contractors here. */
export async function recommend(config: Config, input: Project) {
  if (!input.property_id) return handoff(input.language, "property_required");
  if (!uuid.test(input.property_id) || !categories.includes(input.category)) throw Error("invalid_project");
  if (input.category === "peinture" && !input.paintingLocation ||
      input.category === "isolation" && (!input.insulation_zone || input.insulation_zone === "attic" && !input.preferred_material)) {
    return handoff(input.language, "qualification_required");
  }
  // Explicit still fails closed for old deployments: legacy match-lead does not
  // recognise this action and receives no leadId. Never fall back to reno_preview.
  const { property_id, category, service, problem, timing, language, paintingLocation, insulation_zone, preferred_material, financingPreference } = input;
  const result = await call(config, "/functions/v1/match-lead", {
    method: "POST",
    body: JSON.stringify({ action: "mcp_reno_preview", propertyId: property_id, category, project_context: {
      service, problem, timing, language, paintingLocation, insulation_zone, preferred_material, financingPreference,
    }}),
  });
  if (!record(result) || result.ok !== true || result.preview !== true || result.external_geocode !== false) throw Error("invalid_response");
  if (result.question === "financing" && result.matches_count === 0 && result.match === null) {
    return { ...handoff(language, "qualification_required"), question: "financing",
      prompt: language === "en" ? "Would you prefer a contractor offering financing?" : "Préférez-vous un entrepreneur qui offre du financement?" };
  }
  if (result.matches_count === 0 && (result.match === null || (Array.isArray(result.matches) && result.matches.length === 0))) {
    return handoff(language, "no_confirmed_match");
  }
  if (result.matches_count !== 1 || !record(result.match) || typeof result.match.name !== "string" ||
      !result.match.name.trim() || result.match.name.length > 200 || typeof result.match.slug !== "string" ||
      result.match.slug.length > 160 || !slug.test(result.match.slug)) throw Error("invalid_response");
  return { ...handoff(language, "eligible_preview"), contractor: {
    name: result.match.name, profile_url: "https://unpro.ca/entrepreneur/" + result.match.slug,
  }, source: "UNPRO canonical matcher", availability_confirmed: false };
}
