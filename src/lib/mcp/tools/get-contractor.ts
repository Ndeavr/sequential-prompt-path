import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

import { publicReadClient } from "../publicReadClient";

export default defineTool({
  name: "get_contractor",
  title: "Get contractor",
  description: "Fetch a verified-active UNPRO public profile by slug. This is profile lookup, not a match, licence recheck or availability confirmation.",
  inputSchema: {
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(160).describe("Contractor slug, e.g. 'plomberie-tremblay-montreal'."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ slug }) => {
    const supa = publicReadClient();
    const { data, error } = await supa
      .from("contractors")
      .select(
        "id, slug, business_name, specialty, city, province, aipp_score, rating, review_count, years_experience, public_status",
      )
      .eq("public_status", "verified_active")
      .eq("slug", slug)
      .maybeSingle();
    if (error) return { content: [{ type: "text", text: "Public profile lookup unavailable." }], isError: true };
    if (!data) return { content: [{ type: "text", text: `Aucun entrepreneur trouvé pour '${slug}'.` }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      structuredContent: { contractor: data },
    };
  },
});
