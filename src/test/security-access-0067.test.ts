// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const OWNER_A = "11111111-1111-4111-8111-111111111111";
const OWNER_B = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const GUEST = "44444444-4444-4444-8444-444444444444";
const INTERNAL = [
  "alex_runtime_events", "live_activity_events", "smart_deep_links", "strategy_recommendations",
  "inspiration_votes", "revenue_fit_inputs", "revenue_fit_results", "recruitment_events",
  "booking_travel_cache", "alex_output_filters", "voice_reconnect_metrics", "nexus_levels",
  "founder_invite_access_logs", "alex_detected_contexts", "brand_logs",
  "alex_device_audio_capabilities", "alex_transcript_rules", "alex_phrase_boosts",
];

async function setup(includeStorage = false) {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin', 'contractor');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(_u uuid, _r public.app_role) RETURNS boolean LANGUAGE sql STABLE AS
      $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_u AND role=_r) $$;
    INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin');
    CREATE TABLE public.design_projects(id uuid PRIMARY KEY, user_id uuid);
    CREATE TABLE public.design_shares(id uuid PRIMARY KEY, project_id uuid, share_token text, privacy_type text, expires_at timestamptz);
    CREATE TABLE public.contractor_intel_snapshots(id uuid PRIMARY KEY, slug text, source text, payload jsonb, admin_notes text, fetched_at timestamptz);
    CREATE TABLE public.contractor_reputation_snapshots(
      id uuid PRIMARY KEY, slug text, scan_date timestamptz, next_scan_date timestamptz,
      source_count integer, review_count integer, average_rating numeric, sources jsonb,
      raw_payload jsonb, status text, last_refresh_error text
    );
    ALTER TABLE public.design_shares ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.contractor_intel_snapshots ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.contractor_reputation_snapshots ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Anyone can read shares by token" ON public.design_shares FOR SELECT TO anon, authenticated USING (true);
    CREATE POLICY "Public read shares by token" ON public.design_shares FOR SELECT TO anon USING (true);
    CREATE POLICY "Users manage own shares" ON public.design_shares FOR ALL TO authenticated
      USING (EXISTS(SELECT 1 FROM public.design_projects dp WHERE dp.id=project_id AND dp.user_id=auth.uid()))
      WITH CHECK (EXISTS(SELECT 1 FROM public.design_projects dp WHERE dp.id=project_id AND dp.user_id=auth.uid()));
    CREATE POLICY "intel snapshots public read" ON public.contractor_intel_snapshots FOR SELECT TO anon, authenticated USING (true);
    CREATE POLICY "intel snapshots admin update" ON public.contractor_intel_snapshots FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
    CREATE POLICY "reputation_snapshots_public_read" ON public.contractor_reputation_snapshots FOR SELECT TO public USING (true);
    CREATE POLICY "reputation_snapshots_admin_write" ON public.contractor_reputation_snapshots FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  `);
  for (const table of INTERNAL) {
    await db.exec(`
      CREATE TABLE public.${table}(id uuid PRIMARY KEY);
      ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;
      CREATE POLICY open_select ON public.${table} FOR SELECT TO public USING (true);
      CREATE POLICY open_insert ON public.${table} FOR INSERT TO public WITH CHECK (true);
    `);
  }
  await db.exec(`
    GRANT ALL ON ALL TABLES IN SCHEMA public TO PUBLIC, anon, authenticated, service_role;
    INSERT INTO public.design_projects VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '${OWNER_A}');
    INSERT INTO public.design_shares VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'synthetic-token', 'private', null);
    INSERT INTO public.contractor_intel_snapshots VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'synthetic', 'test', '{"identity":{"company":"Synthétique"}}', 'note interne', now());
    INSERT INTO public.contractor_reputation_snapshots VALUES (
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'synthetic', now(), now(), 2, 0, null,
      '[{"url":"https://example.test/approved","approved":true,"match":{"name":true}},{"url":"https://example.test/rejected","approved":false}]',
      '{"private":"raw"}', 'fresh', 'erreur interne'
    );
  `);
  for (const table of INTERNAL) await db.exec(`INSERT INTO public.${table} VALUES (gen_random_uuid())`);
  if (includeStorage) {
    await db.exec(`
      CREATE SCHEMA storage;
      CREATE TABLE storage.objects(bucket_id text, name text, owner_id text, metadata jsonb);
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
        SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1)-1]
      $$;
      CREATE POLICY "Public can read guest painting photos" ON storage.objects FOR SELECT TO anon
        USING (bucket_id='painting-photos' AND (storage.foldername(name))[1]='guest');
      CREATE POLICY "Public can upload painting photos to guest folder" ON storage.objects FOR INSERT TO anon, authenticated
        WITH CHECK (bucket_id='painting-photos' AND ((auth.uid() IS NULL AND (storage.foldername(name))[1]='guest') OR (auth.uid() IS NOT NULL AND (storage.foldername(name))[1]=auth.uid()::text)));
      CREATE POLICY "Owners can read their painting photos" ON storage.objects FOR SELECT TO authenticated
        USING (bucket_id='painting-photos' AND ((storage.foldername(name))[1]=auth.uid()::text OR public.has_role(auth.uid(), 'admin')));
      CREATE POLICY "Brand assets public read" ON storage.objects FOR SELECT TO public USING (bucket_id='brand-assets');
      GRANT USAGE ON SCHEMA storage TO PUBLIC, anon, authenticated, service_role;
      GRANT SELECT, INSERT ON storage.objects TO PUBLIC, anon, authenticated;
      GRANT ALL ON storage.objects TO service_role;
      INSERT INTO storage.objects VALUES ('brand-assets', 'logo.svg', null, null);
    `);
  }
  return db;
}

async function as(db: PGlite, role: "anon" | "authenticated" | "service_role", uid: string | null = null) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE ${role}`);
}

const migration = readFileSync("supabase/staged/security-access-2026-12-08/migration.sql", "utf8");
const storageMigration = readFileSync("supabase/staged/security-access-2026-12-08/storage-after-frontend.sql", "utf8");

describe("P0 access migration on isolated PostgreSQL", { timeout: 90_000 }, () => {
  it("anon and non-admin cannot read internal tables; admin and service can", async () => {
    const db = await setup();
    await db.exec(migration);
    for (const table of INTERNAL) {
      await as(db, "anon");
      await expect(db.query(`SELECT * FROM public.${table}`)).rejects.toThrow(/permission denied/);
      await as(db, "authenticated", OWNER_A);
      expect((await db.query(`SELECT * FROM public.${table}`)).rows).toEqual([]);
      await as(db, "authenticated", ADMIN);
      expect((await db.query(`SELECT * FROM public.${table}`)).rows).toHaveLength(1);
      await as(db, "service_role");
      expect((await db.query(`SELECT * FROM public.${table}`)).rows).toHaveLength(1);
    }
  });

  it("share tokens stay server-resolved and owners remain isolated", async () => {
    const db = await setup();
    await db.exec(migration);
    await as(db, "anon");
    await expect(db.query(`SELECT * FROM public.design_shares`)).rejects.toThrow(/permission denied/);
    await as(db, "authenticated", OWNER_A);
    expect((await db.query(`SELECT * FROM public.design_shares`)).rows).toHaveLength(1);
    await as(db, "authenticated", OWNER_B);
    expect((await db.query(`SELECT * FROM public.design_shares`)).rows).toEqual([]);
    await as(db, "service_role");
    expect((await db.query(`SELECT project_id FROM public.design_shares WHERE share_token='synthetic-token'`)).rows).toHaveLength(1);
  });

  it("reputation exposes only approved public fields, never raw payload or internal errors", async () => {
    const db = await setup();
    await db.exec(migration);
    await as(db, "anon");
    const result = await db.query<{ value: any }>(`SELECT public.get_public_contractor_reputation('synthetic') AS value`);
    expect(result.rows[0].value.sources).toHaveLength(1);
    expect(result.rows[0].value.sources[0].url).toBe("https://example.test/approved");
    expect(result.rows[0].value).not.toHaveProperty("raw_payload");
    expect(result.rows[0].value).not.toHaveProperty("last_refresh_error");
    await expect(db.query(`SELECT * FROM public.contractor_reputation_snapshots`)).rejects.toThrow(/permission denied/);
    await as(db, "authenticated", OWNER_A);
    expect((await db.query(`SELECT * FROM public.contractor_reputation_snapshots`)).rows).toEqual([]);
    await as(db, "authenticated", ADMIN);
    expect((await db.query(`SELECT * FROM public.contractor_intel_snapshots`)).rows).toHaveLength(1);
  });

  it("guest upload is isolated, cross-owner writes fail, and public brand assets stay readable", async () => {
    const db = await setup(true);
    await db.exec(storageMigration);
    await as(db, "anon");
    await db.query(`INSERT INTO storage.objects VALUES ('painting-photos', 'guest/${GUEST}/wall.jpg', null, null)`);
    await expect(db.query(`INSERT INTO storage.objects VALUES ('painting-photos', 'guest/shared.jpg', null, null)`)).rejects.toThrow(/row-level security/);
    expect((await db.query(`SELECT * FROM storage.objects WHERE bucket_id='painting-photos'`)).rows).toEqual([]);
    expect((await db.query(`SELECT * FROM storage.objects WHERE bucket_id='brand-assets'`)).rows).toHaveLength(1);

    await as(db, "authenticated", OWNER_A);
    await db.query(`INSERT INTO storage.objects VALUES ('painting-photos', '${OWNER_A}/wall.jpg', '${OWNER_A}', null)`);
    await as(db, "authenticated", OWNER_B);
    await expect(db.query(`INSERT INTO storage.objects VALUES ('painting-photos', '${OWNER_A}/stolen.jpg', '${OWNER_B}', null)`)).rejects.toThrow(/row-level security/);
    expect((await db.query(`SELECT * FROM storage.objects WHERE bucket_id='painting-photos'`)).rows).toEqual([]);
    await as(db, "authenticated", OWNER_A);
    expect((await db.query(`SELECT * FROM storage.objects WHERE bucket_id='painting-photos'`)).rows).toHaveLength(1);
  });

  it("documented rollback restores prior policies and privileges", async () => {
    const db = await setup();
    await db.exec(migration);
    await db.exec(readFileSync("supabase/staged/security-access-2026-12-08/rollback.sql", "utf8"));
    await as(db, "anon");
    expect((await db.query(`SELECT * FROM public.design_shares`)).rows).toHaveLength(1);
    expect((await db.query(`SELECT * FROM public.alex_runtime_events`)).rows).toHaveLength(1);
  });
});
