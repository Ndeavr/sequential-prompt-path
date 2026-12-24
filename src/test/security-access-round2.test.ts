// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const CONTRACTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const migration = readFileSync("supabase/staged/security-access-2026-12-08/migration-round2.sql", "utf8");

async function setup() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin', 'contractor');
    CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(_u uuid, _r public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_u AND role=_r) $$;
    INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin');
    CREATE TABLE public.contractors(id uuid PRIMARY KEY, user_id uuid);
    INSERT INTO public.contractors VALUES ('${CONTRACTOR}', '${A}');
    GRANT SELECT ON public.contractors TO authenticated;
    CREATE TABLE public.homeowner_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, category text, title_fr text, body_fr text);
    CREATE TABLE public.plan_recommendations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, recommended_plan_code text, reason_summary text, reason_json jsonb);
    CREATE TABLE public.rewards(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, reward_type text, reward_value text, status text DEFAULT 'pending');
    CREATE TABLE public.screen_catalog(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), screen_key text, is_active boolean);
    CREATE TABLE public.content_visibility_rules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pattern text, enabled boolean);
    CREATE TABLE public.founder_spots(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), plan_id uuid, reserved_by_user_id uuid, status text);
    CREATE TABLE public.appointment_slots(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contractor_id uuid, starts_at timestamptz, ends_at timestamptz, status text, held_by uuid);
    CREATE TABLE public.alex_phonetic_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_key text DEFAULT 'unpro', language_code text DEFAULT 'fr', original_text text, processed_text text, engine text, rule_id uuid, success boolean DEFAULT true);
  `);
  for (const table of ['homeowner_messages','plan_recommendations','rewards','screen_catalog','content_visibility_rules','founder_spots','appointment_slots','alex_phonetic_events']) {
    await db.exec(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY; GRANT ALL ON public.${table} TO PUBLIC, anon, authenticated, service_role;`);
  }
  await db.exec(`
    CREATE POLICY "System can insert messages" ON public.homeowner_messages FOR INSERT TO authenticated WITH CHECK (true);
    CREATE POLICY "Users can view own messages" ON public.homeowner_messages FOR SELECT TO authenticated USING (user_id=auth.uid());
    CREATE POLICY "Anyone can insert plan recs" ON public.plan_recommendations FOR INSERT TO public WITH CHECK (true);
    CREATE POLICY "Anyone can read plan recs" ON public.plan_recommendations FOR SELECT TO public USING (true);
    CREATE POLICY "System can insert rewards" ON public.rewards FOR INSERT TO public WITH CHECK (true);
    CREATE POLICY "Users see own rewards" ON public.rewards FOR SELECT TO authenticated USING (user_id=auth.uid());
    CREATE POLICY "Anyone can read screen catalog" ON public.screen_catalog FOR SELECT TO public USING (true);
    CREATE POLICY "Admins manage screen catalog" ON public.screen_catalog FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
    CREATE POLICY "auth read rules" ON public.content_visibility_rules FOR SELECT TO authenticated USING (true);
    CREATE POLICY "admins manage rules" ON public.content_visibility_rules FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
    CREATE POLICY "Anyone can view founder spots" ON public.founder_spots FOR SELECT TO public USING (true);
    CREATE POLICY "slots_public_read" ON public.appointment_slots FOR SELECT TO public USING (true);
    CREATE POLICY "slots_hold_by_auth" ON public.appointment_slots FOR UPDATE TO authenticated USING (status IN ('available','held')) WITH CHECK (status IN ('available','held','booked'));
    CREATE POLICY "Anyone can insert phonetic events" ON public.alex_phonetic_events FOR INSERT TO public WITH CHECK (true);
    CREATE POLICY "Anyone can read phonetic events" ON public.alex_phonetic_events FOR SELECT TO public USING (true);
    INSERT INTO public.screen_catalog(screen_key,is_active) VALUES ('active',true),('inactive',false);
    INSERT INTO public.content_visibility_rules(pattern,enabled) VALUES ('enabled',true),('disabled',false);
    INSERT INTO public.founder_spots(plan_id,status) VALUES (gen_random_uuid(),'available');
    INSERT INTO public.appointment_slots(contractor_id,starts_at,ends_at,status) VALUES
      ('${CONTRACTOR}',now()+interval '1 day',now()+interval '1 day 1 hour','available'),
      ('${CONTRACTOR}',now()-interval '1 day',now()-interval '23 hours','available'),
      ('${CONTRACTOR}',now()+interval '2 days',now()+interval '2 days 1 hour','booked');
    INSERT INTO public.alex_phonetic_events(original_text,processed_text) VALUES ('UNPRO','un pro');
  `);
  return db;
}

async function as(db: PGlite, role: 'anon'|'authenticated'|'service_role', uid: string|null = null) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ''}', false); SET ROLE ${role}`);
}

describe('bounded owner/public access round 2', { timeout: 60_000 }, () => {
  it('enforces owner writes, active projections and future availability', async () => {
    const db = await setup();
    await db.exec(migration);

    await as(db, 'authenticated', A);
    await db.query(`INSERT INTO public.homeowner_messages(user_id,category,title_fr,body_fr) VALUES ('${A}','test','Titre','Texte')`);
    await as(db, 'authenticated', B);
    await expect(db.query(`INSERT INTO public.homeowner_messages(user_id,category,title_fr,body_fr) VALUES ('${A}','test','Titre','Texte')`)).rejects.toThrow(/row-level security/);
    expect((await db.query(`SELECT * FROM public.homeowner_messages`)).rows).toEqual([]);
    await expect(db.query(`INSERT INTO public.rewards(user_id,reward_type) VALUES ('${A}','badge')`)).rejects.toThrow(/row-level security/);
    await expect(db.query(`INSERT INTO public.plan_recommendations(contractor_id,recommended_plan_code) VALUES ('${CONTRACTOR}','local')`)).rejects.toThrow(/row-level security/);
    expect((await db.query(`UPDATE public.appointment_slots SET status='booked'`)).affectedRows).toBe(0);

    await as(db, 'authenticated', A);
    await db.query(`INSERT INTO public.rewards(user_id,reward_type) VALUES ('${A}','badge')`);
    await db.query(`INSERT INTO public.plan_recommendations(contractor_id,recommended_plan_code) VALUES ('${CONTRACTOR}','local')`);
    expect((await db.query(`SELECT * FROM public.appointment_slots`)).rows).toHaveLength(3);

    await as(db, 'anon');
    expect((await db.query<{ screen_key: string }>(`SELECT screen_key FROM public.screen_catalog`)).rows.map(r => r.screen_key)).toEqual(['active']);
    expect((await db.query(`SELECT status FROM public.appointment_slots`)).rows).toHaveLength(1);
    await expect(db.query(`SELECT * FROM public.founder_spots`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`SELECT * FROM public.alex_phonetic_events`)).rejects.toThrow(/permission denied/);
    await db.query(`INSERT INTO public.alex_phonetic_events(original_text,processed_text) VALUES ('UNPRO','un pro')`);
    await expect(db.query(`INSERT INTO public.alex_phonetic_events(original_text,processed_text) VALUES (repeat('x',501),'un pro')`)).rejects.toThrow(/row-level security/);

    await as(db, 'authenticated', B);
    expect((await db.query<{ pattern: string }>(`SELECT pattern FROM public.content_visibility_rules`)).rows.map(r => r.pattern)).toEqual(['enabled']);
    await as(db, 'authenticated', ADMIN);
    expect((await db.query(`SELECT * FROM public.founder_spots`)).rows).toHaveLength(1);
    expect((await db.query(`SELECT * FROM public.alex_phonetic_events`)).rows).toHaveLength(2);
    await as(db, 'service_role');
    expect((await db.query(`SELECT * FROM public.founder_spots`)).rows).toHaveLength(1);
  });

  it('round-2 rollback restores the previous policies', async () => {
    const db = await setup();
    await db.exec(migration);
    await db.exec(readFileSync('supabase/staged/security-access-2026-12-08/rollback-round2.sql', 'utf8'));
    await as(db, 'anon');
    expect((await db.query(`SELECT * FROM public.founder_spots`)).rows).toHaveLength(1);
    expect((await db.query(`SELECT * FROM public.appointment_slots`)).rows).toHaveLength(3);
  });
});
