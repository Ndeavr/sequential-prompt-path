import { z } from "zod";
import { defineTool } from "@lovable.dev/mcp-js";
import { asResult, callAdminFunction } from "../outreachApi";

export default defineTool({
  name: "qualify_commercial_email_batch",
  title: "Qualify a batch of prospects",
  description: "Admin only. Runs the existing commercial email qualification (official-website evidence, at most 5 prospects, resumable). Never sends and never signs a human review.",
  inputSchema: {
    offset: z.number().int().min(0).max(10000000).optional().describe("Evidence page offset; omitted resumes the existing ledger."),
    read_only: z.boolean().optional().describe("Inspect the queue and blockers without capture, external requests or writes."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  handler: async (a, ctx) => asResult(await callAdminFunction(ctx, "enrich-official-website", { action: "qualify_commercial_email", ...a })),
});
