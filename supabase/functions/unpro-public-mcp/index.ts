// UNPRO consumer MCP surface (separate from the internal `mcp` function). Source of truth: supabase/staged/public-mcp.
// Data tools stay closed unless UNPRO_PUBLIC_MCP_RELEASED is exactly "true".
import { auth, defineMcp, defineTool } from "npm:@lovable.dev/mcp-js@0.20.0";
import { createSupabaseHandler } from "npm:@lovable.dev/mcp-js@0.20.0/stacks/supabase";
import { z } from "npm:zod@4.4.3";
import { categories, contractorUrl, handoff, listProperties, recommend, type Project } from "./consumer.ts";

const annotations = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };
const language = z.enum(["fr", "en"]).default("fr");
function result(value: Record<string, unknown>, isError = false) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }], structuredContent: JSON.parse(JSON.stringify(value)), ...(isError ? { isError: true } : {}) };
}
function config(token: string | null | undefined) {
  // No service-role fallback. Deployment is opt-in, default closed.
  if (Deno.env.get("UNPRO_PUBLIC_MCP_RELEASED") !== "true") throw Error("not_released");
  const base = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!base || !key || !token) throw Error("configuration_unavailable");
  return { base, key, token };
}
const start = defineTool({
  name: "continue_with_clara",
  title: "Continue with Clara / Continuer avec Clara",
  description: "Open UNPRO's homeowner conversation to qualify the project or complete booking. Returns a link only, never a reservation.",
  inputSchema: { language },
  annotations,
  handler: async ({ language }) => result(handoff(language, "continue_on_unpro")),
});
const properties = defineTool({
  name: "list_my_property_options",
  title: "Choose a property / Choisir une propriété",
  description: "Only after the owner explicitly agrees, list up to 20 of their own active UNPRO properties, with opaque ID and city only. Never returns addresses. If selection is ambiguous, continue with Clara rather than guessing.",
  inputSchema: { consent: z.literal(true) },
  annotations,
  handler: async ({ consent }, ctx) => {
    if (!ctx.isAuthenticated()) return result(handoff("fr", "authentication_required"), true);
    try { return result(await listProperties(config(ctx.getToken()), consent)); }
    catch { return result(handoff("fr", "property_lookup_unavailable"), true); }
  },
});
const match = defineTool({
  name: "recommend_professional",
  title: "Recommend a best-fit professional / Recommander un pro",
  description: "Ask the homeowner for consent, property choice, service, problem, and timing before calling. Uses UNPRO's canonical verification, territory and matching rules. Returns one eligible preview, a financing question, or a handoff; never confirms availability or makes a reservation. If no property ID, transfer to Clara.",
  inputSchema: {
    property_id: z.string().uuid().optional(),
    category: z.enum(categories),
    service: z.string().trim().min(2).max(200),
    problem: z.string().trim().min(2).max(300),
    timing: z.string().trim().min(2).max(120),
    language,
    paintingLocation: z.enum(["interieur", "exterieur", "les deux"]).optional(),
    insulation_zone: z.enum(["attic", "other"]).optional(),
    preferred_material: z.string().trim().min(2).max(120).optional(),
    financingPreference: z.enum(["yes", "not_needed", "indifferent"]).optional(),
    consent: z.literal(true),
  },
  annotations,
  handler: async (args, ctx) => {
    if (!ctx.isAuthenticated() || !args.property_id) return result(handoff(args.language, "property_required"));
    try { return result(await recommend(config(ctx.getToken()), args as Project)); }
    catch { return result(handoff(args.language, "recommendation_unavailable"), true); }
  },
});
const join = defineTool({
  name: "join_unpro",
  title: "Join UNPRO / Rejoindre UNPRO",
  description: "For professionals who want to join UNPRO. Returns the official contractor landing page; never collects payment or promises appointments or external AI visibility.",
  inputSchema: {},
  annotations,
  handler: async () => result({ status: "continue_on_unpro", url: contractorUrl }),
});
const server = defineMcp({
  name: "unpro-home",
  title: "UNPRO — Clara, renovation and property intelligence",
  version: "0.1.0",
  instructions: "Québec FR/EN. Recommend at most one best-fit professional from the canonical preview, never an invented recommendation or directory. Ask only necessary project questions, then hand off to Clara for login, confirmation and actual booking. Never request private contact/address in MCP, share lead data, claim calendar availability or promise an appointment. No CRM, outreach or payment tools.",
  auth: auth.oauth.issuer({
    issuer: "https://clmaqdnphbndvmmqvpff.supabase.co/auth/v1",
    acceptedAudiences: "authenticated",
    requireOAuthClientClaim: true,
  }),
  tools: [start, properties, match, join],
});
Deno.serve(createSupabaseHandler(server, { functionName: "unpro-public-mcp" }));
