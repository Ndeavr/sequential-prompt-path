-- Second bounded pass: preserve active public reads and owner workflows.
-- No rows are changed and no booking RPC is replaced.

DROP POLICY IF EXISTS "System can insert messages" ON public.homeowner_messages;
CREATE POLICY "Owners insert own messages" ON public.homeowner_messages
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.homeowner_messages FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.homeowner_messages TO authenticated;
GRANT ALL ON public.homeowner_messages TO service_role;

DROP POLICY IF EXISTS "Anyone can insert plan recs" ON public.plan_recommendations;
DROP POLICY IF EXISTS "Anyone can read plan recs" ON public.plan_recommendations;
CREATE POLICY "Owners read plan recommendations" ON public.plan_recommendations
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR EXISTS (
    SELECT 1 FROM public.contractors c WHERE c.id = plan_recommendations.contractor_id AND c.user_id = auth.uid()
  ));
CREATE POLICY "Owners insert plan recommendations" ON public.plan_recommendations
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.contractors c WHERE c.id = plan_recommendations.contractor_id AND c.user_id = auth.uid()
  ) OR public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.plan_recommendations FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.plan_recommendations TO authenticated;
GRANT ALL ON public.plan_recommendations TO service_role;

DROP POLICY IF EXISTS "System can insert rewards" ON public.rewards;
CREATE POLICY "Owners insert own rewards" ON public.rewards
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.rewards FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.rewards TO authenticated;
GRANT ALL ON public.rewards TO service_role;

DROP POLICY IF EXISTS "Anyone can read screen catalog" ON public.screen_catalog;
CREATE POLICY "Active screen catalog readable" ON public.screen_catalog
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.screen_catalog FROM PUBLIC, anon;
GRANT SELECT ON public.screen_catalog TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.screen_catalog TO authenticated;
GRANT ALL ON public.screen_catalog TO service_role;

DROP POLICY IF EXISTS "auth read rules" ON public.content_visibility_rules;
CREATE POLICY "Enabled content rules readable" ON public.content_visibility_rules
  FOR SELECT TO authenticated
  USING (enabled = true OR public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.content_visibility_rules FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_visibility_rules TO authenticated;
GRANT ALL ON public.content_visibility_rules TO service_role;

DROP POLICY IF EXISTS "Anyone can view founder spots" ON public.founder_spots;
CREATE POLICY "Admins manage founder spots" ON public.founder_spots
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.founder_spots FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.founder_spots TO authenticated;
GRANT ALL ON public.founder_spots TO service_role;

-- Published availability only; no public read of booked/held slots or held_by identities.
DROP POLICY IF EXISTS "slots_public_read" ON public.appointment_slots;
DROP POLICY IF EXISTS "slots_hold_by_auth" ON public.appointment_slots;
CREATE POLICY "Published future slots readable" ON public.appointment_slots
  FOR SELECT TO anon, authenticated
  USING (status = 'available' AND starts_at > now());
CREATE POLICY "Contractors read own slots" ON public.appointment_slots
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.contractors c WHERE c.id = appointment_slots.contractor_id AND c.user_id = auth.uid()
  ));
CREATE POLICY "Admins manage appointment slots" ON public.appointment_slots
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.appointment_slots FROM PUBLIC, anon;
GRANT SELECT ON public.appointment_slots TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointment_slots TO authenticated;
GRANT ALL ON public.appointment_slots TO service_role;

-- Browser telemetry remains accepted only in its existing bounded shape; content is admin-read.
DROP POLICY IF EXISTS "Anyone can insert phonetic events" ON public.alex_phonetic_events;
DROP POLICY IF EXISTS "Anyone can read phonetic events" ON public.alex_phonetic_events;
CREATE POLICY "Bounded phonetic events" ON public.alex_phonetic_events
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    brand_key = 'unpro'
    AND language_code IN ('fr', 'en')
    AND char_length(original_text) BETWEEN 1 AND 500
    AND char_length(processed_text) BETWEEN 1 AND 500
    AND (engine IS NULL OR char_length(engine) <= 100)
  );
CREATE POLICY "Admins read phonetic events" ON public.alex_phonetic_events
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.alex_phonetic_events FROM PUBLIC, anon;
GRANT INSERT ON public.alex_phonetic_events TO anon;
GRANT SELECT, INSERT ON public.alex_phonetic_events TO authenticated;
GRANT ALL ON public.alex_phonetic_events TO service_role;
