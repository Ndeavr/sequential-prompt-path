-- Rollback for migration-round2.sql.
DROP POLICY IF EXISTS "Owners insert own messages" ON public.homeowner_messages;
CREATE POLICY "System can insert messages" ON public.homeowner_messages FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Owners read plan recommendations" ON public.plan_recommendations;
DROP POLICY IF EXISTS "Owners insert plan recommendations" ON public.plan_recommendations;
CREATE POLICY "Anyone can insert plan recs" ON public.plan_recommendations FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can read plan recs" ON public.plan_recommendations FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Owners insert own rewards" ON public.rewards;
CREATE POLICY "System can insert rewards" ON public.rewards FOR INSERT TO public WITH CHECK (true);
DROP POLICY IF EXISTS "Active screen catalog readable" ON public.screen_catalog;
CREATE POLICY "Anyone can read screen catalog" ON public.screen_catalog FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Enabled content rules readable" ON public.content_visibility_rules;
CREATE POLICY "auth read rules" ON public.content_visibility_rules FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage founder spots" ON public.founder_spots;
CREATE POLICY "Anyone can view founder spots" ON public.founder_spots FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Published future slots readable" ON public.appointment_slots;
DROP POLICY IF EXISTS "Contractors read own slots" ON public.appointment_slots;
DROP POLICY IF EXISTS "Admins manage appointment slots" ON public.appointment_slots;
CREATE POLICY "slots_public_read" ON public.appointment_slots FOR SELECT TO public USING (true);
CREATE POLICY "slots_hold_by_auth" ON public.appointment_slots FOR UPDATE TO authenticated USING (status = ANY (ARRAY['available'::text, 'held'::text])) WITH CHECK (status = ANY (ARRAY['available'::text, 'held'::text, 'booked'::text]));
DROP POLICY IF EXISTS "Bounded phonetic events" ON public.alex_phonetic_events;
DROP POLICY IF EXISTS "Admins read phonetic events" ON public.alex_phonetic_events;
CREATE POLICY "Anyone can insert phonetic events" ON public.alex_phonetic_events FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can read phonetic events" ON public.alex_phonetic_events FOR SELECT TO public USING (true);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['homeowner_messages','plan_recommendations','rewards','screen_catalog','content_visibility_rules','founder_spots','appointment_slots','alex_phonetic_events'] LOOP
    EXECUTE format('GRANT ALL ON public.%I TO PUBLIC, anon', t);
  END LOOP;
END $$;
