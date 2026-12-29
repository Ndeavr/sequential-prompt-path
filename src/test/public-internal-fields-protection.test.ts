/**
 * UNPRO — Public surface protection (anonymous visitor)
 *
 * Guards that no publicly reachable code path selects internal contractor
 * columns. Anonymous visitors only hold column-level grants on public fields;
 * any internal column in a public query would break the page AND signal a leak.
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

const INTERNAL_COLUMNS = [
  "admin_note",
  "verification_notes",
  "internal_verified_score",
  "internal_notes",
  "booking_base_lat",
  "booking_base_lng",
  "postal_code",
  "insurance_info",
  "account_status",
  "activation_status",
  "stripe_customer_id",
  "user_id",
  "email",
  "address",
];

/** Files that render or query contractor data for anonymous visitors. */
const PUBLIC_SURFACES = [
  "src/hooks/usePublicContractors.ts",
  "src/hooks/useContractorPublicPage.ts",
  "src/pages/aipp/PageContractorAippProfile.tsx",
  "src/features/contractorProfile/recommendationPage/hooks/useContractorRecommendation.ts",
  "src/pages/PublicBookingPage.tsx",
  "src/lib/mcp/tools/get-contractor.ts",
  "src/lib/mcp/tools/search-contractors.ts",
];

/** Extract the `.select("...")` literal of every query on the contractors table. */
function contractorSelectLiterals(source: string): string[] {
  const out: string[] = [];
  const re = /from\(\s*"contractors"\s*\)[\s\S]{0,200}?\.select\(\s*(?:\n\s*)?"([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) out.push(m[1]);
  return out;
}


const PUBLIC_PROJECTION = "get_contractor_public_profile";
/** Body of the newest migration that defines the public projection. */
function publicProjectionBody(): { file: string; body: string } {
  const dir = "supabase/migrations";
  const defining = readdirSync(dir).filter(f => f.endsWith(".sql")).sort()
    .filter(f => new RegExp(`function\\s+(public\\.)?${PUBLIC_PROJECTION}\\b`, "i").test(readFileSync(`${dir}/${f}`, "utf8")));
  const file = defining[defining.length - 1];
  const sql = readFileSync(`${dir}/${file}`, "utf8");
  const start = sql.search(new RegExp(`function\\s+(public\\.)?${PUBLIC_PROJECTION}\\b(?![\\s\\S]*function\\s+(public\\.)?${PUBLIC_PROJECTION}\\b)`, "i"));
  const rest = sql.slice(start), tag = /AS\s+(\$[a-z_]*\$)/i.exec(rest)![1];
  const open = rest.indexOf(tag) + tag.length;
  return { file, body: rest.slice(open, rest.indexOf(tag, open)) };
}

describe("public contractor surfaces expose no internal fields", () => {
  it("the public projection used by booking pages names no internal contractor column", () => {
    const { file, body } = publicProjectionBody();
    expect(body.length, file).toBeGreaterThan(500);
    expect(body).toMatch(/contractors/);
    expect(body, `${file} uses a whole-row projection`).not.toMatch(/to_jsonb\(\s*c\s*\)|row_to_json\(\s*c\s*\)|\bc\.\*/);
    for (const internal of INTERNAL_COLUMNS) expect(body, `${file} exposes "${internal}"`).not.toMatch(new RegExp(`\\b${internal}\\b`));
  });

  for (const file of PUBLIC_SURFACES) {
    it(`${file} selects only public-safe columns`, () => {
      const source = readFileSync(file, "utf8");
      const selects = contractorSelectLiterals(source);

      // A surface with no direct query must read through the public projection, whose
      // definition is checked below; anything else would be an unexamined data path.
      if (selects.length === 0) {
        expect(source, `${file} has neither a contractors query nor the public projection`).toContain(`rpc("${PUBLIC_PROJECTION}"`);
        expect(source, `${file} reads the contractors table another way`).not.toMatch(/from\(\s*["'`]contractors["'`]\s*\)/);
        return;
      }
      // A blanket select("*") would return every internal column.
      expect(selects, `${file} must not use select("*") on contractors`).not.toContain("*");

      for (const literal of selects) {
        const columns = literal.split(",").map((c) => c.trim());
        for (const internal of INTERNAL_COLUMNS) {
          expect(
            columns,
            `${file} selects internal column "${internal}"`,
          ).not.toContain(internal);
        }
      }
    });
  }
});
