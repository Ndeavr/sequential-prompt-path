-- STAGED ONLY: apply through the managed migration workflow after live preflight.
-- Restrict server-authored events and admin diagnostics without changing owner
-- reads, public catalog reads, guest forms, payment truth, or any stored rows.
-- One DO statement makes the checks and DDL atomic. Unexpected policy drift fails closed.

DO $access_tightening$
DECLARE
  target record;
  existing_policy record;
  admin_predicate text := 'public.has_role(auth.uid(), ''admin''::public.app_role)';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role' AND rolbypassrls) THEN
    RAISE EXCEPTION 'Expected service role with RLS bypass is unavailable';
  END IF;

  FOR target IN
    SELECT * FROM (VALUES
      ('business_card_extractions', 'System can insert extractions', '{public}'),
      ('contractor_auto_accept_events', 'System inserts events', '{authenticated}'),
      ('contractor_domain_checks', 'service_insert_domain_checks', '{authenticated}'),
      ('contractor_domain_deltas', 'service_insert_domain_deltas', '{authenticated}'),
      ('contractor_domain_events', 'service_insert_domain_events', '{authenticated}'),
      ('email_delivery_events', 'System inserts delivery events', '{public}')
    ) AS targets(table_name, policy_name, original_roles)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = target.table_name AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'Expected RLS-enabled table % is unavailable', target.table_name;
    END IF;

    SELECT * INTO existing_policy FROM pg_policies
    WHERE schemaname = 'public' AND tablename = target.table_name AND policyname = target.policy_name;
    IF NOT FOUND OR existing_policy.cmd <> 'INSERT'
      OR existing_policy.permissive <> 'PERMISSIVE'
      OR existing_policy.with_check IS DISTINCT FROM 'true'
      OR existing_policy.roles::text NOT IN (target.original_roles, '{service_role}')
      OR EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = target.table_name
        AND cmd IN ('INSERT', 'ALL') AND policyname <> target.policy_name
      )
    THEN
      RAISE EXCEPTION 'Unexpected INSERT policy state on %', target.table_name;
    END IF;

    EXECUTE format('ALTER POLICY %I ON public.%I TO service_role', target.policy_name, target.table_name);
    EXECUTE format('REVOKE INSERT ON public.%I FROM PUBLIC, anon, authenticated', target.table_name);
    EXECUTE format('GRANT INSERT ON public.%I TO service_role', target.table_name);
  END LOOP;

  FOR target IN
    SELECT * FROM (VALUES
      ('runtime_function_health', 'auth_select_runtime_function_health', 'auth_insert_runtime_function_health'),
      ('runtime_outbound_checks', 'auth_select_runtime_outbound_checks', 'auth_insert_runtime_outbound_checks')
    ) AS targets(table_name, select_policy, insert_policy)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = target.table_name AND c.relrowsecurity
    ) OR (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public' AND tablename = target.table_name) <> 2
    THEN
      RAISE EXCEPTION 'Unexpected diagnostic table state on %', target.table_name;
    END IF;

    SELECT * INTO existing_policy FROM pg_policies
    WHERE schemaname = 'public' AND tablename = target.table_name AND policyname = target.select_policy;
    IF NOT FOUND OR existing_policy.cmd <> 'SELECT' OR existing_policy.roles::text <> '{authenticated}'
      OR existing_policy.permissive <> 'PERMISSIVE' OR existing_policy.qual IS NULL
      OR replace(existing_policy.qual, 'public.', '') NOT IN ('true', replace(admin_predicate, 'public.', ''))
    THEN
      RAISE EXCEPTION 'Unexpected diagnostic SELECT policy state on %', target.table_name;
    END IF;

    SELECT * INTO existing_policy FROM pg_policies
    WHERE schemaname = 'public' AND tablename = target.table_name AND policyname = target.insert_policy;
    IF NOT FOUND OR existing_policy.cmd <> 'INSERT' OR existing_policy.roles::text <> '{authenticated}'
      OR existing_policy.permissive <> 'PERMISSIVE' OR existing_policy.with_check IS NULL
      OR replace(existing_policy.with_check, 'public.', '') NOT IN ('true', replace(admin_predicate, 'public.', ''))
    THEN
      RAISE EXCEPTION 'Unexpected diagnostic INSERT policy state on %', target.table_name;
    END IF;

    EXECUTE format('ALTER POLICY %I ON public.%I TO authenticated USING (%s)', target.select_policy, target.table_name, admin_predicate);
    EXECUTE format('ALTER POLICY %I ON public.%I TO authenticated WITH CHECK (%s)', target.insert_policy, target.table_name, admin_predicate);
    EXECUTE format('REVOKE SELECT, INSERT ON public.%I FROM PUBLIC, anon', target.table_name);
    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO authenticated, service_role', target.table_name);
  END LOOP;
END
$access_tightening$;
