-- STAGED ONLY: apply through the managed migration workflow after live preflight.
-- /go links already resolve through the service-role Edge endpoint.
-- Admin creation remains available; no targets, counts, or stored rows change.

DO $short_link_access$
DECLARE
  p record;
  admin_predicate text := 'has_role(auth.uid(), ''admin''::app_role)';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'short_links' AND c.relrowsecurity
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'service_role' AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'Expected RLS table and service-role resolver are unavailable';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'short_links'
      AND policyname NOT IN ('Public read short links', 'Admins manage short links')
  ) THEN
    RAISE EXCEPTION 'Unexpected short-link access policies';
  END IF;

  SELECT * INTO p FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'short_links'
    AND policyname = 'Admins manage short links';
  IF NOT FOUND OR p.cmd <> 'ALL' OR p.permissive <> 'PERMISSIVE'
    OR p.roles::text NOT IN ('{public}', '{authenticated}')
    OR replace(p.qual, 'public.', '') IS DISTINCT FROM admin_predicate
    OR replace(p.with_check, 'public.', '') IS DISTINCT FROM admin_predicate
  THEN
    RAISE EXCEPTION 'Unexpected short-link admin policy';
  END IF;

  SELECT * INTO p FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'short_links'
    AND policyname = 'Public read short links';
  IF FOUND THEN
    IF p.cmd <> 'SELECT' OR p.roles::text <> '{public}'
      OR p.permissive <> 'PERMISSIVE' OR p.qual IS DISTINCT FROM 'true'
    THEN
      RAISE EXCEPTION 'Unexpected short-link public policy';
    END IF;
    DROP POLICY "Public read short links" ON public.short_links;
  END IF;

  ALTER POLICY "Admins manage short links" ON public.short_links TO authenticated;
  REVOKE ALL ON public.short_links FROM PUBLIC, anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.short_links TO authenticated;
  GRANT ALL ON public.short_links TO service_role;
END
$short_link_access$;
