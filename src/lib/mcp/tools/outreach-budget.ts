import { defineTool } from "@lovable.dev/mcp-js";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "outreach_budget_status",
  title: "Outreach budget status",
  description: "Admin only. Today's atomic email/SMS usage in America/Toronto and the Gmail gate. Internal daily/monthly contact caps are abolished; actual provider limits and compliance still apply. A null cap is not provider clearance.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_a, ctx) => asResult(await callAdminFunction(ctx, "outreach-quota-status", { action: "status" })),
});
