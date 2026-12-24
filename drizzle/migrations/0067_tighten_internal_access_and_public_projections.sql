-- P0 access tightening: internal/admin tables and safe public projections only.
-- No row, client identity, consent, payment, booking, or outreach data is changed.
-- Storage guest policy is intentionally separate: it requires the coordinated browser release.

DO $$
DECLARE
  t text;
  p record;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'alex_runtime_events',
    'live_activity_events',
    'smart_deep_links',
    'strategy_recommendations',
    'inspiration_votes',
    'revenue_fit_inputs',
    'revenue_fit_results',
    'recruitment_events',
    'booking_travel_cache',
    'alex_output_filters',
    'voice_reconnect_metrics',
    'nexus_levels',
    'founder_invite_access_logs',
    'alex_detected_contexts',
    'brand_logs',
    'alex_device_audio_capabilities',
    'alex_transcript_rules',
    'alex_phrase_boosts'
  ] LOOP
    FOR p IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = t
        AND (COALESCE(qual, '') = 'true' OR COALESCE(with_check, '') = 'true')
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY security_admin_all ON public.%I FOR ALL TO authenticated USING (public.has_role(auth.uid(), ''admin''::public.app_role)) WITH CHECK (public.has_role(auth.uid(), ''admin''::public.app_role))',
      t
    );
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- Raw crawler payload and admin notes are never public table data.
DROP POLICY IF EXISTS "intel snapshots public read" ON public.contractor_intel_snapshots;
CREATE POLICY "intel snapshots admin read" ON public.contractor_intel_snapshots
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.contractor_intel_snapshots FROM PUBLIC, anon;
GRANT SELECT, UPDATE ON public.contractor_intel_snapshots TO authenticated;
GRANT ALL ON public.contractor_intel_snapshots TO service_role;

-- Share tokens remain server-resolved; no anonymous mass read of bearer tokens.
DROP POLICY IF EXISTS "Anyone can read shares by token" ON public.design_shares;
DROP POLICY IF EXISTS "Public read shares by token" ON public.design_shares;
REVOKE ALL ON public.design_shares FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.design_shares TO authenticated;
GRANT ALL ON public.design_shares TO service_role;

-- Public reputation projection excludes raw payloads, internal errors and unapproved sources.
CREATE OR REPLACE FUNCTION public.get_public_contractor_reputation(_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'slug', r.slug,
    'scan_date', r.scan_date,
    'next_scan_date', r.next_scan_date,
    'source_count', r.source_count,
    'review_count', r.review_count,
    'average_rating', r.average_rating,
    'status', r.status,
    'sources', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'url', source.value->>'url',
        'domain', source.value->>'domain',
        'title', source.value->>'title',
        'snippet', source.value->>'snippet',
        'tier', source.value->>'tier',
        'confidence_score', source.value->>'confidence_score',
        'approved', true,
        'match', COALESCE(source.value->'match', '{}'::jsonb)
      ))
      FROM jsonb_array_elements(COALESCE(r.sources, '[]'::jsonb)) AS source(value)
      WHERE COALESCE((source.value->>'approved')::boolean, false)
    ), '[]'::jsonb)
  )
  FROM public.contractor_reputation_snapshots r
  WHERE r.slug = _slug
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.get_public_contractor_reputation(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_contractor_reputation(text) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "reputation_snapshots_public_read" ON public.contractor_reputation_snapshots;
REVOKE ALL ON public.contractor_reputation_snapshots FROM PUBLIC, anon;
GRANT SELECT ON public.contractor_reputation_snapshots TO authenticated;
GRANT ALL ON public.contractor_reputation_snapshots TO service_role;
