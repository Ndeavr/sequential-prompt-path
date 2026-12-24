-- Follow-up to the registry/ledger repair: administrative free-year exceptions
-- retain their canonical service without inventing a public offer category.
-- Apply through the managed migration runner in one transaction; no business writes.
DO $guard$
BEGIN
  IF md5(pg_get_functiondef('public.admin_activate_free_year(uuid,text,text,text,text)'::regprocedure)) IS DISTINCT FROM '66cdc837bb427020009f1e1aea73d109'
     OR md5(pg_get_functiondef('public.publish_contractor_on_free_activation()'::regprocedure)) IS DISTINCT FROM '90922857b3198fb973d3577802a00cc5' THEN
    RAISE EXCEPTION 'activation_function_baseline_changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.founder_memberships'::regclass
      AND attname='category_slug' AND attnotnull AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.founder_memberships'::regclass
      AND conname='founder_memberships_category_slug_fkey' AND contype='f'
      AND pg_get_constraintdef(oid)='FOREIGN KEY (category_slug) REFERENCES founder_eligible_categories(slug)') THEN
    RAISE EXCEPTION 'founder_offer_category_schema_changed';
  END IF;
END $guard$;

-- Every ordinary offer still requires a valid referenced category. Only an
-- attributed administrative exception for a linked account may omit it.
ALTER TABLE public.founder_memberships ALTER COLUMN category_slug DROP NOT NULL;
ALTER TABLE public.founder_memberships ADD CONSTRAINT founder_memberships_admin_category_scope
  CHECK (category_slug IS NOT NULL OR (
    coalesce(source,'')='admin_reviewed_free_year'
    AND contractor_id IS NOT NULL AND user_id IS NOT NULL
    AND coalesce(offer_code,'')='free_year_local_service'
    AND nullif(btrim(attribution->>'service_category_slug'),'') IS NOT NULL
    AND nullif(btrim(attribution->>'admin_approved_by'),'') IS NOT NULL
  ));

CREATE OR REPLACE FUNCTION public.admin_activate_free_year(p_contractor_id uuid, p_rbq_number text, p_legal_name text, p_source_url text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  c public.contractors%ROWTYPE;
  m public.founder_memberships%ROWTYPE;
  v_category text;
  v_offer_category text;
  v_city text;
  v_start timestamptz := now();
  v_end timestamptz;
  v_tasks uuid[];
BEGIN
  IF v_actor IS NULL OR NOT coalesce(public.has_role(v_actor, 'admin'), false) THEN
    RAISE EXCEPTION 'admin_required';
  END IF;
  IF length(trim(coalesce(p_reason,''))) < 30
     OR coalesce(p_rbq_number,'') !~ '^[0-9]{4}-[0-9]{4}-[0-9]{2}$'
     OR length(trim(coalesce(p_legal_name,''))) < 3
     OR coalesce(p_source_url,'') !~ '^https://(www\.)?(donneesquebec\.ca|rbq\.gouv\.qc\.ca|pes\.rbq\.gouv\.qc\.ca)/' THEN
    RAISE EXCEPTION 'official_licence_review_required';
  END IF;
  SELECT * INTO c FROM public.contractors WHERE id=p_contractor_id FOR UPDATE;
  IF NOT FOUND OR c.user_id IS NULL OR c.business_name IS NULL
     OR (c.email IS NULL AND c.phone IS NULL) THEN RAISE EXCEPTION 'incomplete_identity'; END IF;
  IF c.rbq_compliance_status='expired' OR (c.rbq_expiry_date IS NOT NULL AND c.rbq_expiry_date < current_date)
     OR EXISTS (SELECT 1 FROM public.contractor_credentials WHERE contractor_id=c.id
       AND credential_status IN ('EXPIRED','SUSPENDED')) THEN
    RAISE EXCEPTION 'licence_adverse_status_requires_separate_review';
  END IF;
  SELECT cat.slug INTO v_category FROM public.contractor_category_assignments a
    JOIN public.service_categories cat ON cat.id=a.category_id
    WHERE a.contractor_id=c.id ORDER BY a.is_primary DESC LIMIT 1;
  SELECT city_name INTO v_city FROM public.contractor_service_areas
    WHERE contractor_id=c.id ORDER BY is_primary DESC,city_name LIMIT 1;
  IF v_category IS NULL OR v_city IS NULL THEN RAISE EXCEPTION 'services_and_territory_required'; END IF;
  -- Keep the validated service category distinct from the public offer taxonomy.
  -- An administrator-approved exception never invents another service category.
  SELECT slug INTO v_offer_category FROM public.founder_eligible_categories WHERE slug=v_category;
  IF EXISTS (SELECT 1 FROM public.contractor_subscriptions WHERE contractor_id=c.id
      AND (payment_status='paid' OR status IN ('active','trialing'))) THEN
    RAISE EXCEPTION 'existing_subscription_review_required';
  END IF;
  SELECT * INTO m FROM public.founder_memberships WHERE contractor_id=c.id
    ORDER BY created_at LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    IF m.source <> 'admin_reviewed_free_year' OR m.founder_end <= now()
       OR m.status <> 'founder_activated' OR c.public_status <> 'verified_active'
       OR c.account_status <> 'active' THEN RAISE EXCEPTION 'existing_offer_review_required'; END IF;
    RETURN jsonb_build_object('ok',true,'already_active',true,'expires_at',m.founder_end);
  END IF;
  v_end := v_start + interval '12 months';
  SELECT coalesce(array_agg(id),'{}'::uuid[]) INTO v_tasks FROM public.growth_tasks
    WHERE payload->>'contractor_id'=c.id::text;

  -- An authenticated administrator records the actual registry review, not payment evidence.
  UPDATE public.contractors SET rbq_number=p_rbq_number, license_number=p_rbq_number,
    legal_name=trim(p_legal_name), rbq_compliance_status='verified',
    rbq_verified_at=v_start, rbq_last_check=v_start, verification_status='verified',
    admin_verified=true, verified_at=v_start, reviewed_by=v_actor, reviewed_at=v_start,
    verification_notes=concat_ws(E'\n',verification_notes,p_reason,p_source_url),
    is_published=true, is_discoverable=true, account_status='active', activation_status='active',
    is_accepting_appointments=true, booking_enabled=true,
    admin_note=concat_ws(E'\n',admin_note,'12 mois offerts — aucun paiement. ' || p_reason)
    WHERE id=c.id;

  -- Keep the activation-triggered growth task for review; this action never authorizes outreach.
  UPDATE public.growth_tasks SET status='waiting_review'
    WHERE payload->>'contractor_id'=c.id::text AND type='expansion' AND status='queued'
      AND NOT (id=ANY(v_tasks));

  INSERT INTO public.contractor_credentials
    (contractor_id,credential_type,credential_value,issuer,verification_status,
     verification_state,credential_status,verified_by,verified_at,source_url,
     source_last_verified_at,data_source,review_notes)
    VALUES(c.id,'rbq',p_rbq_number,'Régie du bâtiment du Québec','verified','VERIFIED',
      'ACTIVE',v_actor,v_start,p_source_url,v_start,'admin_registry_review',p_reason);

  INSERT INTO public.founder_memberships
    (contractor_id,user_id,business_name,email,phone,city,category_slug,status,
     founder_start,founder_end,source,offer_code,attribution)
    VALUES(c.id,c.user_id,c.business_name,c.email,c.phone,v_city,v_offer_category,'founder_activated',
      v_start,v_end,'admin_reviewed_free_year','free_year_local_service',
      jsonb_build_object('admin_approved_by',v_actor,'reason',p_reason,'automatic_renewal',false,
        'service_category_slug',v_category))
    RETURNING * INTO m;
  INSERT INTO public.admin_activation_overrides
    (contractor_id,override_type,override_value,reason,starts_at,ends_at,created_by_admin_id)
    VALUES(c.id,'full_discount',100,p_reason,v_start,v_end,v_actor);
  INSERT INTO public.contractor_entitlements
    (contractor_id,can_receive_appointments,can_be_matched,public_profile_enabled,valid_until)
    VALUES(c.id,true,true,true,v_end)
    ON CONFLICT(contractor_id) DO UPDATE SET can_receive_appointments=true,can_be_matched=true,
      public_profile_enabled=true,valid_until=v_end,updated_at=now();
  INSERT INTO public.contractor_matching_status(contractor_id,is_eligible,eligibility_reason,accepting_new_projects)
    VALUES(c.id,true,'Offre gratuite approuvée; licence contrôlée par administrateur',true)
    ON CONFLICT(contractor_id) DO UPDATE SET is_eligible=true,
      eligibility_reason=EXCLUDED.eligibility_reason,accepting_new_projects=true,last_evaluated_at=now();
  INSERT INTO public.admin_activation_events(contractor_id,admin_user_id,event_type,event_payload_json)
    VALUES(c.id,v_actor,'free_year_activated',jsonb_build_object('membership_id',m.id,
      'expires_at',v_end,'amount_paid_cents',0,'source_url',p_source_url));
  RETURN jsonb_build_object('ok',true,'membership_id',m.id,'expires_at',v_end);
END $function$;
