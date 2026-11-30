import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "list_outreach_candidates",
  title: "List outreach candidates",
  description: "Admin only. Never-contacted prospects ranked: 1 warm, 2 institutional partners, 3 Laval painters, 4 other; each with its email eligibility (CASL basis, opt-out) for the campaign. No contact details returned.",
  inputSchema: {
    campaign: z.string().regex(/^[a-z0-9_-]{3,64}$/).optional().describe("Campaign key used for the CASL check."),
    limit: z.number().int().min(1).max(25).optional().describe("Max results (default 10)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (a, ctx) => asResult(await callAdminFunction(ctx, "outreach-quota-status", { action: "candidates", ...a })),
});
