-- Broker AGENT01 managed-migration preflight. Contains schema metadata only.
-- Baseline captured 2026-12-14 03:16:11 UTC; backup SHA-256:
-- ea3fd8102ca18674f231f2b739eeca2fe90e6f07f2413e9386d52b01e487bac5
-- Verify the project/backend identity through the managed connector first.
-- current_database()='postgres' is a role/state check, NOT project identity proof.
--
-- Prepend this entire file to migration.sql in ONE managed migration transaction.
-- The runner must stop on the first error and roll back that transaction. Do not
-- run this as a separately committed check, remove a failing guard, or auto-rebase
-- these fingerprints. No customer rows or credentials are emitted by failures.
-- Locks hold only until the encompassing migration transaction commits/rolls back.
-- The expected empty broker table is deliberate; any new broker requires review.

DO $broker_agent01_preflight$
DECLARE
  v_expected constant jsonb := '{"columns":"e18d93fc265860c1f98e6a12e08b20dc","table_flags":"a9182a6a82a6d838e3e915c3105e392b","constraints":"76d3ae413e5799b1e6733024d1fded85","policies":"1700cad8275bfa238e802f9acaf94f9c","table_grants":"b22fe17e784b36c71cc870c82ff088f3","column_grants":"210d306310cad0ca602d9d4cf15be67a","indexes":"fa0a9cae2b17d31938a3cbc2923fe658","triggers":"d3a1ea5c68cf8e7c54c6813da04b5c98","functions":"837d0d18af6de4becfa978423c1d99c3","audit_columns":"6be90f2d90ee0fda560370451d3aa92b"}'::jsonb;
  v_actual jsonb;
  v_checks jsonb;
  v_changed text;
BEGIN
  IF current_database()<>'postgres' OR current_user<>'postgres' THEN
    RAISE EXCEPTION 'broker_agent01_preflight_unexpected_database_role' USING ERRCODE='55000';
  END IF;
  PERFORM set_config('search_path','public,pg_catalog',true);
  PERFORM set_config('lock_timeout','5s',true);
  -- These four tables are altered by the migration. Fail promptly if in use.
  LOCK TABLE public.broker_profiles,public.profiles,public.promo_codes,
    public.promo_code_redemptions IN ACCESS EXCLUSIVE MODE;
  -- Permit normal audit writes while preventing a concurrent audit-table DDL.
  LOCK TABLE public.system_audit_logs IN ACCESS SHARE MODE;

  SELECT jsonb_build_object(
    'database_role_ok',current_database()='postgres' AND current_user='postgres',
    'broker_profiles_empty',NOT EXISTS (SELECT 1 FROM public.broker_profiles),
    'agent01_absent',NOT EXISTS (SELECT 1 FROM public.promo_codes WHERE upper(btrim(code))='AGENT01'),
    'private_schema_absent',NOT EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname='private'),
    'new_columns_absent',NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND (table_name,column_name) IN (('broker_profiles','professional_name'),('broker_profiles','brokerage_types'),('broker_profiles','client_focus'),('broker_profiles','annual_transactions'),('broker_profiles','contractor_network'),('broker_profiles','post_transaction_followup'),('broker_profiles','growth_goals'),('broker_profiles','website'),('broker_profiles','contact_phone'),('broker_profiles','availability'),('broker_profiles','intake_answers'),('broker_profiles','license_verification_status'),('broker_profiles','license_verified_at'),('broker_profiles','license_verified_by'),('broker_profiles','license_verified_number'),('broker_profiles','license_verification_source'),('broker_profiles','license_verification_note'),('broker_profiles','promo_code'),('broker_profiles','promo_pending'),('broker_profiles','promo_activated_at'),('broker_profiles','promo_expires_at'),('broker_profiles','promo_license_key'),('promo_code_redemptions','broker_profile_id'),('promo_code_redemptions','broker_license_key'),('profiles','reference_broker_id'),('profiles','reference_broker_consented_at'),('profiles','reference_broker_consent_version'),('profiles','reference_broker_revoked_at'))),
    'new_functions_absent',NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE (n.nspname,p.proname) IN (('public','normalize_broker_license'),('private','guard_broker_profile_fields'),('private','guard_reference_broker_fields'),('private','guard_broker_promo_receipt'),('public','broker_save_intake'),('public','broker_get_my_profile'),('private','activate_broker_promo'),('public','broker_activate_promo'),('private','verify_broker_license'),('public','admin_verify_broker_license'),('public','admin_list_broker_verifications'),('private','search_reference_brokers'),('public','search_reference_brokers'),('private','my_reference_broker'),('public','get_my_reference_broker'),('private','set_my_reference_broker'),('public','set_my_reference_broker'),('private','list_verified_broker_candidates'),('public','list_verified_broker_candidates'))),
    'new_indexes_absent',NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('broker_promo_once_per_user','broker_promo_once_per_license','broker_verified_license_once'))
  ) INTO v_checks;
  SELECT string_agg(key,', ' ORDER BY key) INTO v_changed
    FROM jsonb_each(v_checks) WHERE value IS DISTINCT FROM 'true'::jsonb;
  IF v_changed IS NOT NULL THEN
    RAISE EXCEPTION 'broker_agent01_preflight_unexpected_state: %',v_changed USING ERRCODE='55000';
  END IF;

  SELECT jsonb_build_object(
    'columns',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(table_schema,table_name,ordinal_position,column_name,data_type,udt_name,is_nullable,column_default) ORDER BY table_name COLLATE "C",ordinal_position),'[]'::jsonb)::text) FROM (SELECT table_schema,table_name,ordinal_position,column_name,data_type,udt_name,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('broker_profiles','profiles','promo_code_redemptions','promo_codes')) q),
    'table_flags',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(table_name,owner,relrowsecurity,relforcerowsecurity) ORDER BY table_name COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT c.relname::text table_name,pg_catalog.pg_get_userbyid(c.relowner)::text owner,c.relrowsecurity,c.relforcerowsecurity FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('broker_profiles','profiles','promo_code_redemptions','promo_codes') AND c.relkind='r') q),
    'constraints',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(table_name,conname,contype,definition) ORDER BY table_name COLLATE "C",conname COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT c.relname::text table_name,k.conname::text,k.contype::text,pg_catalog.pg_get_constraintdef(k.oid) definition FROM pg_catalog.pg_constraint k JOIN pg_catalog.pg_class c ON c.oid=k.conrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('broker_profiles','profiles','promo_code_redemptions','promo_codes')) q),
    'policies',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(schemaname,tablename,policyname,cmd,roles,qual,with_check) ORDER BY tablename COLLATE "C",policyname COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT schemaname::text,tablename::text,policyname::text,cmd::text,roles::text,qual,with_check FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename IN ('broker_profiles','profiles','promo_code_redemptions','promo_codes')) q),
    'table_grants',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(table_schema,table_name,grantee,grantor,privilege_type,is_grantable) ORDER BY table_name COLLATE "C",grantee COLLATE "C",grantor COLLATE "C",privilege_type COLLATE "C",is_grantable COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT table_schema,table_name,grantee,grantor,privilege_type,is_grantable FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name IN ('broker_profiles','profiles','promo_code_redemptions','promo_codes')) q),
    'column_grants',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(table_schema,table_name,column_name,grantee,grantor,privilege_type,is_grantable) ORDER BY table_name COLLATE "C",column_name COLLATE "C",grantee COLLATE "C",grantor COLLATE "C",privilege_type COLLATE "C",is_grantable COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT table_schema,table_name,column_name,grantee,grantor,privilege_type,is_grantable FROM information_schema.column_privileges WHERE table_schema='public' AND table_name IN ('broker_profiles','profiles','promo_code_redemptions','promo_codes')) q),
    'indexes',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(tablename,indexname,indexdef) ORDER BY tablename COLLATE "C",indexname COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT tablename::text,indexname::text,indexdef FROM pg_catalog.pg_indexes WHERE schemaname='public' AND tablename IN ('broker_profiles','promo_code_redemptions','promo_codes')) q),
    'triggers',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(table_name,tgname,function_name,definition) ORDER BY table_name COLLATE "C",tgname COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT c.relname::text table_name,t.tgname::text,p.proname::text function_name,pg_catalog.pg_get_triggerdef(t.oid) definition FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid WHERE n.nspname='public' AND c.relname IN ('broker_profiles','profiles','promo_code_redemptions','promo_codes') AND NOT t.tgisinternal) q),
    'functions',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(nspname,proname,args,definition,acl,owner,proconfig,anon_execute,authenticated_execute,service_execute) ORDER BY nspname COLLATE "C",proname COLLATE "C",args COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT n.nspname::text,p.proname::text,pg_catalog.pg_get_function_identity_arguments(p.oid) args,pg_catalog.pg_get_functiondef(p.oid) definition,p.proacl::text acl,pg_catalog.pg_get_userbyid(p.proowner)::text owner,p.proconfig,has_function_privilege('anon',p.oid,'EXECUTE') anon_execute,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated_execute,has_function_privilege('service_role',p.oid,'EXECUTE') service_execute FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('claim_scoped_free_activation','generate_referral_code','has_role','reserve_promo_code_redemption','update_updated_at_column','validate_unpro_promo_code')) q),
    'audit_columns',(SELECT md5(coalesce(jsonb_agg(jsonb_build_array(table_name,column_name,data_type,udt_name,is_nullable,column_default) ORDER BY table_name COLLATE "C",column_name COLLATE "C"),'[]'::jsonb)::text) FROM (SELECT table_name,column_name,data_type,udt_name,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='system_audit_logs') q)
  ) INTO v_actual;
  IF v_actual IS DISTINCT FROM v_expected THEN
    SELECT string_agg(key,', ' ORDER BY key) INTO v_changed
    FROM jsonb_object_keys(v_expected || coalesce(v_actual,'{}'::jsonb)) AS keys(key)
    WHERE v_expected->>key IS DISTINCT FROM v_actual->>key;
    RAISE EXCEPTION 'broker_agent01_preflight_metadata_drift: %',v_changed USING ERRCODE='55000';
  END IF;
END;
$broker_agent01_preflight$;

-- Apply through the managed Lovable migration workflow after the recorded
-- metadata preflight. No customer rows, outbound messages or paid entitlements.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

ALTER TABLE public.broker_profiles
  ADD COLUMN professional_name text,
  ADD COLUMN brokerage_types text[] NOT NULL DEFAULT '{}',
  ADD COLUMN client_focus text,
  ADD COLUMN annual_transactions integer,
  ADD COLUMN contractor_network text,
  ADD COLUMN post_transaction_followup text,
  ADD COLUMN growth_goals text,
  ADD COLUMN website text,
  ADD COLUMN contact_phone text,
  ADD COLUMN availability text,
  ADD COLUMN intake_answers jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN license_verification_status text NOT NULL DEFAULT 'declared'
    CHECK (license_verification_status IN ('declared','verified','revoked')),
  ADD COLUMN license_verified_at timestamptz,
  ADD COLUMN license_verified_by uuid,
  ADD COLUMN license_verified_number text,
  ADD COLUMN license_verification_source text,
  ADD COLUMN license_verification_note text,
  ADD COLUMN promo_code text,
  ADD COLUMN promo_pending boolean NOT NULL DEFAULT false,
  ADD COLUMN promo_activated_at timestamptz,
  ADD COLUMN promo_expires_at timestamptz,
  ADD COLUMN promo_license_key text;

ALTER TABLE public.promo_code_redemptions
  ADD COLUMN broker_profile_id uuid REFERENCES public.broker_profiles(id) ON DELETE SET NULL,
  ADD COLUMN broker_license_key text;
CREATE UNIQUE INDEX broker_promo_once_per_user
  ON public.promo_code_redemptions(promo_code_id,user_id)
  WHERE broker_license_key IS NOT NULL;
CREATE UNIQUE INDEX broker_promo_once_per_license
  ON public.promo_code_redemptions(promo_code_id,broker_license_key)
  WHERE broker_license_key IS NOT NULL;
REVOKE TRUNCATE ON public.promo_code_redemptions FROM PUBLIC,anon,authenticated;

ALTER TABLE public.profiles
  ADD COLUMN reference_broker_id uuid REFERENCES public.broker_profiles(id) ON DELETE SET NULL,
  ADD COLUMN reference_broker_consented_at timestamptz,
  ADD COLUMN reference_broker_consent_version text,
  ADD COLUMN reference_broker_revoked_at timestamptz;

-- Existing owner/admin policies remain. Private intake answers must never be
-- returned by the old authenticated-wide SELECT policy.
DROP POLICY "Public can view broker profiles" ON public.broker_profiles;

CREATE FUNCTION public.normalize_broker_license(p_license text)
RETURNS text LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT regexp_replace(upper(btrim(coalesce(p_license,''))), '[[:space:]-]+', '', 'g')
$$;
CREATE UNIQUE INDEX broker_verified_license_once
  ON public.broker_profiles(public.normalize_broker_license(license_number))
  WHERE license_verification_status='verified';

CREATE FUNCTION private.guard_broker_profile_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_privileged boolean;
BEGIN
  v_privileged := current_user = 'service_role' OR current_user =
    (SELECT pg_catalog.pg_get_userbyid(relowner) FROM pg_catalog.pg_class WHERE oid='public.broker_profiles'::regclass);
  IF NOT v_privileged THEN
    IF TG_OP='INSERT' THEN
      IF NEW.profile_id IS DISTINCT FROM auth.uid() OR NEW.license_verification_status <> 'declared'
        OR NEW.license_verified_at IS NOT NULL OR NEW.license_verified_by IS NOT NULL
        OR NEW.license_verified_number IS NOT NULL OR NEW.license_verification_source IS NOT NULL
        OR NEW.license_verification_note IS NOT NULL OR NEW.promo_code IS NOT NULL
        OR NEW.promo_pending OR NEW.promo_activated_at IS NOT NULL OR NEW.promo_expires_at IS NOT NULL
        OR NEW.promo_license_key IS NOT NULL THEN
        RAISE EXCEPTION 'broker_privileged_fields' USING ERRCODE='42501';
      END IF;
    ELSIF NEW.profile_id IS DISTINCT FROM OLD.profile_id OR
      ROW(NEW.license_verification_status,NEW.license_verified_at,NEW.license_verified_by,
          NEW.license_verified_number,NEW.license_verification_source,NEW.license_verification_note,
          NEW.promo_code,NEW.promo_pending,NEW.promo_activated_at,NEW.promo_expires_at,NEW.promo_license_key)
      IS DISTINCT FROM
      ROW(OLD.license_verification_status,OLD.license_verified_at,OLD.license_verified_by,
          OLD.license_verified_number,OLD.license_verification_source,OLD.license_verification_note,
          OLD.promo_code,OLD.promo_pending,OLD.promo_activated_at,OLD.promo_expires_at,OLD.promo_license_key) THEN
      RAISE EXCEPTION 'broker_privileged_fields' USING ERRCODE='42501';
    END IF;
  END IF;
  IF TG_OP='UPDATE' AND (public.normalize_broker_license(NEW.license_number)
      IS DISTINCT FROM public.normalize_broker_license(OLD.license_number)
      OR lower(btrim(coalesce(NEW.professional_name,''))) IS DISTINCT FROM lower(btrim(coalesce(OLD.professional_name,'')))
      OR lower(btrim(coalesce(NEW.agency_name,''))) IS DISTINCT FROM lower(btrim(coalesce(OLD.agency_name,'')))) THEN
    NEW.license_verification_status := 'declared';
    NEW.license_verified_at := NULL; NEW.license_verified_by := NULL;
    NEW.license_verified_number := NULL; NEW.license_verification_source := NULL;
    NEW.license_verification_note := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER broker_profile_server_fields BEFORE INSERT OR UPDATE ON public.broker_profiles
FOR EACH ROW EXECUTE FUNCTION private.guard_broker_profile_fields();

CREATE FUNCTION private.guard_reference_broker_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF current_user <> 'service_role' AND current_user <>
      (SELECT pg_catalog.pg_get_userbyid(relowner) FROM pg_catalog.pg_class WHERE oid='public.profiles'::regclass) THEN
    IF (TG_OP='INSERT' AND (NEW.reference_broker_id IS NOT NULL OR NEW.reference_broker_consented_at IS NOT NULL
      OR NEW.reference_broker_consent_version IS NOT NULL OR NEW.reference_broker_revoked_at IS NOT NULL))
      OR (TG_OP='UPDATE' AND ROW(NEW.reference_broker_id,NEW.reference_broker_consented_at,
          NEW.reference_broker_consent_version,NEW.reference_broker_revoked_at) IS DISTINCT FROM
        ROW(OLD.reference_broker_id,OLD.reference_broker_consented_at,
          OLD.reference_broker_consent_version,OLD.reference_broker_revoked_at)) THEN
      RAISE EXCEPTION 'reference_broker_requires_consent_rpc' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER profile_reference_broker_server_fields BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.guard_reference_broker_fields();

INSERT INTO public.promo_codes(code,label,description,description_public,discount_type,discount_value,
  eligible_plan_codes,active,usage_limit_per_business,duration_type,duration_in_months,is_internal_only)
VALUES ('AGENT01','Courtier vérifié — 12 mois gratuits',
  'Activation courtier gratuite après vérification OACIQ; une fois par compte et permis; sans renouvellement.',
  '12 mois gratuits à compter de l’activation, sans carte ni renouvellement automatique.',
  'percentage',0,ARRAY['broker_agent01_free_year'],true,1,'once',12,true);

CREATE FUNCTION private.guard_broker_promo_receipt()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_code text;
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.broker_license_key IS NOT NULL THEN
      RAISE EXCEPTION 'broker_promo_receipt_is_permanent' USING ERRCODE='42501';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' AND OLD.broker_license_key IS NOT NULL THEN
    IF (to_jsonb(NEW)-'broker_profile_id') IS DISTINCT FROM (to_jsonb(OLD)-'broker_profile_id')
      OR (NEW.broker_profile_id IS DISTINCT FROM OLD.broker_profile_id AND NEW.broker_profile_id IS NOT NULL) THEN
      RAISE EXCEPTION 'broker_promo_receipt_is_immutable' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
  END IF;
  SELECT upper(code) INTO v_code FROM public.promo_codes WHERE id=NEW.promo_code_id;
  IF v_code='AGENT01' OR NEW.broker_license_key IS NOT NULL THEN
    IF v_code IS DISTINCT FROM 'AGENT01' OR NEW.broker_profile_id IS NULL OR NEW.user_id IS NULL
      OR NEW.contractor_id IS NOT NULL OR NEW.checkout_session_id IS NOT NULL
      OR NEW.broker_license_key IS NULL OR NEW.status <> 'consumed'
      OR NOT EXISTS (SELECT 1 FROM public.broker_profiles b WHERE b.id=NEW.broker_profile_id
        AND b.profile_id=NEW.user_id AND b.license_verification_status='verified'
        AND b.license_verified_at IS NOT NULL AND b.license_verified_by IS NOT NULL
        AND b.license_verified_number=NEW.broker_license_key
        AND public.normalize_broker_license(b.license_number)=NEW.broker_license_key) THEN
      RAISE EXCEPTION 'broker_promo_requires_verified_license' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER broker_promo_receipt_guard BEFORE INSERT OR UPDATE OR DELETE ON public.promo_code_redemptions
FOR EACH ROW EXECUTE FUNCTION private.guard_broker_promo_receipt();

CREATE FUNCTION public.broker_save_intake(p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_uid uuid := auth.uid(); v_id uuid; v_parts text[]; v_key text;
  v_license text; v_years integer; v_transactions integer; v_contact text;
  v_number text; v_number_text text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_answers) IS DISTINCT FROM 'object' OR octet_length(p_answers::text)>24000 THEN
    RAISE EXCEPTION 'invalid_broker_answers' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each(p_answers) e WHERE jsonb_typeof(e.value)<>'string'
    OR length(e.value#>>'{}')>2000 OR e.key NOT IN ('identity','brokerageTypes','territories','clientFocus',
      'propertyTypes','yearsExperience','annualTransactions','contractorNetwork','followup','goals','license','contact')) THEN
    RAISE EXCEPTION 'invalid_broker_answers' USING ERRCODE='22023';
  END IF;
  FOREACH v_key IN ARRAY ARRAY['identity','brokerageTypes','territories','propertyTypes','yearsExperience',
    'annualTransactions','contractorNetwork','followup','goals','license','contact'] LOOP
    IF nullif(btrim(p_answers->>v_key),'') IS NULL THEN
      RAISE EXCEPTION 'incomplete_broker_answers' USING ERRCODE='22023';
    END IF;
  END LOOP;
  v_license := public.normalize_broker_license(p_answers->>'license');
  IF v_license !~ '^[A-Z0-9]{4,12}$' THEN RAISE EXCEPTION 'invalid_license_number' USING ERRCODE='22023'; END IF;
  FOREACH v_key IN ARRAY ARRAY['yearsExperience','annualTransactions'] LOOP
    v_number_text:=lower(btrim(p_answers->>v_key));
    IF v_number_text ~ '-\s*[0-9]' THEN RAISE EXCEPTION 'invalid_broker_numbers' USING ERRCODE='22023'; END IF;
    v_number:=CASE WHEN v_number_text IN ('aucun','aucune','zéro','zero','none','no transactions') THEN '0'
      ELSE substring(v_number_text FROM '[0-9]+') END;
    IF v_number IS NULL OR length(v_number)>4 THEN RAISE EXCEPTION 'invalid_broker_numbers' USING ERRCODE='22023'; END IF;
    IF v_key='yearsExperience' THEN v_years:=v_number::integer; ELSE v_transactions:=v_number::integer; END IF;
  END LOOP;
  IF v_years>80 OR v_transactions>5000 THEN RAISE EXCEPTION 'invalid_broker_numbers' USING ERRCODE='22023'; END IF;
  v_parts := regexp_split_to_array(p_answers->>'identity','\s*(?:,| chez | at | - )\s*');
  v_contact := btrim(p_answers->>'contact');
  INSERT INTO public.broker_profiles(profile_id,professional_name,agency_name,bio,brokerage_types,city,service_areas,
    client_focus,specialties,years_experience,annual_transactions,contractor_network,post_transaction_followup,
    growth_goals,license_number,website,contact_phone,availability,intake_answers)
  VALUES(v_uid,btrim(v_parts[1]),coalesce(nullif(array_to_string(v_parts[2:],' '),''),btrim(v_parts[1])),btrim(v_parts[1]),
    regexp_split_to_array(btrim(p_answers->>'brokerageTypes'),'\s*(?:[,;\n]| et | and )\s*'),
    (regexp_split_to_array(btrim(p_answers->>'territories'),'\s*(?:[,;\n]| et | and )\s*'))[1],
    regexp_split_to_array(btrim(p_answers->>'territories'),'\s*(?:[,;\n]| et | and )\s*'),
    nullif(btrim(p_answers->>'clientFocus'),''),
    regexp_split_to_array(btrim(p_answers->>'propertyTypes'),'\s*(?:[,;\n]| et | and )\s*'),
    v_years,v_transactions,btrim(p_answers->>'contractorNetwork'),btrim(p_answers->>'followup'),btrim(p_answers->>'goals'),
    v_license,substring(v_contact FROM 'https?://[^[:space:],;]+'),
    substring(v_contact FROM '[+0-9][0-9 ()+.-]{8,}[0-9]'),v_contact,p_answers)
  ON CONFLICT(profile_id) DO UPDATE SET
    professional_name=EXCLUDED.professional_name,agency_name=EXCLUDED.agency_name,
    brokerage_types=EXCLUDED.brokerage_types,city=EXCLUDED.city,service_areas=EXCLUDED.service_areas,
    client_focus=EXCLUDED.client_focus,specialties=EXCLUDED.specialties,years_experience=EXCLUDED.years_experience,
    annual_transactions=EXCLUDED.annual_transactions,contractor_network=EXCLUDED.contractor_network,
    post_transaction_followup=EXCLUDED.post_transaction_followup,growth_goals=EXCLUDED.growth_goals,
    license_number=EXCLUDED.license_number,website=EXCLUDED.website,contact_phone=EXCLUDED.contact_phone,
    availability=EXCLUDED.availability,intake_answers=EXCLUDED.intake_answers
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('broker_id',v_id,'status','saved');
END;
$$;

CREATE FUNCTION public.broker_get_my_profile()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE='42501'; END IF;
  SELECT to_jsonb(b) || jsonb_build_object('promo_active',
    b.promo_activated_at IS NOT NULL AND b.promo_expires_at>now()
    AND b.license_verification_status='verified' AND b.license_verified_at IS NOT NULL
    AND b.license_verified_number=b.promo_license_key
    AND public.normalize_broker_license(b.license_number)=b.promo_license_key)
    INTO v_result FROM public.broker_profiles b WHERE profile_id=auth.uid();
  RETURN v_result;
END;
$$;

CREATE FUNCTION private.activate_broker_promo(p_broker_id uuid,p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid:=auth.uid(); v_b public.broker_profiles%ROWTYPE;
  v_p public.promo_codes%ROWTYPE; v_r public.promo_code_redemptions%ROWTYPE;
  v_license text; v_start timestamptz; v_end timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE='42501'; END IF;
  IF upper(btrim(coalesce(p_code,'')))<>'AGENT01' THEN RAISE EXCEPTION 'invalid_promo_code' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_b FROM public.broker_profiles WHERE id=p_broker_id
    AND (profile_id=v_uid OR public.has_role(v_uid,'admin')) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'broker_profile_not_found' USING ERRCODE='42501'; END IF;
  v_license:=public.normalize_broker_license(v_b.license_number);
  IF v_license !~ '^[A-Z0-9]{4,12}$' THEN RAISE EXCEPTION 'invalid_license_number' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_p FROM public.promo_codes WHERE code='AGENT01' AND active AND archived_at IS NULL
    AND (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>now()) FOR UPDATE;
  IF NOT FOUND OR v_p.eligible_plan_codes<>ARRAY['broker_agent01_free_year'] THEN
    RAISE EXCEPTION 'invalid_promo_code' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_r FROM public.promo_code_redemptions WHERE promo_code_id=v_p.id
    AND (user_id=v_b.profile_id OR broker_license_key=v_license)
    ORDER BY (user_id=v_b.profile_id) DESC,created_at LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    IF v_r.user_id IS DISTINCT FROM v_b.profile_id OR v_r.broker_license_key IS DISTINCT FROM v_license
      OR v_r.broker_profile_id IS DISTINCT FROM v_b.id THEN
      RAISE EXCEPTION 'promotion_already_used' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('status','already_activated','activated_at',v_r.redeemed_at,
      'expires_at',v_r.redeemed_at+interval '12 months','amount_cents',0,'auto_renew',false,
      'active',v_r.redeemed_at+interval '12 months'>now() AND v_b.license_verification_status='verified'
        AND v_b.license_verified_at IS NOT NULL AND v_b.license_verified_number=v_license);
  END IF;
  IF v_b.promo_activated_at IS NOT NULL THEN RAISE EXCEPTION 'promotion_integrity_error'; END IF;
  IF v_b.license_verification_status<>'verified' OR v_b.license_verified_at IS NULL
      OR v_b.license_verified_by IS NULL OR v_b.license_verified_number IS DISTINCT FROM v_license THEN
    UPDATE public.broker_profiles SET promo_code='AGENT01',promo_pending=true WHERE id=v_b.id;
    RETURN jsonb_build_object('status','pending_verification','amount_cents',0,'auto_renew',false,'active',false);
  END IF;
  v_start:=now(); v_end:=v_start+interval '12 months';
  INSERT INTO public.promo_code_redemptions(promo_code_id,user_id,broker_profile_id,broker_license_key,
    redemption_count_for_user,status,redeemed_at)
  VALUES(v_p.id,v_b.profile_id,v_b.id,v_license,1,'consumed',v_start);
  UPDATE public.broker_profiles SET promo_code='AGENT01',promo_pending=false,promo_activated_at=v_start,
    promo_expires_at=v_end,promo_license_key=v_license WHERE id=v_b.id;
  UPDATE public.promo_codes SET current_redemptions_count=(SELECT count(*) FROM public.promo_code_redemptions
    WHERE promo_code_id=v_p.id AND broker_license_key IS NOT NULL) WHERE id=v_p.id;
  INSERT INTO public.system_audit_logs(actor_type,actor_id,action,entity_type,entity_id,source,metadata)
  VALUES('user',v_uid,'broker_agent01_activated','broker_profile',v_b.id::text,'broker_agent01',
    jsonb_build_object('amount_cents',0,'auto_renew',false,'activated_at',v_start,'expires_at',v_end));
  RETURN jsonb_build_object('status','activated','activated_at',v_start,'expires_at',v_end,'amount_cents',0,'auto_renew',false,'active',true);
END;
$$;

CREATE FUNCTION public.broker_activate_promo(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE='42501'; END IF;
  SELECT id INTO v_id FROM public.broker_profiles WHERE profile_id=auth.uid();
  IF v_id IS NULL THEN RAISE EXCEPTION 'broker_profile_not_found'; END IF;
  RETURN private.activate_broker_promo(v_id,p_code);
END;
$$;

CREATE FUNCTION private.verify_broker_license(p_broker_id uuid,p_license_number text,p_source_url text,p_note text,p_verified boolean,p_expected_updated_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid:=auth.uid(); v_b public.broker_profiles%ROWTYPE; v_promo jsonb; v_reason text;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid,'admin') THEN RAISE EXCEPTION 'admin_required' USING ERRCODE='42501'; END IF;
  IF p_verified IS NULL OR length(btrim(coalesce(p_note,''))) NOT BETWEEN 30 AND 2000
    OR length(coalesce(p_source_url,''))>1000
    OR coalesce(p_source_url,'') !~ '^https://registre\.oaciq\.com(/[^[:space:]]*)?$' THEN
    RAISE EXCEPTION 'verification_evidence_required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_b FROM public.broker_profiles WHERE id=p_broker_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'broker_profile_not_found'; END IF;
  IF p_expected_updated_at IS NULL OR v_b.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'broker_changed_refresh_required' USING ERRCODE='40001';
  END IF;
  IF public.normalize_broker_license(v_b.license_number)<>public.normalize_broker_license(p_license_number)
    OR public.normalize_broker_license(p_license_number) !~ '^[A-Z0-9]{4,12}$' THEN
    RAISE EXCEPTION 'license_changed_refresh_required' USING ERRCODE='40001';
  END IF;
  UPDATE public.broker_profiles SET license_verification_status=CASE WHEN p_verified THEN 'verified' ELSE 'revoked' END,
    license_verified_at=CASE WHEN p_verified THEN now() ELSE NULL END,license_verified_by=v_uid,
    license_verified_number=public.normalize_broker_license(p_license_number),
    license_verification_source=p_source_url,license_verification_note=btrim(p_note) WHERE id=v_b.id;
  INSERT INTO public.system_audit_logs(actor_type,actor_id,action,entity_type,entity_id,source,metadata)
  VALUES('admin',v_uid,CASE WHEN p_verified THEN 'broker_license_verified' ELSE 'broker_license_revoked' END,
    'broker_profile',v_b.id::text,'broker_agent01',jsonb_build_object('source_url',p_source_url,'note',btrim(p_note)));
  IF p_verified AND v_b.promo_pending THEN
    BEGIN
      v_promo:=private.activate_broker_promo(v_b.id,'AGENT01');
    EXCEPTION WHEN unique_violation OR invalid_parameter_value THEN
      GET STACKED DIAGNOSTICS v_reason=MESSAGE_TEXT;
      IF v_reason NOT IN ('promotion_already_used','invalid_promo_code') THEN RAISE; END IF;
      v_promo:=jsonb_build_object('status',CASE WHEN v_reason='promotion_already_used' THEN 'already_used' ELSE 'unavailable' END,
        'active',false,'amount_cents',0,'auto_renew',false);
    END;
  END IF;
  RETURN jsonb_build_object('status',CASE WHEN p_verified THEN 'verified' ELSE 'revoked' END,'promotion',v_promo);
END;
$$;
CREATE FUNCTION public.admin_verify_broker_license(p_broker_id uuid,p_license_number text,p_source_url text,p_note text,p_verified boolean,p_expected_updated_at timestamptz)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT private.verify_broker_license(p_broker_id,p_license_number,p_source_url,p_note,p_verified,p_expected_updated_at)
$$;
CREATE FUNCTION public.admin_list_broker_verifications()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_rows jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'admin_required' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(b)),'[]'::jsonb) INTO v_rows FROM
    (SELECT id AS broker_id,professional_name,agency_name,license_number,license_verified_at,
      license_verification_status,promo_pending,promo_activated_at,promo_expires_at,updated_at
     FROM public.broker_profiles ORDER BY (license_verification_status='declared') DESC,created_at LIMIT 200) b;
  RETURN v_rows;
END;
$$;

CREATE FUNCTION private.search_reference_brokers(p_query text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_rows jsonb; v_query text:=btrim(coalesce(p_query,''));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE='42501'; END IF;
  IF length(v_query)<2 THEN RETURN '[]'::jsonb; END IF;
  IF length(v_query)>100 THEN RAISE EXCEPTION 'invalid_search' USING ERRCODE='22023'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(b)),'[]'::jsonb) INTO v_rows FROM
    (SELECT id,professional_name,agency_name,city,license_number,license_verified_at
     FROM public.broker_profiles WHERE license_verification_status='verified' AND license_verified_at IS NOT NULL
       AND license_verified_by IS NOT NULL AND license_verified_number=public.normalize_broker_license(license_number)
       AND (position(lower(v_query) in lower(coalesce(professional_name,'')))>0
         OR position(lower(v_query) in lower(coalesce(agency_name,'')))>0
         OR position(lower(v_query) in lower(coalesce(city,'')))>0
         OR (length(public.normalize_broker_license(v_query))>0
           AND position(public.normalize_broker_license(v_query) in public.normalize_broker_license(license_number))>0))
     ORDER BY professional_name NULLS LAST,id LIMIT 20) b;
  RETURN v_rows;
END;
$$;
CREATE FUNCTION public.search_reference_brokers(p_query text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT private.search_reference_brokers(p_query)
$$;

CREATE FUNCTION private.my_reference_broker()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_p public.profiles%ROWTYPE; v_b public.broker_profiles%ROWTYPE; v_eligible boolean:=false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_p FROM public.profiles WHERE user_id=auth.uid();
  IF v_p.reference_broker_id IS NOT NULL AND v_p.reference_broker_consented_at IS NOT NULL
     AND v_p.reference_broker_revoked_at IS NULL THEN
    SELECT * INTO v_b FROM public.broker_profiles WHERE id=v_p.reference_broker_id;
    v_eligible:=FOUND AND v_b.license_verification_status='verified' AND v_b.license_verified_at IS NOT NULL
      AND v_b.license_verified_by IS NOT NULL AND v_b.license_verified_number=public.normalize_broker_license(v_b.license_number);
  END IF;
  RETURN jsonb_build_object('broker',CASE WHEN v_b.id IS NULL THEN NULL ELSE
    jsonb_build_object('id',v_b.id,'professional_name',v_b.professional_name,'agency_name',v_b.agency_name,
      'city',v_b.city,'license_number',v_b.license_number,'license_verified_at',v_b.license_verified_at) END,
    'consented_at',v_p.reference_broker_consented_at,'eligible',coalesce(v_eligible,false));
END;
$$;
CREATE FUNCTION public.get_my_reference_broker()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT private.my_reference_broker() $$;

CREATE FUNCTION private.set_my_reference_broker(p_broker_id uuid,p_consent boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid:=auth.uid(); v_prior uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE='42501'; END IF;
  IF p_broker_id IS NOT NULL THEN
    IF p_consent IS DISTINCT FROM true THEN RAISE EXCEPTION 'explicit_consent_required' USING ERRCODE='22023'; END IF;
    PERFORM 1 FROM public.broker_profiles WHERE id=p_broker_id AND license_verification_status='verified'
      AND license_verified_at IS NOT NULL AND license_verified_by IS NOT NULL
      AND license_verified_number=public.normalize_broker_license(license_number) FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'broker_not_verified' USING ERRCODE='22023'; END IF;
  ELSIF p_consent IS DISTINCT FROM false THEN RAISE EXCEPTION 'invalid_consent' USING ERRCODE='22023';
  END IF;
  SELECT reference_broker_id INTO v_prior FROM public.profiles WHERE user_id=v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'profile_not_found'; END IF;
  IF p_broker_id IS NULL THEN
    UPDATE public.profiles SET reference_broker_id=NULL,reference_broker_consented_at=NULL,
      reference_broker_consent_version=NULL,reference_broker_revoked_at=now() WHERE user_id=v_uid;
  ELSE
    UPDATE public.profiles SET reference_broker_id=p_broker_id,reference_broker_consented_at=now(),
      reference_broker_consent_version='reference-broker-v1',reference_broker_revoked_at=NULL WHERE user_id=v_uid;
  END IF;
  INSERT INTO public.system_audit_logs(actor_type,actor_id,action,entity_type,entity_id,source,metadata)
  VALUES('user',v_uid,CASE WHEN p_broker_id IS NULL THEN 'reference_broker_revoked' ELSE 'reference_broker_consented' END,
    'profile',v_uid::text,'broker_reference',jsonb_build_object('previous_broker_id',v_prior,
      'broker_id',p_broker_id,'consent_version','reference-broker-v1','private_access_granted',false));
  RETURN private.my_reference_broker();
END;
$$;
CREATE FUNCTION public.set_my_reference_broker(p_broker_id uuid,p_consent boolean)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
 SELECT private.set_my_reference_broker(p_broker_id,p_consent)
$$;

-- Public-safe projection for the one legacy cross-owner browser consumer.
CREATE FUNCTION private.list_verified_broker_candidates()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_rows jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(b)),'[]'::jsonb) INTO v_rows FROM
    (SELECT id,agency_name,city,service_areas,specialties,languages,avg_price_min,avg_price_max,years_experience
    FROM public.broker_profiles WHERE license_verification_status='verified' AND license_verified_at IS NOT NULL
      AND license_verified_by IS NOT NULL AND license_verified_number=public.normalize_broker_license(license_number)
    ORDER BY id LIMIT 200) b;
  RETURN v_rows;
END;
$$;
CREATE FUNCTION public.list_verified_broker_candidates()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT private.list_verified_broker_candidates()
$$;

REVOKE ALL ON FUNCTION private.guard_broker_profile_fields(),private.guard_reference_broker_fields(),
  private.guard_broker_promo_receipt(),private.activate_broker_promo(uuid,text),
  private.verify_broker_license(uuid,text,text,text,boolean,timestamptz),private.search_reference_brokers(text),
  private.my_reference_broker(),private.set_my_reference_broker(uuid,boolean),private.list_verified_broker_candidates()
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.activate_broker_promo(uuid,text),
  private.verify_broker_license(uuid,text,text,text,boolean,timestamptz),private.search_reference_brokers(text),
  private.my_reference_broker(),private.set_my_reference_broker(uuid,boolean),private.list_verified_broker_candidates()
  TO authenticated;
REVOKE ALL ON FUNCTION public.broker_save_intake(jsonb),public.broker_get_my_profile(),public.broker_activate_promo(text),
  public.admin_verify_broker_license(uuid,text,text,text,boolean,timestamptz),public.admin_list_broker_verifications(),
  public.search_reference_brokers(text),public.get_my_reference_broker(),public.set_my_reference_broker(uuid,boolean),
  public.list_verified_broker_candidates() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.broker_save_intake(jsonb),public.broker_get_my_profile(),public.broker_activate_promo(text),
  public.admin_verify_broker_license(uuid,text,text,text,boolean,timestamptz),public.admin_list_broker_verifications(),
  public.search_reference_brokers(text),public.get_my_reference_broker(),public.set_my_reference_broker(uuid,boolean),
  public.list_verified_broker_candidates() TO authenticated;
