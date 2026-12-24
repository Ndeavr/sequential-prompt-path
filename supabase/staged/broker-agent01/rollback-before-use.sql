-- Strict rollback of this staged migration, only before the feature is used.
-- Run as the migration owner in one transaction. Never bypass a failed guard:
-- saved intake, verification, promotion and consent history require a forward fix.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL row_security = off;

-- Exclude concurrent intake, promotion, consent and audit writes until commit.
LOCK TABLE public.broker_profiles, public.profiles, public.promo_codes,
  public.promo_code_redemptions, public.system_audit_logs IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  v_seed public.promo_codes%ROWTYPE;
  v_fk record;
  v_referenced boolean;
BEGIN
  IF EXISTS (SELECT 1 FROM public.promo_code_redemptions r
      WHERE r.broker_profile_id IS NOT NULL OR r.broker_license_key IS NOT NULL
        OR EXISTS (SELECT 1 FROM public.promo_codes p WHERE p.id=r.promo_code_id
          AND upper(btrim(p.code))='AGENT01')) THEN
    RAISE EXCEPTION 'broker_agent01_rollback_refused_receipt';
  END IF;

  IF EXISTS (SELECT 1 FROM public.broker_profiles WHERE
      professional_name IS NOT NULL OR brokerage_types IS DISTINCT FROM '{}'::text[]
      OR client_focus IS NOT NULL OR annual_transactions IS NOT NULL
      OR contractor_network IS NOT NULL OR post_transaction_followup IS NOT NULL
      OR growth_goals IS NOT NULL OR website IS NOT NULL OR contact_phone IS NOT NULL
      OR availability IS NOT NULL OR intake_answers IS DISTINCT FROM '{}'::jsonb) THEN
    RAISE EXCEPTION 'broker_agent01_rollback_refused_intake';
  END IF;

  IF EXISTS (SELECT 1 FROM public.broker_profiles WHERE
      license_verification_status IS DISTINCT FROM 'declared'
      OR license_verified_at IS NOT NULL OR license_verified_by IS NOT NULL
      OR license_verified_number IS NOT NULL OR license_verification_source IS NOT NULL
      OR license_verification_note IS NOT NULL OR promo_code IS NOT NULL
      OR promo_pending IS DISTINCT FROM false OR promo_activated_at IS NOT NULL
      OR promo_expires_at IS NOT NULL OR promo_license_key IS NOT NULL) THEN
    RAISE EXCEPTION 'broker_agent01_rollback_refused_broker_history';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE reference_broker_id IS NOT NULL
      OR reference_broker_consented_at IS NOT NULL OR reference_broker_consent_version IS NOT NULL
      OR reference_broker_revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'broker_agent01_rollback_refused_consent_history';
  END IF;

  IF EXISTS (SELECT 1 FROM public.system_audit_logs WHERE
      source IN ('broker_agent01','broker_reference')
      OR action IN ('broker_agent01_activated','broker_license_verified','broker_license_revoked',
        'reference_broker_consented','reference_broker_revoked')
      OR metadata::text ~* '"AGENT01"' OR before_state::text ~* '"AGENT01"'
      OR after_state::text ~* '"AGENT01"') THEN
    RAISE EXCEPTION 'broker_agent01_rollback_refused_audit_history';
  END IF;

  SELECT * INTO v_seed FROM public.promo_codes WHERE code='AGENT01';
  IF NOT FOUND OR (SELECT count(*) FROM public.promo_codes WHERE upper(btrim(code))='AGENT01')<>1 THEN
    RAISE EXCEPTION 'broker_agent01_rollback_refused_seed_mismatch';
  END IF;
  -- Preserve changes to the seeded offer as well as any evidence of consumption.
  IF v_seed.current_redemptions_count IS DISTINCT FROM 0
      OR v_seed.label IS DISTINCT FROM 'Courtier vérifié — 12 mois gratuits'
      OR v_seed.description IS DISTINCT FROM 'Activation courtier gratuite après vérification OACIQ; une fois par compte et permis; sans renouvellement.'
      OR v_seed.description_public IS DISTINCT FROM '12 mois gratuits à compter de l’activation, sans carte ni renouvellement automatique.'
      OR v_seed.discount_type IS DISTINCT FROM 'percentage' OR v_seed.discount_value IS DISTINCT FROM 0
      OR v_seed.eligible_plan_codes IS DISTINCT FROM ARRAY['broker_agent01_free_year']
      OR v_seed.active IS DISTINCT FROM true OR v_seed.usage_limit_per_business IS DISTINCT FROM 1
      OR v_seed.duration_type IS DISTINCT FROM 'once' OR v_seed.duration_in_months IS DISTINCT FROM 12
      OR v_seed.is_internal_only IS DISTINCT FROM true OR v_seed.currency IS DISTINCT FROM 'cad'
      OR v_seed.applies_to_billing_intervals IS DISTINCT FROM '{}'::text[]
      OR v_seed.is_partner_only IS DISTINCT FROM false OR v_seed.is_founder_offer IS DISTINCT FROM false
      OR v_seed.is_stackable IS DISTINCT FROM false OR v_seed.starts_at IS NOT NULL
      OR v_seed.ends_at IS NOT NULL OR v_seed.usage_limit_total IS NOT NULL
      OR v_seed.partner_id IS NOT NULL OR v_seed.stripe_coupon_id IS NOT NULL
      OR v_seed.stripe_promotion_code_id IS NOT NULL OR v_seed.created_by IS NOT NULL
      OR v_seed.archived_at IS NOT NULL OR v_seed.affiliate_id IS NOT NULL
      OR v_seed.updated_at IS DISTINCT FROM v_seed.created_at THEN
    RAISE EXCEPTION 'broker_agent01_rollback_refused_seed_changed_or_used';
  END IF;

  -- A seed may be referenced outside the redemption table (including SET NULL
  -- or CASCADE FKs). Lock and check every incoming FK before deleting the seed.
  FOR v_fk IN
    SELECT n.nspname AS schema_name, c.relname AS table_name,
      a.attname AS column_name, referenced.attname AS referenced_column,
      cardinality(k.conkey) AS key_size
    FROM pg_catalog.pg_constraint k
    JOIN pg_catalog.pg_class c ON c.oid=k.conrelid
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
    JOIN pg_catalog.pg_attribute referenced ON referenced.attrelid=k.confrelid AND referenced.attnum=k.confkey[1]
    WHERE k.contype='f' AND k.confrelid='public.promo_codes'::regclass
    ORDER BY n.nspname,c.relname,k.conname
  LOOP
    IF v_fk.key_size<>1 OR v_fk.referenced_column<>'id' THEN
      RAISE EXCEPTION 'broker_agent01_rollback_refused_unexpected_promo_dependency';
    END IF;
    EXECUTE format('LOCK TABLE %I.%I IN ACCESS EXCLUSIVE MODE',v_fk.schema_name,v_fk.table_name);
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I.%I WHERE %I=$1)',
      v_fk.schema_name,v_fk.table_name,v_fk.column_name) INTO v_referenced USING v_seed.id;
    IF v_referenced THEN
      RAISE EXCEPTION 'broker_agent01_rollback_refused_promo_reference';
    END IF;
  END LOOP;
END;
$$;

-- All evidence guards passed while the tables remain locked.
DELETE FROM public.promo_codes WHERE code='AGENT01';

DROP FUNCTION public.broker_save_intake(jsonb), public.broker_get_my_profile(),
  public.broker_activate_promo(text),
  public.admin_verify_broker_license(uuid,text,text,text,boolean,timestamptz),
  public.admin_list_broker_verifications(), public.search_reference_brokers(text),
  public.get_my_reference_broker(), public.set_my_reference_broker(uuid,boolean),
  public.list_verified_broker_candidates();

DROP TRIGGER broker_profile_server_fields ON public.broker_profiles;
DROP TRIGGER profile_reference_broker_server_fields ON public.profiles;
DROP TRIGGER broker_promo_receipt_guard ON public.promo_code_redemptions;

DROP FUNCTION private.guard_broker_profile_fields(), private.guard_reference_broker_fields(),
  private.guard_broker_promo_receipt(), private.activate_broker_promo(uuid,text),
  private.verify_broker_license(uuid,text,text,text,boolean,timestamptz),
  private.search_reference_brokers(text), private.my_reference_broker(),
  private.set_my_reference_broker(uuid,boolean), private.list_verified_broker_candidates();

DROP INDEX public.broker_promo_once_per_user, public.broker_promo_once_per_license,
  public.broker_verified_license_once;
DROP FUNCTION public.normalize_broker_license(text);

ALTER TABLE public.promo_code_redemptions
  DROP COLUMN broker_profile_id, DROP COLUMN broker_license_key;
ALTER TABLE public.profiles
  DROP COLUMN reference_broker_id, DROP COLUMN reference_broker_consented_at,
  DROP COLUMN reference_broker_consent_version, DROP COLUMN reference_broker_revoked_at;
ALTER TABLE public.broker_profiles
  DROP COLUMN professional_name, DROP COLUMN brokerage_types, DROP COLUMN client_focus,
  DROP COLUMN annual_transactions, DROP COLUMN contractor_network,
  DROP COLUMN post_transaction_followup, DROP COLUMN growth_goals, DROP COLUMN website,
  DROP COLUMN contact_phone, DROP COLUMN availability, DROP COLUMN intake_answers,
  DROP COLUMN license_verification_status, DROP COLUMN license_verified_at,
  DROP COLUMN license_verified_by, DROP COLUMN license_verified_number,
  DROP COLUMN license_verification_source, DROP COLUMN license_verification_note,
  DROP COLUMN promo_code, DROP COLUMN promo_pending, DROP COLUMN promo_activated_at,
  DROP COLUMN promo_expires_at, DROP COLUMN promo_license_key;

-- Restore the pre-migration projection only after all added private fields are gone.
CREATE POLICY "Public can view broker profiles" ON public.broker_profiles
  FOR SELECT TO authenticated USING (true);

-- Exact inverse of the affected preflight ACLs: no PUBLIC grant, and ordinary
-- TRUNCATE grants for anon/authenticated. Other roles and privileges are untouched.
REVOKE TRUNCATE ON public.promo_code_redemptions FROM PUBLIC,anon,authenticated;
GRANT TRUNCATE ON public.promo_code_redemptions TO anon,authenticated;

-- The schema did not exist at preflight. RESTRICT preserves any unrelated object
-- introduced since then; no schema-wide CASCADE or unrelated ACL reset is allowed.
DO $$
BEGIN
  BEGIN
    DROP SCHEMA private RESTRICT;
  EXCEPTION WHEN dependent_objects_still_exist THEN
    NULL;
  END;
END;
$$;
COMMIT;
