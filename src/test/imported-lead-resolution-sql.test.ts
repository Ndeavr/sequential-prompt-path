// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { resolveImportedLead } from "../../supabase/functions/enrich-official-website/qualifyImportedProspects";

const verified = "00000000-0000-4000-8000-000000000001";
const lead = "00000000-0000-4000-8000-000000000002";
const anchor = "00000000-0000-4000-8000-000000000003";
let db: PGlite;

// Only SELECT is implemented: an accidental write or RPC fails this harness.
const sb = { from(table: string) {
  if (!["verified_contractor_prospects", "contractor_leads"].includes(table)) throw new Error("unexpected_table");
  let field = "", value: unknown, limit = 2;
  const run = async (single = false) => {
    const fields: Record<string, string> = { id: "id", email_normalized: "email_normalized", "metadata_json->>verified_prospect_id": "metadata_json->>'verified_prospect_id'" };
    if (!fields[field]) throw new Error("unexpected_filter");
    try {
      const r = await db.query(`SELECT * FROM ${table} WHERE ${fields[field]}=$1 LIMIT ${limit}`, [value]);
      return { data: single ? r.rows[0] ?? null : r.rows, error: single && r.rows.length !== 1 ? { code: "row_not_found" } : null };
    } catch { return { data: null, error: { code: "query_failed" } }; }
  };
  const q = {
    select: () => q,
    eq: (f: string, v: unknown) => { field = f; value = v; return q; },
    limit: (n: number) => { limit = n; return q; },
    single: () => run(true),
    then: (resolve: (r: unknown) => unknown, reject: (e: unknown) => unknown) => run().then(resolve, reject),
  };
  return q;
} };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN;
    CREATE TABLE verified_contractor_prospects(id uuid PRIMARY KEY, email text);
    CREATE TABLE contractor_leads(id uuid PRIMARY KEY, email_normalized text, metadata_json jsonb,
      source_prospect_id uuid, trade text, category_primary text, city text, website_url text,
      official_domain text, do_not_contact boolean, last_contacted_at timestamptz);
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO service_role;
  `);
}, 30000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("RESET ROLE; TRUNCATE contractor_leads, verified_contractor_prospects");
  await db.query("INSERT INTO verified_contractor_prospects VALUES($1,'  INFO@EXAMPLE.TEST  ')", [verified]);
});
async function seed(id = lead, linked = true) {
  await db.query(`INSERT INTO contractor_leads(id,email_normalized,metadata_json,source_prospect_id,do_not_contact,last_contacted_at)
    VALUES($1,'info@example.test',$2,$3,true,'2026-01-01')`, [id, linked ? { verified_prospect_id: verified } : {}, anchor]);
}

describe("canonical import resolution, actual PostgreSQL, synthetic records", () => {
  it("returns the same linked ID on repeated imports without changing exclusions, history or the canonical anchor", async () => {
    await seed();
    const before = await db.query("SELECT row_to_json(l) AS row FROM contractor_leads l");
    await db.exec("SET ROLE service_role");
    for (let i = 0; i < 3; i++) expect((await resolveImportedLead(sb, verified)).lead_id).toBe(lead);
    expect(await db.query("SELECT row_to_json(l) AS row FROM contractor_leads l")).toEqual(before);
  });
  it("uses the stored prospect email for a unique legacy lead", async () => {
    await seed(lead, false);
    expect((await resolveImportedLead(sb, verified)).lead_id).toBe(lead);
  });
  it("does not create a lead, anchor, consent or send when qualification is still needed", async () => {
    expect(await resolveImportedLead(sb, verified)).toEqual({ lead_id: null });
    expect((await db.query("SELECT count(*) AS n FROM contractor_leads")).rows[0]).toEqual({ n: 0 });
  });
  it.each([true, false])("refuses ambiguous linked or email identities (linked=%s)", async (linked) => {
    await seed(lead, linked);
    await seed("00000000-0000-4000-8000-000000000004", linked);
    expect(await resolveImportedLead(sb, verified)).toEqual({ lead_id: null, reason: "lead_ambiguous" });
  });
  it("does not match empty emails from unrelated records", async () => {
    await db.exec("UPDATE verified_contractor_prospects SET email=NULL");
    await seed(lead, false);
    await db.exec("UPDATE contractor_leads SET email_normalized=''");
    expect(await resolveImportedLead(sb, verified)).toEqual({ lead_id: null });
  });
  it.each(["anon", "authenticated"])("fails closed without service access (%s)", async (role) => {
    await db.exec(`SET ROLE ${role}`);
    await expect(resolveImportedLead(sb, verified)).rejects.toThrow("imported_prospect_unreadable");
  });
  it("propagates a missing prospect instead of returning success", async () => {
    await expect(resolveImportedLead(sb, lead)).rejects.toThrow("imported_prospect_unreadable");
  });
});
