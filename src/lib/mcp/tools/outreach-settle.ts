import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "settle_email_send",
  title: "Record an email send result",
  description: "Admin only. After the Gmail send attempt for a reserved slot, records sent / failed_retryable / failed_final so quota, deduplication and history stay exact.",
  inputSchema: {
    lead_id: z.string().uuid(),
    campaign: z.string().regex(/^[a-z0-9_-]{3,64}$/),
    status: z.enum(["sent", "failed_retryable", "failed_final"]),
    provider_message_id: z.string().max(200).optional().describe("Gmail message id when sent."),
    error: z.string().max(300).optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async (a, ctx) => asResult(await callAdminFunction(ctx, "outreach-quota-status", { action: "settle_email", ...a })),
});
