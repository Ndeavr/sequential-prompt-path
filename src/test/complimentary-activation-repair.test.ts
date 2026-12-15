// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Synthetic isolated Postgres only. No production actor or contractor records.
const ADMIN = "00000000-0000-4000-8000-000000000001";
const OWNER = "00000000-0000-4000-8000-000000000002";
const CONTRACTOR = "00000000-0000-4000-8000-000000000003";
const CATEGORY = "00000000-0000-4000-8000-000000000004";
const registry = "https://www.pes.rbq.gouv.qc.ca/RegistreLicences/FicheDetenteur/1234567801?mode=Entreprise";
const oldDefinitions = readFileSync("drizzle/migrations/0062_admin_complimentary_activation.sql", "utf8").split("-- Both paid subscriptions")[0];
const repair = readFileSync("supabase/staged/reno-bulles-profile-20261215/complimentary-activation.sql", "utf8");
let db: PGlite;

const schema = `
CREATE SCHEMA auth;
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('test.uid',true),'')::uuid
$$;
CREATE FUNCTION public.has_role(who uuid, role_name text) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce(who='${ADMIN}'::uuid AND role_name='admin',false)
$$;
CREATE TABLE contractors (
  id uuid PRIMARY KEY, user_id uuid, business_name text, email text, phone text,
  rbq_compliance_status text, rbq_expiry_date date, account_status text,
  rbq_number text, license_number text, legal_name text, rbq_verified_at timestamptz,
  rbq_last_check timestamptz, verification_status text, admin_verified boolean,
  verified_at timestamptz, reviewed_by uuid, reviewed_at timestamptz, verification_notes text,
  is_published boolean, is_discoverable boolean, activation_status text,
  is_accepting_appointments boolean, booking_enabled boolean, admin_note text,
  updated_at timestamptz DEFAULT now(),
  public_status text GENERATED ALWAYS AS (CASE WHEN NOT coalesce(is_published,false) THEN 'unpublished'
    WHEN verification_status='verified' AND admin_verified THEN 'verified_active'
    ELSE 'published_pending_verification' END) STORED
);
CREATE TABLE contractor_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, credential_type text,
  credential_value text, issuer text, verification_status text, verification_state text,
  credential_status text, verified_by uuid, verified_at timestamptz, source_url text,
  source_last_verified_at timestamptz, data_source text, review_notes text
);
CREATE TABLE contractor_subscriptions (contractor_id uuid, payment_status text, status text);
CREATE TABLE service_categories (id uuid PRIMARY KEY, slug text);
CREATE TABLE contractor_category_assignments (contractor_id uuid, category_id uuid, is_primary boolean);
CREATE TABLE contractor_service_areas (contractor_id uuid, city_name text, is_primary boolean);
CREATE TABLE founder_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, user_id uuid, business_name text,
  email text, phone text, city text, category_slug text, status text, founder_start timestamptz,
  founder_end timestamptz, source text, offer_code text, attribution jsonb, created_at timestamptz DEFAULT now()
);
CREATE TABLE growth_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), payload jsonb, type text, status text);
CREATE TABLE admin_activation_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, override_type text,
  override_value numeric, reason text, starts_at timestamptz, ends_at timestamptz, created_by_admin_id uuid
);
CREATE TABLE contractor_entitlements (
  contractor_id uuid UNIQUE, can_receive_appointments boolean, can_be_matched boolean,
  public_profile_enabled boolean, valid_until timestamptz, updated_at timestamptz DEFAULT now()
);
CREATE TABLE contractor_matching_status (
  contractor_id uuid UNIQUE, is_eligible boolean, eligibility_reason text,
  accepting_new_projects boolean, last_evaluated_at timestamptz DEFAULT now()
);
CREATE TABLE admin_activation_events (
  contractor_id uuid, admin_user_id uuid, event_type text, event_payload_json jsonb
);
-- Production has source and metadata; there is no reason column.
CREATE TABLE contractor_activation_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, action text, source text,
  actor_id uuid, plan_id text, before_state jsonb, after_state jsonb, metadata jsonb,
  created_at timestamptz DEFAULT now()
);
CREATE FUNCTION public.ensure_contractor_public_slug(uuid) RETURNS text LANGUAGE sql AS $$ SELECT 'synthetic-profile'::text $$;
`;

async function setup(patched = true) {
  const database = new PGlite();
  await database.exec(schema);
  await database.exec(oldDefinitions);
  if (patched) await database.exec(repair);
  await database.exec(`CREATE TRIGGER publish_free AFTER INSERT OR UPDATE OF status,contractor_id,user_id
    ON founder_memberships FOR EACH ROW EXECUTE FUNCTION publish_contractor_on_free_activation()`);
  return database;
}

async function seed(database: PGlite) {
  await database.exec(`TRUNCATE contractors,contractor_credentials,contractor_subscriptions,
    service_categories,contractor_category_assignments,contractor_service_areas,founder_memberships,
    growth_tasks,admin_activation_overrides,contractor_entitlements,contractor_matching_status,
    admin_activation_events,contractor_activation_ledger;
    INSERT INTO contractors(id,user_id,business_name,email,rbq_compliance_status,account_status,
      rbq_number,verification_status,admin_verified,is_published,is_discoverable,activation_status,
      is_accepting_appointments,booking_enabled)
    VALUES('${CONTRACTOR}','${OWNER}','Synthetic Painting','profile@example.invalid','not_provided',
      'active','1234-5678-01','verified',false,true,true,'not_ready',true,true);
    INSERT INTO service_categories VALUES('${CATEGORY}','peinture-interieure');
    INSERT INTO contractor_category_assignments VALUES('${CONTRACTOR}','${CATEGORY}',true);
    INSERT INTO contractor_service_areas VALUES('${CONTRACTOR}','Testville',true);
    SELECT set_config('test.uid','${ADMIN}',false);`);
}

async function activate(database = db, source = registry) {
  return (await database.query<{ result: { ok: boolean; already_active?: boolean; membership_id?: string; expires_at: string } }>(
    `SELECT admin_activate_free_year($1,$2,$3,$4,$5) AS result`,
    [CONTRACTOR, "1234-5678-01", "Synthetic Contracting Inc.", source,
      "First year expressly approved; synthetic registry identity and finishing-work licence checked."]
  )).rows[0].result;
}

beforeAll(async () => { db = await setup(); }, 30000);
beforeEach(async () => { await seed(db); });
afterAll(async () => { await db?.close(); });

describe("existing complimentary activation repair", () => {
  it("reproduces both production blockers with the previous routine", async () => {
    const old = await setup(false);
    try {
      await seed(old);
      await expect(activate(old)).rejects.toThrow("official_licence_review_required");
      await expect(activate(old, "https://www.rbq.gouv.qc.ca/registry/synthetic")).rejects.toThrow(/column .*reason.* does not exist/);
      expect((await old.query("SELECT count(*)::int AS n FROM founder_memberships")).rows).toEqual([{ n: 0 }]);
      expect((await old.query("SELECT public_status FROM contractors")).rows).toEqual([{ public_status: "published_pending_verification" }]);
    } finally { await old.close(); }
  }, 30000);

  it("accepts the actual registry host and atomically grants a free year without paid evidence", async () => {
    const result = await activate(); expect(result.ok).toBe(true);
    expect((await db.query("SELECT user_id,public_status,activation_status,rbq_compliance_status,admin_verified FROM contractors")).rows)
      .toEqual([{ user_id: OWNER, public_status: "verified_active", activation_status: "active", rbq_compliance_status: "verified", admin_verified: true }]);
    expect((await db.query("SELECT count(*)::int AS n FROM contractor_subscriptions")).rows).toEqual([{ n: 0 }]);
    expect((await db.query("SELECT source, founder_end=founder_start+interval '12 months' AS twelve_months FROM founder_memberships")).rows)
      .toEqual([{ source: "admin_reviewed_free_year", twelve_months: true }]);
    expect((await db.query("SELECT action,source,(metadata->>'amount_paid_cents')::int AS amount_paid FROM contractor_activation_ledger")).rows)
      .toEqual([{ action: "free_year_activated", source: "founder_membership", amount_paid: 0 }]);
    expect((await db.query("SELECT verified_by,source_url FROM contractor_credentials")).rows).toEqual([{ verified_by: ADMIN, source_url: registry }]);
  });

  it("is idempotent for an already active approved free entitlement", async () => {
    await activate(); expect(await activate()).toMatchObject({ ok: true, already_active: true });
    for (const table of ["founder_memberships", "contractor_credentials", "contractor_activation_ledger", "admin_activation_overrides"])
      expect((await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows).toEqual([{ n: 1 }]);
  });

  it.each(["", OWNER])("preserves the authenticated-admin requirement (%s)", async uid => {
    await db.query("SELECT set_config('test.uid',$1,false)", [uid]);
    await expect(activate()).rejects.toThrow("admin_required");
    expect((await db.query("SELECT count(*)::int AS n FROM founder_memberships")).rows).toEqual([{ n: 0 }]);
  });

  it.each([
    "http://www.pes.rbq.gouv.qc.ca/registry",
    "https://rbq.gouv.qc.ca.evil.invalid/registry",
    "https://evil.invalid/rbq.gouv.qc.ca/registry",
    "https://www.pes.rbq.gouv.qc.ca@evil.invalid/registry",
  ])("rejects a nonofficial source: %s", async source => {
    await expect(activate(db, source)).rejects.toThrow("official_licence_review_required");
    expect((await db.query("SELECT count(*)::int AS n FROM contractor_credentials")).rows).toEqual([{ n: 0 }]);
  });

  it("keeps an adverse licence excluded and an existing paid subscription intact", async () => {
    await db.exec("UPDATE contractors SET rbq_compliance_status='expired'");
    await expect(activate()).rejects.toThrow("licence_adverse_status_requires_separate_review");
    await seed(db);
    await db.exec(`INSERT INTO contractor_subscriptions VALUES('${CONTRACTOR}','paid','active')`);
    await expect(activate()).rejects.toThrow("existing_subscription_review_required");
    expect((await db.query("SELECT count(*)::int AS n FROM founder_memberships")).rows).toEqual([{ n: 0 }]);
  });
});
