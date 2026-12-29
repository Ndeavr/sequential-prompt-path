import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

import { publicReadClient } from "../publicReadClient";

export default defineTool({
  name: "list_cities",
  title: "List Québec cities",
  description: "List Québec cities in the geographic catalogue. This does not confirm coverage or availability.",
  inputSchema: {
    prefix: z.string().optional().describe("Filter cities starting with this prefix."),
    limit: z.number().int().min(1).max(200).optional(),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ prefix, limit }) => {
    const supa = publicReadClient();
    let q = supa.from("cities").select("name, slug, province, population").order("population", { ascending: false, nullsFirst: false }).limit(limit ?? 50);
    if (prefix) q = q.ilike("name", `${prefix}%`);
    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: "City lookup unavailable." }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { cities: data ?? [] },
    };
  },
});
