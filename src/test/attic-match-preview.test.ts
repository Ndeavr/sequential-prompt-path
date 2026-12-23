import { nonProduction, rankPreferences } from "../../supabase/functions/_shared/profileAlignment";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as gates from "../../supabase/functions/match-lead/gates";
import { evaluateInsulationRules } from "../../supabase/functions/_shared/insulationProject";
import * as territory from "../../supabase/functions/_shared/territoryRules";
import { projectSizeFit, readDeclaredSizes } from "../../supabase/functions/_shared/projectSizeFit";
import { atticMaterialSupported, atticServiceSupported, validateAtticPreview } from "../../supabase/functions/_shared/atticMatchPreview";
import { buildAtticContext, DEFAULT_ATTIC_DRAFT } from "@/lib/atticIntelligence";
import { validateRenoPreview, resolveRenoCandidates } from "../../supabase/functions/_shared/renoMatchPreview";

function harness({ marked = false, empty = false, noCity = false, material = false, attic = true, licenceBlocked = false, authenticated = true, errorTable = "", propertyMissing = false, matchingProfiles = [] as { answers: unknown }[] } = {}) {
  const writes = vi.fn(() => { throw new Error("production_mutation_forbidden"); });
  const reads: string[] = [];
  const contractor = { id: "synthetic-pro", slug: "synthetic-pro", business_name: marked ? "Synthetic Insulation" : "Fixture Insulation", city: "Testville", aipp_score: 80,
    rating: null, review_count: null, years_experience: 4, verification_status: "verified",
    rbq_number: "synthetic-licence", rbq_compliance_status: "verified", rbq_verified_at: "2026-01-01", rbq_expiry_date: null };
  const tables: Record<string, unknown> = { profile_alignment_answers: [],
    contractors: empty ? [] : [contractor], contractor_licenses: licenceBlocked ? [{ contractor_id: contractor.id, status: "suspended" }] : [],
    contractor_service_areas: noCity ? [] : [{ contractor_id: contractor.id, city_name: "Testville" }],
    contractor_category_assignments: [{ contractor_id: contractor.id, service_categories: { slug: "isolation" } }], service_categories: { id: "synthetic-category", slug: "isolation" },
    contractor_matching_rules: attic ? [{ contractor_id: contractor.id, rule_type: "priority", source: "declared", confirmed_by_contractor: true, payload: { insulation_zone: "attic", ...(material ? { material_id: "cellulose" } : {}) } }] : [],
    contractor_matching_profiles: matchingProfiles.map(profile => ({ contractor_id: contractor.id, ...profile })), contractor_pricing_quotes: [],
    properties: propertyMissing ? null : { id: "00000000-0000-4000-8000-000000000001", city: "Testville", address: "100 Synthetic Street" },
  };
  const from = (table: string) => {
    reads.push(table);
    if (!(table in tables)) throw new Error(`unexpected_read:${table}`);
    const result = { data: tables[table], error: table === errorTable ? { message: "synthetic_read_failure" } : null };
    const q: Record<string, unknown> = { then: (resolve: (v: unknown) => void) => Promise.resolve(result).then(resolve), insert: writes, update: writes, delete: writes };
    for (const method of ["is", "eq", "not", "in", "order", "limit", "neq"]) q[method] = () => q;
    q.select = (columns: string) => {
      // This table shape mirrors the verified production columns. A mock that
      // ignores SELECT previously hid an entire-pool failure on languages_spoken.
      if (table === "contractors") {
        const available = new Set([...Object.keys(contractor), "account_status", "booking_enabled", "is_accepting_appointments", "public_status"]);
        const unknown = columns.split(",").map(column => column.trim()).find(column => !available.has(column));
        if (unknown) result.error = { message: `column contractors.${unknown} does not exist` };
      }
      return q;
    };
    q.single = q.maybeSingle = async () => result;
    return q;
  };
  // The pinned 2.49.1 backend SDK has getUser, not getClaims.
  const authLookup = vi.fn(async () => ({ data: { user: authenticated ? { id: "synthetic-user" } : null }, error: null }));
  const db = { from, auth: { getUser: authLookup } };
  let handler: ((r: Request) => Promise<Response>) | undefined;
  const deps = { nonProduction, rankPreferences, createClient: () => db, evaluateInsulationRules, ...territory, projectSizeFit, readDeclaredSizes, atticMaterialSupported, atticServiceSupported, validateAtticPreview, validateRenoPreview, resolveRenoCandidates, ...gates,
    placesSearchTextRaw: vi.fn(async () => { throw new Error("external_geocode_forbidden_in_test"); }),
    Deno: { env: { get: () => "synthetic-test-only" }, serve: (fn: typeof handler) => { handler = fn; } } };
  const source = readFileSync("supabase/functions/match-lead/index.ts", "utf8")
    .replace(/^import[\s\S]*?;\s*$/gm, "").replace(/^export\s*\{[\s\S]*?\}\s*from\s*[^;]+;\s*$/gm, "");
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  new Function(...Object.keys(deps), js)(...Object.values(deps));
  const call = async (patch: Record<string, unknown> = {}, token = "synthetic-bearer") => {
    if (!handler) throw new Error("handler_missing");
    return handler(new Request("https://synthetic.invalid/match-lead", { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ action: "attic_preview", address: { confirmed: true, address: "100 Synthetic Street, Testville", city: "Testville" }, project_context: buildAtticContext({ ...DEFAULT_ATTIC_DRAFT, illustration: false }, "fr", "/subventions/renoclimat"), ...patch }) }));
  };
  return { call, writes, reads, authLookup };
}
describe("canonical matcher contact-free preview", () => {
  it("validates the bearer through the method available in the pinned SDK", async () => {
    const h = harness({ empty: true }); expect((await h.call()).status).toBe(200);
    expect(h.authLookup).toHaveBeenCalledWith("synthetic-bearer"); expect(h.writes).not.toHaveBeenCalled();
  });
  it("returns same eligible shortlist before any leads/matches read or mutation", async () => {
    const h = harness(); const r = await h.call(); expect(r.status).toBe(200); const j = await r.json();
    expect(j).toMatchObject({ ok: true, preview: true, matches_count: 1 }); expect(j.matches[0].id).toBe("synthetic-pro");
    expect(j.matches[0].slug).toBe("synthetic-pro"); expect(h.reads).not.toContain("leads"); expect(h.reads).not.toContain("matches"); expect(h.writes).not.toHaveBeenCalled();
  });
  it("excludes a marked synthetic business without a write", async () => { const h = harness({ marked: true }); expect(await (await h.call()).json()).toMatchObject({ matches_count: 0 }); expect(h.writes).not.toHaveBeenCalled(); });
  it("empty eligible pool stays read-only and honest", async () => { const h = harness({ empty: true }); expect(await (await h.call()).json()).toMatchObject({ matches: [], reason: "no_eligible_pool" }); expect(h.writes).not.toHaveBeenCalled(); });
  it("requires explicit service territory", async () => { const h = harness({ noCity: true }); expect(await (await h.call()).json()).toMatchObject({ matches_count: 0 }); expect(h.writes).not.toHaveBeenCalled(); });
  it("suspended licence excludes regardless of score", async () => { const h = harness({ licenceBlocked: true }); expect(await (await h.call()).json()).toMatchObject({ matches_count: 0 }); expect(h.writes).not.toHaveBeenCalled(); });
  it("filters chosen material on server, not UI", async () => {
    const p = { project_context: buildAtticContext({ ...DEFAULT_ATTIC_DRAFT, illustration: false, preferredMaterial: "cellulose" }, "fr", "/subventions/renoclimat") };
    const unknown = harness(); expect(await (await unknown.call(p)).json()).toMatchObject({ matches_count: 0, reason: "material_support_unconfirmed" });
    const supported = harness({ material: true }); expect(await (await supported.call(p)).json()).toMatchObject({ matches_count: 1 }); expect(supported.writes).not.toHaveBeenCalled();
  });
  it("vermiculite never receives generic attic recommendations", async () => { const h = harness(); expect(await (await h.call({ project_context: buildAtticContext({ ...DEFAULT_ATTIC_DRAFT, illustration: false, currentMaterial: "vermiculite" }, "fr", "/subventions/renoclimat") })).json()).toMatchObject({ matches_count: 0 }); expect(h.writes).not.toHaveBeenCalled(); });
  it("generic insulation is excluded without declared attic capability", async () => { const h = harness({ attic: false }); expect(await (await h.call()).json()).toMatchObject({ matches_count: 0 }); expect(h.writes).not.toHaveBeenCalled(); });
  it("keeps existing real-user authentication requirement", async () => { const h = harness({ authenticated: false }); expect((await h.call()).status).toBe(401); expect(h.reads).toEqual([]); expect((await h.call({}, "")).status).toBe(401); });
  it("propagates a failed capability query instead of treating it as empty", async () => { const h = harness({ errorTable: "contractor_matching_rules" }); expect((await h.call()).status).toBe(500); expect(h.writes).not.toHaveBeenCalled(); });
  it("rate limits the bounded preview without creating usage rows", async () => { const h = harness(); for (let n = 0; n < 30; n++) expect((await h.call()).status).toBe(200); expect((await h.call()).status).toBe(429); expect(h.writes).not.toHaveBeenCalled(); });
  const reno = { action: "reno_preview", propertyId: "00000000-0000-4000-8000-000000000001", category: "isolation", project_context: { service: "isolation", surface: "Murs", timing: "Cet été", language: "fr" } };
  it("reads the real contractor schema and awards language fit only from declared profile answers", async () => {
    const unknown = harness({ attic: false });
    const declared = harness({ attic: false, matchingProfiles: [{ answers: { languages: ["fr", "en"] } }] });
    const withoutLanguage = await (await unknown.call(reno)).json();
    const withLanguage = await (await declared.call(reno)).json();
    expect(withoutLanguage).toMatchObject({ ok: true, matches_count: 1 });
    expect(withLanguage.match.score).toBe(withoutLanguage.match.score + 5);
    expect(unknown.writes).not.toHaveBeenCalled(); expect(declared.writes).not.toHaveBeenCalled();
  });
  it("does not revive an old language declaration or interpret malformed values as a match", async () => {
    const baseline = await (await harness({ attic: false }).call(reno)).json();
    for (const languages of [undefined, null, "fr", [null, 42], []]) {
      const h = harness({ attic: false, matchingProfiles: [{ answers: { languages } }, { answers: { languages: ["fr"] } }] });
      const result = await (await h.call(reno)).json();
      expect(result.match.score).toBe(baseline.match.score); expect(h.writes).not.toHaveBeenCalled();
    }
  });
  it("native preview uses canonical gates and returns only one winner with no lead", async () => {
    const h = harness({ attic: false }); const result = await (await h.call(reno)).json();
    expect(result).toMatchObject({ preview: true, matches_count: 1, question: null, match: { id: "synthetic-pro" } });
    expect(h.reads).not.toContain("leads"); expect(h.writes).not.toHaveBeenCalled();
  });
  it("native preview cannot use a missing or other-owner property", async () => {
    const h = harness({ propertyMissing: true }); expect((await h.call(reno)).status).toBe(403); expect(h.writes).not.toHaveBeenCalled();
  });
  it("native preview keeps suspended licences excluded even with financing preference", async () => {
    const h = harness({ licenceBlocked: true }); expect(await (await h.call({ ...reno, project_context: { ...reno.project_context, financingPreference: "yes" } })).json()).toMatchObject({ matches_count: 0 }); expect(h.writes).not.toHaveBeenCalled();
  });
});
