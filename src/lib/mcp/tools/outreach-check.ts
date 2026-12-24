import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "check_outreach_eligibility",
  title: "Check outreach eligibility",
  description: "Admin only. Email eligibility of one prospect: prior contact, opt-out/suppression, compliance review and CASL evidence. Read-only.",
  inputSchema: {
    lead_id: z.string().uuid().describe("contractor_leads id, or the verified_contractor_prospects id returned by import (resolved to its bridged lead)."),
    campaign: z.string().regex(/^[a-z0-9_-]{3,64}$/).describe("Campaign key."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (a, ctx) => asResult(await callAdminFunction(ctx, "outreach-quota-status", { action: "check", ...a })),
});
