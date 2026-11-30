import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "check_outreach_eligibility",
  title: "Check outreach eligibility",
  description: "Admin only. Email eligibility of one prospect: prior contact, opt-out/suppression, compliance review and CASL evidence. Read-only.",
  inputSchema: {
    lead_id: z.string().uuid().describe("Prospect (contractor lead) id."),
    campaign: z.string().regex(/^[a-z0-9_-]{3,64}$/).describe("Campaign key."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (a, ctx) => asResult(await callAdminFunction(ctx, "outreach-quota-status", { action: "check", ...a })),
});
