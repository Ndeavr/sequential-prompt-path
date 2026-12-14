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
