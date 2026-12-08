-- Rollback for migration.sql only. Does not restore the Storage guest exposure.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'alex_runtime_events','live_activity_events','smart_deep_links','strategy_recommendations',
    'inspiration_votes','revenue_fit_inputs','revenue_fit_results','recruitment_events',
    'booking_travel_cache','alex_output_filters','voice_reconnect_metrics','nexus_levels',
    'founder_invite_access_logs','alex_detected_contexts','brand_logs',
    'alex_device_audio_capabilities','alex_transcript_rules','alex_phrase_boosts',
    'contractor_intel_snapshots','contractor_reputation_snapshots','design_shares'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS security_admin_all ON public.%I', t);
    EXECUTE format('GRANT ALL ON public.%I TO PUBLIC, anon', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "intel snapshots admin read" ON public.contractor_intel_snapshots;
CREATE POLICY "intel snapshots public read" ON public.contractor_intel_snapshots FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "reputation_snapshots_public_read" ON public.contractor_reputation_snapshots FOR SELECT TO public USING (true);
CREATE POLICY "Anyone can read shares by token" ON public.design_shares FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read shares by token" ON public.design_shares FOR SELECT TO anon USING (true);

CREATE POLICY "Insert detected contexts" ON public.alex_detected_contexts FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Read detected contexts" ON public.alex_detected_contexts FOR SELECT TO public USING (true);
CREATE POLICY "Anyone can insert device audio capabilities" ON public.alex_device_audio_capabilities FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can read device audio capabilities" ON public.alex_device_audio_capabilities FOR SELECT TO public USING (true);
CREATE POLICY "Public read output filters" ON public.alex_output_filters FOR SELECT TO public USING (true);
CREATE POLICY "Phrase boosts insertable by all" ON public.alex_phrase_boosts FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Phrase boosts readable by all" ON public.alex_phrase_boosts FOR SELECT TO public USING (true);
CREATE POLICY "alex_runtime_events_public_insert" ON public.alex_runtime_events FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "alex_runtime_events_public_read" ON public.alex_runtime_events FOR SELECT TO public USING (true);
CREATE POLICY "Transcript rules insertable by all" ON public.alex_transcript_rules FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Transcript rules readable by all" ON public.alex_transcript_rules FOR SELECT TO public USING (true);
CREATE POLICY "Anyone can read travel cache" ON public.booking_travel_cache FOR SELECT TO public USING (true);
CREATE POLICY "Service can write travel cache" ON public.booking_travel_cache FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "brand_logs_public_read" ON public.brand_logs FOR SELECT TO public USING (true);
CREATE POLICY "Service can insert logs" ON public.founder_invite_access_logs FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Vote counts are public" ON public.inspiration_votes FOR SELECT TO public USING (true);
CREATE POLICY "Public read activity events" ON public.live_activity_events FOR SELECT TO public USING (true);
CREATE POLICY "public_nexus_levels" ON public.nexus_levels FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can track recruitment events" ON public.recruitment_events FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can read recruitment events" ON public.recruitment_events FOR SELECT TO authenticated USING (true);
CREATE POLICY "Anyone can insert revenue inputs" ON public.revenue_fit_inputs FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can read revenue inputs" ON public.revenue_fit_inputs FOR SELECT TO public USING (true);
CREATE POLICY "Anyone can insert revenue results" ON public.revenue_fit_results FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can read revenue results" ON public.revenue_fit_results FOR SELECT TO public USING (true);
CREATE POLICY "smart_deep_links_public_read" ON public.smart_deep_links FOR SELECT TO public USING (true);
CREATE POLICY "Anyone can insert strategy" ON public.strategy_recommendations FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can read strategy" ON public.strategy_recommendations FOR SELECT TO public USING (true);
CREATE POLICY "Anyone can insert reconnect metrics" ON public.voice_reconnect_metrics FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Anyone can view reconnect metrics" ON public.voice_reconnect_metrics FOR SELECT TO public USING (true);

DROP FUNCTION IF EXISTS public.get_public_contractor_reputation(text);
