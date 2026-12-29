import { auth, defineMcp } from "@lovable.dev/mcp-js";
import searchContractors from "./tools/search-contractors";
import getContractor from "./tools/get-contractor";
import listCities from "./tools/list-cities";
import outreachBudget from "./tools/outreach-budget";
import outreachCandidates from "./tools/outreach-candidates";
import outreachCheck from "./tools/outreach-check";
import outreachClaim from "./tools/outreach-claim";
import outreachSettle from "./tools/outreach-settle";
import outreachQualify from "./tools/outreach-qualify";
import outreachAddProspects from "./tools/outreach-add-prospects";

// Vite inlines the stable ref; the runtime SUPABASE_URL may be a proxy whose issuer differs.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "unpro-mcp",
  title: "UNPRO — Home Intelligence Platform",
  version: "0.2.0",
  instructions:
    "UNPRO is a Québec home intelligence platform. Public-profile lookup tools return verified-active profiles and geographic catalogue entries (not recommendations, availability or coverage). Consumer distribution uses its separately scoped tool set. Outreach tools are for UNPRO administrators only: add and qualify prospects, check the shared daily budget, list ranked candidates, check one prospect's eligibility and history. Only the single designated sales-agent account may reserve a slot before sending one email from the approved Gmail sender, then record the result. Internal daily/monthly contact ceilings are abolished, but actual provider limits, CASL and human reviews remain mandatory; null cap does not authorize provider spending. Follow candidate next_offset through blocked pages; no_basis or a missing anchor never means consent. Never send when a reservation is refused.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
    requireOAuthClientClaim: true,
  }),
  tools: [searchContractors, getContractor, listCities, outreachBudget, outreachCandidates, outreachCheck, outreachClaim, outreachSettle, outreachQualify, outreachAddProspects],
});
