import { defineTool } from "@lovable.dev/mcp-js";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "outreach_budget_status",
  title: "Outreach budget status",
  description: "Admin only. Today's shared outreach budget (25 companies/day, America/Toronto, email + SMS combined) and whether commercial outreach is currently open.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_a, ctx) => asResult(await callAdminFunction(ctx, "outreach-quota-status", { action: "status" })),
});
