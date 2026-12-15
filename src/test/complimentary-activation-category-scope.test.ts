// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Isolated synthetic data; reproduces the actual production category FK.
const ADMIN = "00000000-0000-4000-8000-000000000001";
const OWNER = "00000000-0000-4000-8000-000000000002";
const CONTRACTOR = "00000000-0000-4000-8000-000000000003";
const CATEGORY = "00000000-0000-4000-8000-000000000004";
const initial = readFileSync("supabase/staged/reno-bulles-profile-20261215/complimentary-activation.sql", "utf8");
const followup = readFileSync("supabase/staged/reno-bulles-profile-20261215/complimentary-category-scope.sql", "utf8");
const original = readFileSync("drizzle/migrations/0062_admin_complimentary_activation.sql", "utf8");
const entitlement = readFileSync("supabase/migrations/20260910123000_free_service_entitlement_continuity.sql", "utf8");
const offerStatus = readFileSync("supabase/migrations/20260916172726_e2f6087f-c0ef-4f99-b784-7d49f1d791af.sql", "utf8");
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
  slug text, city text, aipp_score numeric, specialty text, onboarding_status text,
  google_calendar_connected boolean,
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
CREATE TABLE contractor_subscriptions (contractor_id uuid, payment_status text, status text, plan_id text, payment_method text, current_period_end timestamptz);
CREATE TABLE service_categories (id uuid PRIMARY KEY, slug text);
CREATE TABLE contractor_category_assignments (contractor_id uuid, category_id uuid, is_primary boolean);
CREATE TABLE contractor_service_areas (contractor_id uuid, city_name text, is_primary boolean);
CREATE TABLE founder_eligible_categories (slug text PRIMARY KEY, name_fr text, group_type text, is_active boolean DEFAULT true, internal_cap_per_city integer DEFAULT 3);
CREATE TABLE founder_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, user_id uuid, business_name text,
  email text, phone text, city text, category_slug text NOT NULL
    CONSTRAINT founder_memberships_category_slug_fkey REFERENCES founder_eligible_categories(slug),
  status text, founder_start timestamptz,
  founder_end timestamptz, source text, offer_code text, attribution jsonb,
  updated_at timestamptz DEFAULT now(), created_at timestamptz DEFAULT now()
);
CREATE TABLE growth_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), payload jsonb, type text, status text);
CREATE TABLE admin_activation_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, override_type text,
  override_value numeric, reason text, starts_at timestamptz, ends_at timestamptz, created_by_admin_id uuid
);
CREATE TABLE contractor_entitlements (
  contractor_id uuid UNIQUE, can_receive_appointments boolean, can_be_matched boolean,
  public_profile_enabled boolean, valid_until timestamptz, priority_matching text DEFAULT 'normal',
  updated_at timestamptz DEFAULT now()
);
CREATE TABLE contractor_matching_status (
  contractor_id uuid UNIQUE, is_eligible boolean, eligibility_reason text,
  accepting_new_projects boolean, capacity_status text DEFAULT 'available',
  last_evaluated_at timestamptz DEFAULT now()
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
  await database.exec(original);
  await database.exec(initial);
  await database.exec(`CREATE TRIGGER trg_publish_contractor_on_free_activation
    AFTER INSERT OR UPDATE OF status,contractor_id,user_id ON founder_memberships
    FOR EACH ROW EXECUTE FUNCTION publish_contractor_on_free_activation()`);
  await database.exec(entitlement);
  await database.exec(offerStatus);
  if (patched) await database.exec(followup);
  return database;
}

async function seed(database: PGlite, category = "peinture-interieure") {
  await database.exec(`TRUNCATE contractors,contractor_credentials,contractor_subscriptions,
    service_categories,contractor_category_assignments,contractor_service_areas,founder_memberships,
    founder_eligible_categories,growth_tasks,admin_activation_overrides,contractor_entitlements,
    contractor_matching_status,admin_activation_events,contractor_activation_ledger;
    INSERT INTO founder_eligible_categories(slug,name_fr,group_type)
      VALUES('entretien-menager','Synthetic local service','local_service');
    INSERT INTO contractors(id,user_id,business_name,email,rbq_compliance_status,account_status,
      rbq_number,verification_status,admin_verified,is_published,is_discoverable,activation_status,
      is_accepting_appointments,booking_enabled,specialty,city)
    VALUES('${CONTRACTOR}','${OWNER}','Synthetic Painting','profile@example.invalid','not_provided',
      'active','1234-5678-01','verified',false,true,true,'not_ready',true,true,'Peinture intérieure','Testville');
    INSERT INTO contractor_category_assignments VALUES('${CONTRACTOR}','${CATEGORY}',true);
    INSERT INTO contractor_service_areas VALUES('${CONTRACTOR}','Testville',true);
    SELECT set_config('test.uid','${ADMIN}',false);`);
  await database.query("INSERT INTO service_categories VALUES($1,$2)",[CATEGORY,category]);
}

async function activate(database = db) {
  return (await database.query<{ result: { ok: boolean; already_active?: boolean; expires_at: string } }>(
    `SELECT admin_activate_free_year($1,$2,$3,$4,$5) AS result`,
    [CONTRACTOR,"1234-5678-01","Synthetic Contracting Inc.",
      "https://www.pes.rbq.gouv.qc.ca/RegistreLicences/FicheDetenteur/1234567801?mode=Entreprise",
      "First year expressly approved; synthetic registry identity and finishing-work licence checked."]
  )).rows[0].result;
}

beforeAll(async () => { db = await setup(); }, 30000);
beforeEach(async () => { await seed(db); });
afterAll(async () => { await db?.close(); });

describe("administrative free-year category scope", () => {
  it("reproduces the real FK failure and atomic rollback after the first repair", async () => {
    const previous = await setup(false);
    try {
      await seed(previous);
      await expect(activate(previous)).rejects.toThrow("founder_memberships_category_slug_fkey");
      expect((await previous.query("SELECT public_status FROM contractors")).rows)
        .toEqual([{public_status:"published_pending_verification"}]);
      for (const table of ["founder_memberships","contractor_credentials","contractor_activation_ledger"])
        expect((await previous.query(`SELECT count(*)::int AS n FROM ${table}`)).rows).toEqual([{n:0}]);
    } finally { await previous.close(); }
  }, 30000);

  it("activates an approved exception without assigning another service or expanding the public offer", async () => {
    const result = await activate(); expect(result.ok).toBe(true);
    expect((await db.query("SELECT category_slug,source,attribution->>'service_category_slug' AS canonical_category FROM founder_memberships")).rows)
      .toEqual([{category_slug:null,source:"admin_reviewed_free_year",canonical_category:"peinture-interieure"}]);
    expect((await db.query("SELECT c.user_id,c.public_status,cat.slug FROM contractors c JOIN contractor_category_assignments a ON a.contractor_id=c.id JOIN service_categories cat ON cat.id=a.category_id")).rows)
      .toEqual([{user_id:OWNER,public_status:"verified_active",slug:"peinture-interieure"}]);
    expect((await db.query("SELECT city_name FROM contractor_service_areas")).rows).toEqual([{city_name:"Testville"}]);
    expect((await db.query("SELECT slug FROM founder_eligible_categories")).rows).toEqual([{slug:"entretien-menager"}]);
    expect((await db.query("SELECT count(*)::int AS n FROM contractor_subscriptions")).rows).toEqual([{n:0}]);
    expect((await db.query("SELECT contractor_id,payment_method FROM v_contractor_alex_eligible")).rows)
      .toEqual([{contractor_id:CONTRACTOR,payment_method:"free"}]);
  });

  it("retains normal user entitlement continuity with a nullable offer category", async () => {
    await activate(); await db.query("SELECT set_config('test.uid',$1,false)",[OWNER]);
    const result = (await db.query<{r:unknown}>("SELECT get_my_free_service_entitlement() AS r")).rows[0].r;
    expect(result).toMatchObject({authenticated:true,active:true,contractor_id:CONTRACTOR,category_slug:null,offer_code:"free_year_local_service"});
  });

  it("does not consume a public category/city slot or make painting self-service eligible", async () => {
    await activate();
    const offer = async (category:string|null) => (await db.query<{r:unknown}>("SELECT local_service_offer_status('Testville',$1) AS r",[category])).rows[0].r;
    expect(await offer("entretien-menager")).toMatchObject({eligible:true,claimed:0,city_claimed:0,city_remaining:10});
    expect(await offer("peinture-interieure")).toMatchObject({eligible:false,reason:"category_not_eligible"});
    expect(await offer(null)).toMatchObject({eligible:false,reason:"missing_city_or_category"});
  });

  it("keeps the existing offer-category behavior when the declared category is eligible", async () => {
    await seed(db,"entretien-menager"); await activate();
    expect((await db.query("SELECT category_slug,attribution->>'service_category_slug' AS canonical_category FROM founder_memberships")).rows)
      .toEqual([{category_slug:"entretien-menager",canonical_category:"entretien-menager"}]);
    const result=(await db.query<{r:unknown}>("SELECT local_service_offer_status('Testville','entretien-menager') AS r")).rows[0].r;
    expect(result).toMatchObject({claimed:1,city_claimed:1});
  });

  it("retains the FK and rejects null categories for every nonadministrative source", async () => {
    await activate();
    await expect(db.exec("UPDATE founder_memberships SET category_slug='unlisted-service'"))
      .rejects.toThrow("founder_memberships_category_slug_fkey");
    for (const source of [null,"activation_link","public_founder_landing","public_free_join"])
      await expect(db.query("UPDATE founder_memberships SET source=$1",[source]))
        .rejects.toThrow("founder_memberships_admin_category_scope");
    await expect(db.exec("UPDATE founder_memberships SET attribution='{}'::jsonb"))
      .rejects.toThrow("founder_memberships_admin_category_scope");
    await expect(db.exec("UPDATE founder_memberships SET contractor_id=NULL"))
      .rejects.toThrow("founder_memberships_admin_category_scope");
  });

  it("preserves the administrator and validated canonical-service requirements", async () => {
    await db.query("SELECT set_config('test.uid',$1,false)",[OWNER]);
    await expect(activate()).rejects.toThrow("admin_required");
    await db.query("SELECT set_config('test.uid',$1,false)",[ADMIN]);
    await db.exec("DELETE FROM contractor_category_assignments");
    await expect(activate()).rejects.toThrow("services_and_territory_required");
    expect((await db.query("SELECT count(*)::int AS n FROM founder_memberships")).rows).toEqual([{n:0}]);
  });

  it("is idempotent without resetting the approved year or duplicating evidence", async () => {
    const first=await activate(); const second=await activate();
    expect(second).toMatchObject({ok:true,already_active:true,expires_at:first.expires_at});
    for (const table of ["founder_memberships","contractor_credentials","contractor_activation_ledger","admin_activation_events"])
      expect((await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows).toEqual([{n:1}]);
  });
});
