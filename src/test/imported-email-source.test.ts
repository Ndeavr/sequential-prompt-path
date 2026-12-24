// @vitest-environment node
import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { importedEmailSource, qualifyImportedProspects } from "../../supabase/functions/enrich-official-website/qualifyImportedProspects";

const { captures, captureResult } = vi.hoisted(() => ({
  captures: [] as any[][],
  captureResult: { decision: "not_captured", reason: "volume_limit", evidence_id: null },
}));
vi.mock("../../supabase/functions/_shared/caslFirstParty.ts", () => ({
  captureProspectEmail: async (...args: any[]) => { captures.push(args); return captureResult; },
}));
vi.mock("../../supabase/functions/_shared/campaignSelection.ts", () => ({
  POLICY_COLS: "campaign_key",
  prospectTradeSlug: () => "peintre",
  selectEmailCampaign: (_policies: unknown, _trade: unknown, campaign: string | null) => ({
    ok: true, campaign_key: campaign ?? "entry350-hiver-2026",
  }),
}));

const website = "https://synthetic-painting.test";
const baseProspect = { id: "synthetic-import", business_name: "Synthetic Painting", email: "info@synthetic-painting.test", website_url: website, email_source_url: null, source_urls: { public_source_url: website + "/partnership/" }, category: "peintre", service_category_slug: null, city: "Laval", outreach_status: "none", verification_status: "verified" };
const anchor = { id: "synthetic-anchor", email: baseProspect.email, trade: "peintre", category_slug: "peintre", source_record_id: baseProspect.id, do_not_contact: false, suppression_reason: null };
const lead = { id: "synthetic-lead", metadata_json: { verified_prospect_id: baseProspect.id }, source_prospect_id: anchor.id, trade: "peintre", category_primary: "peintre", city: "Laval", website_url: website, official_domain: "synthetic-painting.test" };
function fakeDb(prospect: any = baseProspect, options: { suppressed?: boolean; anchor?: Partial<typeof anchor> } = {}) {
  const queries: { table: string; fields: string }[] = [], writes: { table: string; value: unknown }[] = [];
  const sb = { from(table: string) {
    let selected = "*", operation = "select"; let value: unknown;
    const q = {
      select(fields: string) { selected = fields; queries.push({ table, fields }); return q; },
      eq() { return q; }, is() { return q; }, limit() { return q; },
      insert(input: unknown) { operation = "insert"; value = input; writes.push({ table, value }); return q; },
      update(input: unknown) { operation = "update"; value = input; writes.push({ table, value }); return q; },
      maybeSingle() { return Promise.resolve(result(true)); },
      single() { return Promise.resolve(result(true)); },
      then(resolve: any, reject: any) { return Promise.resolve(result(false)).then(resolve, reject); },
    };
    function result(single: boolean) {
      if (operation !== "select") return { data: null, error: null };
      let rows;
      if (table === "casl_campaign_policies") rows = [{ campaign_key: "entry350-hiver-2026" }];
      else if (table === "verified_contractor_prospects") rows = [Object.fromEntries(selected.split(",").map(k => [k, prospect[k]]))];
      else if (table === "suppressed_emails") rows = options.suppressed ? [{ email: prospect.email }] : [];
      else if (table === "contractor_prospects") rows = [{ ...anchor, ...options.anchor }];
      else if (table === "contractor_leads") rows = [lead];
      else throw new Error("Unexpected read table: " + table);
      return { data: single ? rows[0] ?? null : rows, error: null };
    }
    return q;
  } };
  return { sb, queries, writes };
}
test("uses recorded same-origin contact URL and email-specific priority", () => {
  assert.equal(importedEmailSource(baseProspect), website + "/partnership/");
  assert.equal(importedEmailSource({ ...baseProspect, email_source_url: website + "/contact" }), website + "/contact");
});
for (const bad of ["https://directory.test/contact", "https://synthetic-painting.test.attacker.test/contact", "https://www.synthetic-painting.test/contact", "http://synthetic-painting.test/contact", "https://synthetic-painting.test:8443/contact", "https://user:secret@synthetic-painting.test/contact", "//synthetic-painting.test/contact", "javascript:alert(1)", null, 42]) {
  test("rejects unsafe or different-origin provenance: " + String(bad), () => {
    assert.equal(importedEmailSource({ website_url: website, source_urls: { public_source_url: bad } }), website);
  });
}
test("keeps root fallback and uses valid public source after invalid email source", () => {
  assert.equal(importedEmailSource({ website_url: website + "/fr/" }), website + "/fr/");
  assert.equal(importedEmailSource({ website_url: "" }), "");
  assert.equal(importedEmailSource({ ...baseProspect, email_source_url: "mailto:info@synthetic-painting.test" }), website + "/partnership/");
});
test("qualifier reads persisted provenance and passes it to canonical capture; volume denial remains denial", async () => {
  captures.length = 0;
  const d = fakeDb();
  const result = await qualifyImportedProspects(d.sb, [baseProspect.id], {}, false, "entry350-hiver-2026");
  assert.equal(captures.length, 1);
  assert.equal(captures[0][1].source_url, website + "/partnership/");
  assert.equal(captures[0][5], false);
  assert.equal(result.results[0].decision, "not_captured");
  assert.equal(result.results[0].reason, "volume_limit");
  assert.equal(result.results[0].evidence_id, null);
  assert.equal(result.results[0].human_signature_claimed, false);
  assert.equal(result.sent, 0);
  assert.equal(d.writes.length, 1);
  assert.equal(d.writes[0].table, "agent_logs");
});
test("different-origin persisted provenance reaches capture only as original official website", async () => {
  captures.length = 0;
  const d = fakeDb({ ...baseProspect, source_urls: { public_source_url: "https://directory.test/entry" } });
  await qualifyImportedProspects(d.sb, [baseProspect.id], {});
  assert.equal(captures.length, 1);
  assert.equal(captures[0][1].source_url, website);
});
test("hosted email domain mismatch still stops before anchor access or capture", async () => {
  captures.length = 0;
  const d = fakeDb({ ...baseProspect, email: "synthetic-business@gmail.com" });
  const result = await qualifyImportedProspects(d.sb, [baseProspect.id], {});
  assert.equal(result.results[0].reason, "email_domain_differs_from_official_site");
  assert.equal(captures.length, 0);
  assert.equal(d.queries.some(q => q.table === "contractor_prospects"), false);
  assert.equal(d.writes.every(w => w.table === "agent_logs"), true);
});
test("email suppression still blocks capture", async () => {
  captures.length = 0;
  const d = fakeDb(baseProspect, { suppressed: true });
  const result = await qualifyImportedProspects(d.sb, [baseProspect.id], {});
  assert.equal(result.results[0].reason, "suppressed");
  assert.equal(captures.length, 0);
});
test("canonical do-not-contact still blocks capture", async () => {
  captures.length = 0;
  const d = fakeDb(baseProspect, { anchor: { do_not_contact: true } });
  const result = await qualifyImportedProspects(d.sb, [baseProspect.id], {});
  assert.equal(result.results[0].reason, "opted_out_or_suppressed");
  assert.equal(captures.length, 0);
});
test("read-only mode remains capture-free and write-free", async () => {
  captures.length = 0;
  const d = fakeDb();
  const result = await qualifyImportedProspects(d.sb, [baseProspect.id], {}, true);
  assert.equal(result.results[0].decision, "ready_for_capture");
  assert.equal(captures.length, 0);
  assert.equal(d.writes.length, 0);
});
