import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { asResult, callAdminFunction } from "../outreachApi";

const Row = z.object({
  company: z.string().min(1).max(200).describe("Business name."),
  city: z.string().max(120).optional(),
  category: z.string().max(120).optional().describe("Trade, e.g. 'peintre'."),
  website: z.string().max(300).optional(),
  email: z.string().max(254).optional().describe("Published business email."),
  phone: z.string().max(40).optional().describe("Published business phone."),
  source_url: z.string().url().max(500).describe("Public https page where the contact was found."),
}).strict();

export default defineTool({
  name: "add_prospects",
  title: "Add prospects",
  description: "Admin only. Adds up to 25 public business prospects to the existing UNPRO CRM import with deduplication (Google place, phone, email, domain, name+city). Never overwrites, never sends; a public listing is not consent.",
  inputSchema: {
    rows: z.array(Row).min(1).max(25),
    segment: z.string().regex(/^[a-z0-9_-]{2,80}$/).optional().describe("Acquisition segment for traceability."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ rows, segment }, ctx) =>
    asResult(await callAdminFunction(ctx, "import-contractors", {
      rows, auto_send: false, source_name: "sales_agent_mcp", ...(segment ? { segment } : {}),
    })),
});
