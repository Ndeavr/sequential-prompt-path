import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "claim_email_send",
  title: "Reserve an email send",
  description: "Admin only. Before sending one first-contact email from the approved Gmail sender: rechecks every rule and atomically records one reservation (no arbitrary daily/monthly contact cap; provider limits still apply). Returns the recipient and required footer, or the refusal reason. Does not send.",
  inputSchema: {
    lead_id: z.string().uuid().describe("Prospect (contractor lead) id."),
    campaign: z.string().regex(/^[a-z0-9_-]{3,64}$/).describe("Campaign key."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async (a, ctx) => asResult(await callAdminFunction(ctx, "outreach-quota-status", { action: "claim_email", ...a })),
});
