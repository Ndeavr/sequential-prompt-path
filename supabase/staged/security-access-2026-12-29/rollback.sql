-- Emergency rollback of security-access-2026-12-29/migration.sql. Re-opens the previous access; no row is changed.
DROP POLICY IF EXISTS "Admins read runtime conflicts" ON public.alex_runtime_conflicts;
CREATE POLICY "alex_runtime_conflicts_public_insert" ON public.alex_runtime_conflicts FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "alex_runtime_conflicts_public_read" ON public.alex_runtime_conflicts FOR SELECT TO public USING (true);
GRANT SELECT, INSERT ON public.alex_runtime_conflicts TO anon;

DROP POLICY IF EXISTS "Admins read reveal steps" ON public.alex_score_reveal_steps;
CREATE POLICY "Public insert steps" ON public.alex_score_reveal_steps FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Public read steps" ON public.alex_score_reveal_steps FOR SELECT TO public USING (true);
GRANT SELECT, INSERT ON public.alex_score_reveal_steps TO anon;

DROP POLICY IF EXISTS "Admins read reveal events" ON public.alex_score_reveal_events;
CREATE POLICY "Public read events" ON public.alex_score_reveal_events FOR SELECT TO public USING (true);
GRANT SELECT ON public.alex_score_reveal_events TO anon;

DROP POLICY IF EXISTS "Admins read response policies" ON public.alex_response_policy_versions;
CREATE POLICY "Anyone reads policies" ON public.alex_response_policy_versions FOR SELECT TO public USING (true);
GRANT SELECT ON public.alex_response_policy_versions TO anon;

CREATE POLICY "Authenticated users can view rules" ON public.prospection_agent_rules FOR SELECT TO authenticated USING (true);

CREATE POLICY "Public read verified review media" ON public.review_media FOR SELECT TO anon USING (true);
GRANT SELECT ON public.review_media TO anon;

ALTER POLICY "lppv insert anyone" ON public.lead_pipe_page_views WITH CHECK (true);
ALTER POLICY "lpac insert anyone" ON public.lead_pipe_affiliate_clicks WITH CHECK (true);

ALTER VIEW public.v_contractor_alex_eligible SET (security_invoker = false);
GRANT SELECT ON public.v_contractor_alex_eligible TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.protect_contractor_rbq_fields(), public.guard_agent_outreach_message(),
  public.manual_import_rows_send_guard(), public.guard_lead_attribution_change(), public.portfolio_doors_guard(),
  public.portfolio_property_owner_guard(), public.guard_annual_presence_overlap(),
  public.guard_contractor_calendar_delegation(), public.enforce_contractor_evening_cap() TO anon, authenticated;
