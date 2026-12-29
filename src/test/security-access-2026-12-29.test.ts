// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const dir = "supabase/staged/security-access-2026-12-29";
const migration = readFileSync(`${dir}/migration.sql`, "utf8");
const rollback = readFileSync(`${dir}/rollback.sql`, "utf8");
const GUARDS = [
  "protect_contractor_rbq_fields", "guard_agent_outreach_message", "manual_import_rows_send_guard",
  "guard_lead_attribution_change", "portfolio_doors_guard", "portfolio_property_owner_guard",
  "guard_annual_presence_overlap", "guard_contractor_calendar_delegation", "enforce_contractor_evening_cap",
];
const ADMIN_ONLY = [
  "alex_runtime_conflicts", "alex_score_reveal_steps", "alex_score_reveal_events",
  "alex_response_policy_versions", "prospection_agent_rules",
];

async function as(db: PGlite, role: "anon" | "authenticated" | "service_role", uid: string | null = null) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE ${role}`);
}
const count = async (db: PGlite, rel: string) =>
  Number((await db.query<{ c: number }>(`SELECT count(*)::int c FROM public.${rel}`)).rows[0].c);

async function createDatabase() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin', 'contractor');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(_user uuid, _role public.app_role) RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
      $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user AND role = _role) $$;
    INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin');

    CREATE TABLE public.alex_runtime_conflicts(id serial PRIMARY KEY, conflict_type text);
    CREATE TABLE public.alex_score_reveal_steps(id serial PRIMARY KEY, step_key text);
    CREATE TABLE public.alex_score_reveal_events(id serial PRIMARY KEY, event_key text);
    CREATE TABLE public.alex_response_policy_versions(id serial PRIMARY KEY, version_name text);
    CREATE TABLE public.prospection_agent_rules(id serial PRIMARY KEY, rule_name text);
    CREATE TABLE public.review_media(id serial PRIMARY KEY, url text);
    CREATE TABLE public.lead_pipe_page_views(id serial PRIMARY KEY, user_id uuid, event text);
    CREATE TABLE public.lead_pipe_affiliate_clicks(id serial PRIMARY KEY, user_id uuid, product_key text);
    CREATE TABLE public.contractors(id serial PRIMARY KEY, business_name text, rbq text, plan_id text);
    INSERT INTO public.contractors(business_name, plan_id) VALUES ('Synthetic Co', 'presence');
    CREATE VIEW public.v_contractor_alex_eligible AS SELECT id AS contractor_id, plan_id FROM public.contractors;

    CREATE POLICY "alex_runtime_conflicts_public_insert" ON public.alex_runtime_conflicts FOR INSERT TO public WITH CHECK (true);
    CREATE POLICY "alex_runtime_conflicts_public_read" ON public.alex_runtime_conflicts FOR SELECT TO public USING (true);
    CREATE POLICY "Public insert steps" ON public.alex_score_reveal_steps FOR INSERT TO public WITH CHECK (true);
    CREATE POLICY "Public read steps" ON public.alex_score_reveal_steps FOR SELECT TO public USING (true);
    CREATE POLICY "Public insert events" ON public.alex_score_reveal_events FOR INSERT TO public WITH CHECK (true);
    CREATE POLICY "Public read events" ON public.alex_score_reveal_events FOR SELECT TO public USING (true);
    CREATE POLICY "Anyone reads policies" ON public.alex_response_policy_versions FOR SELECT TO public USING (true);
    CREATE POLICY "Admins can manage rules" ON public.prospection_agent_rules FOR ALL TO authenticated
      USING (public.has_role(auth.uid(), 'admin'));
    CREATE POLICY "Authenticated users can view rules" ON public.prospection_agent_rules FOR SELECT TO authenticated USING (true);
    CREATE POLICY "Public read verified review media" ON public.review_media FOR SELECT TO anon USING (true);
    CREATE POLICY "lppv insert anyone" ON public.lead_pipe_page_views FOR INSERT TO public WITH CHECK (true);
    CREATE POLICY "lpac insert anyone" ON public.lead_pipe_affiliate_clicks FOR INSERT TO public WITH CHECK (true);
  `);
  for (const t of [...ADMIN_ONLY, "review_media", "lead_pipe_page_views", "lead_pipe_affiliate_clicks"]) {
    await db.exec(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;
      GRANT ALL ON public.${t} TO anon, authenticated, service_role;
      GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
      INSERT INTO public.${t} DEFAULT VALUES;`);
  }
  await db.exec(`GRANT ALL ON public.contractors, public.v_contractor_alex_eligible TO anon, authenticated, service_role;`);
  for (const g of GUARDS) {
    await db.exec(`CREATE FUNCTION public.${g}() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS
      $$ BEGIN IF NEW.rbq = 'blocked' THEN RAISE EXCEPTION 'guard ${g}'; END IF; RETURN NEW; END $$;`);
  }
  await db.exec(`CREATE TRIGGER rbq_guard BEFORE INSERT OR UPDATE ON public.contractors
    FOR EACH ROW EXECUTE FUNCTION public.protect_contractor_rbq_fields();`);
  return db;
}

describe("2026-12-29 bounded access tightening", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createDatabase();
    await as(db, "anon");
    for (const t of ADMIN_ONLY.filter((t) => t !== "prospection_agent_rules")) expect(await count(db, t)).toBe(1);
    expect(await count(db, "v_contractor_alex_eligible")).toBe(1);
    await db.exec("RESET ROLE");
    await db.exec(migration);
  });

  it("visitors and ordinary accounts no longer read internal tables; admins and the server still do", async () => {
    for (const t of [...ADMIN_ONLY, "review_media"]) {
      await as(db, "anon");
      await expect(db.query(`SELECT * FROM public.${t}`)).rejects.toThrow(/permission denied/);
      if (t === "review_media") continue;
      await as(db, "authenticated", USER_A);
      expect(await count(db, t)).toBe(0);
      await as(db, "authenticated", ADMIN);
      expect(await count(db, t)).toBe(1);
      await as(db, "service_role");
      expect(await count(db, t)).toBe(1);
    }
  });

  it("nobody but the server writes runtime conflicts or reveal steps", async () => {
    for (const t of ["alex_runtime_conflicts", "alex_score_reveal_steps"]) {
      await as(db, "anon");
      await expect(db.query(`INSERT INTO public.${t} DEFAULT VALUES`)).rejects.toThrow();
      await as(db, "authenticated", USER_A);
      await expect(db.query(`INSERT INTO public.${t} DEFAULT VALUES`)).rejects.toThrow(/row-level security/);
      await as(db, "service_role");
      await db.query(`INSERT INTO public.${t} DEFAULT VALUES`);
    }
  });

  it("the browser keeps its telemetry inserts", async () => {
    await as(db, "anon");
    await db.query("INSERT INTO public.alex_score_reveal_events(event_key) VALUES ('started')");
    await db.query("INSERT INTO public.lead_pipe_page_views(event) VALUES ('view')");
    await db.query("INSERT INTO public.lead_pipe_affiliate_clicks(product_key) VALUES ('kit')");
    await as(db, "authenticated", USER_A);
    await db.query(`INSERT INTO public.lead_pipe_page_views(user_id, event) VALUES ('${USER_A}', 'view')`);
  });

  it("a page view cannot be attributed to another account", async () => {
    await as(db, "anon");
    await expect(db.query(`INSERT INTO public.lead_pipe_page_views(user_id) VALUES ('${USER_B}')`)).rejects.toThrow(/row-level security/);
    await as(db, "authenticated", USER_A);
    await expect(db.query(`INSERT INTO public.lead_pipe_page_views(user_id) VALUES ('${USER_B}')`)).rejects.toThrow(/row-level security/);
    await expect(db.query(`INSERT INTO public.lead_pipe_affiliate_clicks(user_id) VALUES ('${USER_B}')`)).rejects.toThrow(/row-level security/);
  });

  it("the internal eligibility view is server-only", async () => {
    for (const [role, uid] of [["anon", null], ["authenticated", USER_A], ["authenticated", ADMIN]] as const) {
      await as(db, role, uid);
      await expect(db.query("SELECT * FROM public.v_contractor_alex_eligible")).rejects.toThrow(/permission denied/);
    }
    await as(db, "service_role");
    expect(await count(db, "v_contractor_alex_eligible")).toBe(1);
  });

  it("guard triggers still fire for accounts that can no longer call them", async () => {
    await as(db, "authenticated", USER_A);
    for (const g of GUARDS) {
      const r = await db.query<{ ok: boolean }>(`SELECT has_function_privilege('public.${g}()', 'EXECUTE') ok`);
      expect(r.rows[0].ok).toBe(false);
    }
    await db.query("INSERT INTO public.contractors(business_name, rbq) VALUES ('Allowed', '1234')");
    await expect(db.query("INSERT INTO public.contractors(business_name, rbq) VALUES ('Blocked', 'blocked')")).rejects.toThrow(/guard protect_contractor_rbq_fields/);
  });

  it("the rollback restores the previous access", async () => {
    const fresh = await createDatabase();
    await fresh.exec(migration);
    await fresh.exec(rollback);
    await as(fresh, "anon");
    expect(await count(fresh, "alex_runtime_conflicts")).toBe(1);
    expect(await count(fresh, "v_contractor_alex_eligible")).toBe(1);
    await fresh.query(`INSERT INTO public.lead_pipe_page_views(user_id) VALUES ('${USER_B}')`);
  });
});
