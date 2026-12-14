// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const OWNER_A = "11111111-1111-4111-8111-111111111111";
const OWNER_B = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const CONTRACTOR_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DOMAIN_A = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const IMPORT_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CARD_A = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const SERVER_EVENTS = [
  { table: "business_card_extractions", policy: "System can insert extractions", role: "public", values: `import_id, field_name) VALUES ('${IMPORT_A}', 'synthetic')` },
  { table: "contractor_auto_accept_events", policy: "System inserts events", role: "authenticated", values: `contractor_id, decision) VALUES ('${CONTRACTOR_A}', 'synthetic')` },
  { table: "contractor_domain_checks", policy: "service_insert_domain_checks", role: "authenticated", values: `contractor_domain_id) VALUES ('${DOMAIN_A}')` },
  { table: "contractor_domain_deltas", policy: "service_insert_domain_deltas", role: "authenticated", values: `contractor_domain_id) VALUES ('${DOMAIN_A}')` },
  { table: "contractor_domain_events", policy: "service_insert_domain_events", role: "authenticated", values: `contractor_domain_id, event_type) VALUES ('${DOMAIN_A}', 'synthetic')` },
  { table: "email_delivery_events", policy: "System inserts delivery events", role: "public", values: "event_type) VALUES ('synthetic')" },
] as const;
const DIAGNOSTICS = ["runtime_function_health", "runtime_outbound_checks"] as const;
const migration = readFileSync("docs/migrations-staged/20261213_server_events_and_admin_diagnostics.sql", "utf8");

async function as(db: PGlite, role: "anon" | "authenticated" | "service_role", uid: string | null = null) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE ${role}`);
}

async function createDatabase() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin', 'contractor');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(_user uuid, _role public.app_role)
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
      $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user AND role = _role) $$;
    INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin');

    CREATE TABLE public.contractors(id uuid PRIMARY KEY, user_id uuid);
    CREATE TABLE public.contractor_domains(id uuid PRIMARY KEY, contractor_id uuid);
    CREATE TABLE public.business_card_imports(id uuid PRIMARY KEY, uploaded_by_user_id uuid);
    INSERT INTO public.contractors VALUES ('${CONTRACTOR_A}', '${OWNER_A}');
    INSERT INTO public.contractor_domains VALUES ('${DOMAIN_A}', '${CONTRACTOR_A}');
    INSERT INTO public.business_card_imports VALUES ('${IMPORT_A}', '${OWNER_A}');
    GRANT SELECT ON public.contractors, public.contractor_domains, public.business_card_imports
      TO anon, authenticated, service_role;

    CREATE TABLE public.business_card_extractions(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), import_id uuid NOT NULL,
      field_name text NOT NULL, field_value text
    );
    CREATE TABLE public.contractor_auto_accept_events(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid NOT NULL, decision text NOT NULL
    );
    CREATE TABLE public.contractor_domain_checks(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_domain_id uuid NOT NULL
    );
    CREATE TABLE public.contractor_domain_deltas(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_domain_id uuid NOT NULL
    );
    CREATE TABLE public.contractor_domain_events(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_domain_id uuid NOT NULL, event_type text NOT NULL
    );
    CREATE TABLE public.email_delivery_events(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_type text NOT NULL
    );
    CREATE TABLE public.runtime_function_health(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), function_name text NOT NULL, response_excerpt text
    );
    CREATE TABLE public.runtime_outbound_checks(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text
    );
  `);
  for (const entry of SERVER_EVENTS) {
    await db.exec(`
      ALTER TABLE public.${entry.table} ENABLE ROW LEVEL SECURITY;
      GRANT ALL ON public.${entry.table} TO anon, authenticated, service_role;
      CREATE POLICY "${entry.policy}" ON public.${entry.table}
        FOR INSERT TO ${entry.role} WITH CHECK (true);
    `);
  }
  for (const table of DIAGNOSTICS) {
    await db.exec(`
      ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;
      GRANT ALL ON public.${table} TO anon, authenticated, service_role;
      CREATE POLICY auth_select_${table} ON public.${table} FOR SELECT TO authenticated USING (true);
      CREATE POLICY auth_insert_${table} ON public.${table} FOR INSERT TO authenticated WITH CHECK (true);
    `);
  }
  await db.exec(`
    CREATE POLICY "Users can view extractions via import" ON public.business_card_extractions
      FOR SELECT TO public USING (EXISTS (
        SELECT 1 FROM public.business_card_imports bci WHERE bci.id = import_id
        AND (bci.uploaded_by_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
      ));
    CREATE POLICY "Users can update extractions" ON public.business_card_extractions
      FOR UPDATE TO public USING (EXISTS (
        SELECT 1 FROM public.business_card_imports bci WHERE bci.id = import_id
        AND (bci.uploaded_by_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
      ));
    CREATE POLICY "Contractors view own events admins all" ON public.contractor_auto_accept_events
      FOR SELECT TO authenticated USING (EXISTS (
        SELECT 1 FROM public.contractors c WHERE c.id = contractor_id AND c.user_id = auth.uid()
      ) OR public.has_role(auth.uid(), 'admin'));
    CREATE POLICY "Admins view delivery events" ON public.email_delivery_events
      FOR SELECT TO public USING (public.has_role(auth.uid(), 'admin'));
  `);
  for (const kind of ["checks", "deltas", "events"] as const) {
    await db.exec(`
      CREATE POLICY read_own_domain_${kind} ON public.contractor_domain_${kind}
        FOR SELECT TO authenticated USING (
          contractor_domain_id IN (
            SELECT cd.id FROM public.contractor_domains cd JOIN public.contractors c ON c.id = cd.contractor_id
            WHERE c.user_id = auth.uid()
          ) OR public.has_role(auth.uid(), 'admin')
        );
    `);
  }
  for (const entry of SERVER_EVENTS) {
    await db.exec(`INSERT INTO public.${entry.table}(${entry.values}`);
  }
  await db.exec(`
    UPDATE public.business_card_extractions SET id = '${CARD_A}', field_value = 'original';
    INSERT INTO public.runtime_function_health(function_name,response_excerpt) VALUES ('synthetic', 'internal');
    INSERT INTO public.runtime_outbound_checks(provider) VALUES ('synthetic');
  `);
  return db;
}

async function accessState(db: PGlite) {
  await db.exec("RESET ROLE");
  const policies = await db.query(`
    SELECT tablename, policyname, roles::text, cmd, qual, with_check
    FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname
  `);
  const acl = await db.query(`
    SELECT relname, relacl::text FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY relname
  `);
  return { policies: policies.rows, acl: acl.rows };
}

describe("staged server events and admin diagnostic access", { timeout: 90_000 }, () => {
  let db: PGlite;
  let unchangedPolicies: unknown[];

  beforeAll(async () => {
    db = await createDatabase();
    unchangedPolicies = (await accessState(db)).policies.filter((row: Record<string, unknown>) =>
      row.cmd !== "INSERT" && !DIAGNOSTICS.includes(row.tablename as typeof DIAGNOSTICS[number]));
    await db.exec(migration);
  });
  afterAll(async () => { await db?.close(); });

  it("preserves every owner read/update policy and all stored rows", async () => {
    const after = await accessState(db);
    expect(after.policies.filter((row: Record<string, unknown>) =>
      row.cmd !== "INSERT" && !DIAGNOSTICS.includes(row.tablename as typeof DIAGNOSTICS[number])))
      .toEqual(unchangedPolicies);
    for (const table of [...SERVER_EVENTS.map(entry => entry.table), ...DIAGNOSTICS]) {
      expect((await db.query(`SELECT * FROM public.${table}`)).rows).toHaveLength(1);
    }
  });

  it("denies direct server-event insertion to guests, contractors, and admin browser sessions", async () => {
    for (const [role, uid] of [
      ["anon", null], ["authenticated", OWNER_A], ["authenticated", ADMIN],
    ] as const) {
      await as(db, role, uid);
      for (const entry of SERVER_EVENTS) {
        await expect(db.query(`INSERT INTO public.${entry.table}(${entry.values}`))
          .rejects.toThrow(/permission denied/);
      }
    }
  });

  it("keeps server writers functional across all six event tables", async () => {
    await as(db, "service_role");
    for (const entry of SERVER_EVENTS) {
      await db.query(`INSERT INTO public.${entry.table}(${entry.values}`);
      expect((await db.query(`SELECT * FROM public.${entry.table}`)).rows).toHaveLength(2);
    }
  });

  it("preserves owner isolation and existing extraction corrections", async () => {
    const ownerTables = SERVER_EVENTS.filter(entry => entry.table !== "email_delivery_events");
    await as(db, "authenticated", OWNER_B);
    for (const entry of ownerTables) {
      expect((await db.query(`SELECT * FROM public.${entry.table}`)).rows).toEqual([]);
    }
    expect((await db.query(`UPDATE public.business_card_extractions SET field_value = 'forbidden' WHERE id = '${CARD_A}'`)).affectedRows).toBe(0);

    await as(db, "authenticated", OWNER_A);
    for (const entry of ownerTables) {
      expect((await db.query(`SELECT * FROM public.${entry.table}`)).rows).toHaveLength(2);
    }
    expect((await db.query(`UPDATE public.business_card_extractions SET field_value = 'corrected' WHERE id = '${CARD_A}'`)).affectedRows).toBe(1);
    expect((await db.query(`SELECT * FROM public.email_delivery_events`)).rows).toEqual([]);

    await as(db, "authenticated", ADMIN);
    expect((await db.query(`SELECT * FROM public.email_delivery_events`)).rows).toHaveLength(2);
  });

  it("limits diagnostic reads and writes to admins while preserving server access", async () => {
    await as(db, "anon");
    for (const table of DIAGNOSTICS) {
      await expect(db.query(`SELECT * FROM public.${table}`)).rejects.toThrow(/permission denied/);
    }

    await as(db, "authenticated", OWNER_A);
    for (const table of DIAGNOSTICS) {
      expect((await db.query(`SELECT * FROM public.${table}`)).rows).toEqual([]);
    }
    await expect(db.query("INSERT INTO public.runtime_function_health(function_name) VALUES ('forbidden')"))
      .rejects.toThrow(/row-level security/);
    await expect(db.query("INSERT INTO public.runtime_outbound_checks(provider) VALUES ('forbidden')"))
      .rejects.toThrow(/row-level security/);

    await as(db, "authenticated", ADMIN);
    await db.query("INSERT INTO public.runtime_function_health(function_name) VALUES ('admin')");
    await db.query("INSERT INTO public.runtime_outbound_checks(provider) VALUES ('admin')");
    for (const table of DIAGNOSTICS) {
      expect((await db.query(`SELECT * FROM public.${table}`)).rows).toHaveLength(2);
    }

    await as(db, "service_role");
    await db.query("INSERT INTO public.runtime_function_health(function_name) VALUES ('server')");
    await db.query("INSERT INTO public.runtime_outbound_checks(provider) VALUES ('server')");
    for (const table of DIAGNOSTICS) {
      expect((await db.query(`SELECT * FROM public.${table}`)).rows).toHaveLength(3);
    }
  });

  it("can be reapplied without changing the access state", async () => {
    const before = await accessState(db);
    await db.exec(migration);
    expect(await accessState(db)).toEqual(before);
  });

  it("rolls back the entire statement when a later policy has drifted", async () => {
    const drifted = await createDatabase();
    try {
      await drifted.exec("ALTER POLICY auth_insert_runtime_outbound_checks ON public.runtime_outbound_checks WITH CHECK (provider = 'reviewed')");
      const before = await accessState(drifted);
      await expect(drifted.exec(migration)).rejects.toThrow(/Unexpected diagnostic INSERT policy state/);
      expect(await accessState(drifted)).toEqual(before);
      await as(drifted, "anon");
      await drifted.query("INSERT INTO public.email_delivery_events(event_type) VALUES ('original-state')");
    } finally {
      await drifted.close();
    }
  });
});
