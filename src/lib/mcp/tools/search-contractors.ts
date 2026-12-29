import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

import { publicReadClient } from "../publicReadClient";

export default defineTool({
  name: "search_contractors",
  title: "Search contractors",
  description:
    "Retrieve verified-active public UNPRO profiles by city, specialty or name. Profile lookup only; city and specialty are not evidence of project eligibility, coverage, availability or a recommendation.",
  inputSchema: {
    query: z.string().trim().min(2).max(120).optional().describe("Free-text search on business name."),
    city: z.string().trim().min(2).max(120).optional().describe("City name, e.g. 'Montréal', 'Québec'."),
    specialty: z.string().trim().min(2).max(120).optional().describe("Trade/specialty, e.g. 'plombier', 'toiture'."),
    limit: z.number().int().min(1).max(50).optional().describe("Max results (default 10)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ query, city, specialty, limit }) => {
    if (!query && !city && !specialty) return { content: [{ type: "text", text: "Specify a profile name, city or trade." }], isError: true };
    const supa = publicReadClient();
    let q = supa
      .from("contractors")
      .select("id, slug, business_name, specialty, city, province, aipp_score, rating, review_count, public_status")
      .eq("public_status", "verified_active")
      .order("aipp_score", { ascending: false, nullsFirst: false })
      .limit(limit ?? 10);
    if (query) q = q.ilike("business_name", `%${query}%`);
    if (city) q = q.ilike("city", `%${city}%`);
    if (specialty) q = q.ilike("specialty", `%${specialty}%`);
    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: "Public profile lookup unavailable." }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { results: data ?? [] },
    };
  },
});
