// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const migration = readFileSync("docs/migrations-staged/20261213_private_short_links.sql", "utf8");
const databases: PGlite[] = [];

async function setup() {
  const db = new PGlite();
  databases.push(db);
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('test.uid', true), '')::uuid
    $$;
    CREATE TYPE public.app_role AS ENUM ('admin', 'contractor');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(_u uuid, _r public.app_role) RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
      SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_u AND role=_r)
    $$;
    INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin');
    CREATE TABLE public.short_links (
      slug text PRIMARY KEY, target_path text NOT NULL, prospect_page_id uuid,
      click_count integer NOT NULL DEFAULT 0, last_clicked_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE public.short_links ENABLE ROW LEVEL SECURITY;
    GRANT ALL ON public.short_links TO PUBLIC, anon, authenticated, service_role;
    CREATE POLICY "Public read short links" ON public.short_links
      FOR SELECT USING (true);
    CREATE POLICY "Admins manage short links" ON public.short_links FOR ALL
      USING (public.has_role(auth.uid(), 'admin'::public.app_role))
      WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
    INSERT INTO public.short_links(slug, target_path) VALUES
      ('synthetic-a', '/pro/synthetic-a'), ('synthetic-b', '/pro/synthetic-b');
  `);
  return db;
}

async function as(db: PGlite, role: "anon" | "authenticated" | "service_role", uid = "") {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid}', false); SET ROLE ${role}`);
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map(db => db.close()));
});

describe("private short-link table with existing resolver", { timeout: 60_000 }, () => {
  it("blocks anonymous and unrelated-user enumeration while retaining admin and server operations", async () => {
    const db = await setup();
    await db.exec(migration);

    await as(db, "anon");
    await expect(db.query("SELECT * FROM public.short_links")).rejects.toThrow(/permission denied/);
    await expect(db.query("INSERT INTO public.short_links(slug,target_path) VALUES ('blocked','/')"))
      .rejects.toThrow(/permission denied/);

    for (const uid of [A, B]) {
      await as(db, "authenticated", uid);
      expect((await db.query("SELECT * FROM public.short_links")).rows).toEqual([]);
      await expect(db.query("INSERT INTO public.short_links(slug,target_path) VALUES ('blocked','/')"))
        .rejects.toThrow(/row-level security/);
      expect((await db.query("UPDATE public.short_links SET target_path='/changed'")).affectedRows).toBe(0);
      expect((await db.query("DELETE FROM public.short_links")).affectedRows).toBe(0);
      await expect(db.query("TRUNCATE public.short_links")).rejects.toThrow(/permission denied/);
    }

    await as(db, "authenticated", ADMIN);
    expect((await db.query("SELECT * FROM public.short_links")).rows).toHaveLength(2);
    await db.query("INSERT INTO public.short_links(slug,target_path) VALUES ('synthetic-a','/pro/updated') ON CONFLICT (slug) DO UPDATE SET target_path=EXCLUDED.target_path");
    await db.query("INSERT INTO public.short_links(slug,target_path) VALUES ('synthetic-admin','/pro/admin')");

    await as(db, "service_role");
    const link = await db.query<{ target_path: string }>(
      "SELECT target_path FROM public.short_links WHERE slug='synthetic-a'"
    );
    expect(link.rows).toEqual([{ target_path: "/pro/updated" }]);
    expect((await db.query("UPDATE public.short_links SET click_count=click_count+1,last_clicked_at=now() WHERE slug='synthetic-a'")).affectedRows).toBe(1);
    await db.query("INSERT INTO public.short_links(slug,target_path) VALUES ('synthetic-server','/pro/server')");
    expect((await db.query("SELECT * FROM public.short_links")).rows).toHaveLength(4);
  });

  it("is repeatable without changing stored rows", async () => {
    const db = await setup();
    const before = (await db.query("SELECT * FROM public.short_links ORDER BY slug")).rows;
    await db.exec(migration);
    await db.exec(migration);
    expect((await db.query("SELECT * FROM public.short_links ORDER BY slug")).rows).toEqual(before);
    expect((await db.query("SELECT policyname FROM pg_policies WHERE tablename='short_links'")).rows)
      .toEqual([{ policyname: "Admins manage short links" }]);
  });

  it("stops atomically on unexpected policy drift", async () => {
    const db = await setup();
    await db.exec("CREATE POLICY unexpected_reader ON public.short_links FOR SELECT TO authenticated USING (true)");
    await expect(db.exec(migration)).rejects.toThrow(/Unexpected short-link access policies/);
    expect((await db.query("SELECT policyname FROM pg_policies WHERE tablename='short_links'")).rows)
      .toHaveLength(3);
    await as(db, "anon");
    expect((await db.query("SELECT * FROM public.short_links")).rows).toHaveLength(2);
  });
});
