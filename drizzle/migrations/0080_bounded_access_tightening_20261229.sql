-- 2026-12-29 bounded tightening of open policies with no non-admin browser caller.
-- No row is changed. Service-role Edge writers and admin screens keep working.
-- Catalog reads, guest/user flows and payment, booking or matching logic are untouched.

-- 1. Unused runtime diagnostics: nobody but admins needs them.
DROP POLICY IF EXISTS "alex_runtime_conflicts_public_insert" ON public.alex_runtime_conflicts;
DROP POLICY IF EXISTS "alex_runtime_conflicts_public_read" ON public.alex_runtime_conflicts;
CREATE POLICY "Admins read runtime conflicts" ON public.alex_runtime_conflicts
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.alex_runtime_conflicts FROM PUBLIC, anon;

-- 2. Score reveal steps are written by the service-role Edge function only.
DROP POLICY IF EXISTS "Public insert steps" ON public.alex_score_reveal_steps;
DROP POLICY IF EXISTS "Public read steps" ON public.alex_score_reveal_steps;
CREATE POLICY "Admins read reveal steps" ON public.alex_score_reveal_steps
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.alex_score_reveal_steps FROM PUBLIC, anon;

-- 3. Score reveal events: the browser keeps its telemetry insert, reads become admin-only.
DROP POLICY IF EXISTS "Public read events" ON public.alex_score_reveal_events;
CREATE POLICY "Admins read reveal events" ON public.alex_score_reveal_events
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE SELECT, UPDATE, DELETE, TRUNCATE ON public.alex_score_reveal_events FROM PUBLIC, anon;

-- 4. Internal response policies and prospecting rules: admin-only reads.
DROP POLICY IF EXISTS "Anyone reads policies" ON public.alex_response_policy_versions;
CREATE POLICY "Admins read response policies" ON public.alex_response_policy_versions
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE ALL ON public.alex_response_policy_versions FROM PUBLIC, anon;

DROP POLICY IF EXISTS "Authenticated users can view rules" ON public.prospection_agent_rules;
REVOKE ALL ON public.prospection_agent_rules FROM PUBLIC, anon;

-- 5. Review media: the "verified" public read never checked verification and has no caller.
DROP POLICY IF EXISTS "Public read verified review media" ON public.review_media;
REVOKE ALL ON public.review_media FROM PUBLIC, anon;

-- 6. Page-view telemetry stays open to visitors but can no longer be attributed to another account.
ALTER POLICY "lppv insert anyone" ON public.lead_pipe_page_views
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());
ALTER POLICY "lpac insert anyone" ON public.lead_pipe_affiliate_clicks
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- 7. Internal eligibility view exposed plan, payment method and expiry to visitors; no caller.
REVOKE ALL ON public.v_contractor_alex_eligible FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_contractor_alex_eligible TO service_role;
ALTER VIEW public.v_contractor_alex_eligible SET (security_invoker = true);

-- 8. Trigger guards are fired by the database, never called through the API.
REVOKE EXECUTE ON FUNCTION public.protect_contractor_rbq_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_agent_outreach_message() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.manual_import_rows_send_guard() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_lead_attribution_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.portfolio_doors_guard() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.portfolio_property_owner_guard() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_annual_presence_overlap() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_contractor_calendar_delegation() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_contractor_evening_cap() FROM PUBLIC, anon, authenticated;
