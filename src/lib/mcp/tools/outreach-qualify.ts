import { defineTool } from "@lovable.dev/mcp-js";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "qualify_commercial_email_batch",
  title: "Qualify a batch of prospects",
  description: "Admin only. Runs the existing commercial email qualification (official-website evidence, at most 5 prospects, resumable). Never sends and never signs a human review.",
  inputSchema: {},
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  handler: async (_a, ctx) => asResult(await callAdminFunction(ctx, "enrich-official-website", { action: "qualify_commercial_email" })),
});
