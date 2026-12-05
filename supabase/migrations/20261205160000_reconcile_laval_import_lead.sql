
-- Reconcile manual Laval painting imports with the EXISTING canonical prospect
-- and lead pipeline. Discovery is not consent. Never approve evidence or send.
-- This function is service-only, and never overwrites an existing CRM record.
CREATE OR REPLACE FUNCTION public.reconcile_laval_import_lead(p_verified_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v public.verified_contractor_prospects%ROWTYPE;
  p public.contractor_prospects%ROWTYPE;
  l public.contractor_leads%ROWTYPE;
  e text; n text; c text; d text; u text;
  p_ids uuid[]; l_ids uuid[]; lead_id uuid; prospect_id uuid;
BEGIN
  SELECT * INTO v FROM public.verified_contractor_prospects WHERE id=p_verified_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status','prospect_not_found'); END IF;
  IF v.source IS DISTINCT FROM 'manual' OR v.source_urls->>'segment' IS DISTINCT FROM 'laval_peintres' THEN
    RETURN jsonb_build_object('status','outside_scope');
  END IF;
  e := lower(btrim(v.email));
  n := lower(btrim(v.business_name));
  c := lower(btrim(v.city));
  u := v.source_urls->>'public_source_url';
  d := lower(regexp_replace(regexp_replace(coalesce(v.website_url,''),'^https?://(www\\.)?','','i'),'[/#?].*$',''));
  IF coalesce(e,'') !~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$'
      OR coalesce(n,'')='' OR coalesce(c,'')='' OR coalesce(u,'') !~ '^https://'
      OR coalesce(d,'')='' THEN
    RETURN jsonb_build_object('status','missing_identity_or_source');
  END IF;
  IF coalesce(v.outreach_status,'') <> 'none' OR v.email_sent_at IS NOT NULL
      OR v.outreach_sent_at IS NOT NULL OR v.last_attempt_at IS NOT NULL
      OR v.rejection_reason_code IS NOT NULL THEN
    RETURN jsonb_build_object('status','history_or_rejection');
  END IF;

  -- Keep matching and insertion in one transaction. Serialize the short
  -- reconciliation against other writes to the two canonical tables.
  LOCK TABLE public.contractor_prospects, public.contractor_leads IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM public.outreach_suppressions s
      WHERE lower(btrim(s.contact_value))=e
         OR (v.phone_e164 IS NOT NULL AND
           right(regexp_replace(s.contact_value,'\\D','','g'),10)=right(regexp_replace(v.phone_e164,'\\D','','g'),10)))
     OR EXISTS (SELECT 1 FROM public.contractor_outreach_logs o
      WHERE lower(btrim(o.to_address))=e
         OR (v.phone_e164 IS NOT NULL AND
           right(regexp_replace(o.to_address,'\\D','','g'),10)=right(regexp_replace(v.phone_e164,'\\D','','g'),10)))
     OR EXISTS (SELECT 1 FROM public.verified_contractor_prospects x WHERE x.id<>v.id AND
       (lower(btrim(x.email))=e OR (v.phone_e164 IS NOT NULL AND x.phone_e164=v.phone_e164)
        OR (lower(btrim(x.business_name))=n AND lower(btrim(x.city))=c)
        OR (v.google_place_id IS NOT NULL AND x.google_place_id=v.google_place_id)
        OR lower(regexp_replace(regexp_replace(coalesce(x.website_url,''),'^https?://(www\\.)?','','i'),'[/#?].*$',''))=d)) THEN
    RETURN jsonb_build_object('status','suppression_history_or_duplicate');
  END IF;

  SELECT array_agg(x.id) INTO p_ids FROM public.contractor_prospects x
   WHERE (x.source_key='manual_laval_reconciliation' AND x.source_record_id=v.id::text)
      OR lower(btrim(x.email))=e OR (v.phone_e164 IS NOT NULL AND x.phone_e164=v.phone_e164)
      OR (lower(btrim(x.business_name))=n AND lower(btrim(x.city))=c)
      OR (v.google_place_id IS NOT NULL AND x.google_place_id=v.google_place_id)
      OR lower(regexp_replace(regexp_replace(coalesce(x.website_url,''),'^https?://(www\\.)?','','i'),'[/#?].*$',''))=d;
  SELECT array_agg(x.id) INTO l_ids FROM public.contractor_leads x
   WHERE x.source_prospect_id=ANY(coalesce(p_ids,ARRAY[]::uuid[]))
      OR lower(btrim(x.email))=e OR (v.phone_e164 IS NOT NULL AND x.phone_e164=v.phone_e164)
      OR (lower(btrim(coalesce(x.company_name,x.business_name)))=n AND lower(btrim(x.city))=c)
      OR lower(regexp_replace(regexp_replace(coalesce(x.website_url,''),'^https?://(www\\.)?','','i'),'[/#?].*$',''))=d;
  IF coalesce(cardinality(p_ids),0)>1 OR coalesce(cardinality(l_ids),0)>1 THEN
    RETURN jsonb_build_object('status','ambiguous_duplicate');
  END IF;
  IF cardinality(p_ids)=1 THEN
    SELECT * INTO p FROM public.contractor_prospects WHERE id=p_ids[1];
    IF lower(btrim(p.email)) IS DISTINCT FROM e OR lower(btrim(p.business_name)) IS DISTINCT FROM n
       OR lower(btrim(p.city)) IS DISTINCT FROM c OR p.do_not_contact IS DISTINCT FROM false
       OR p.suppression_reason IS NOT NULL OR p.blocked_reason IS NOT NULL OR p.rejection_reason IS NOT NULL
       OR p.dedupe_matched_id IS NOT NULL THEN
      RETURN jsonb_build_object('status','canonical_prospect_conflict');
    END IF;
    prospect_id:=p.id;
  END IF;
  IF cardinality(l_ids)=1 THEN
    SELECT * INTO l FROM public.contractor_leads WHERE id=l_ids[1];
    IF lower(btrim(l.email)) IS DISTINCT FROM e
      OR lower(btrim(coalesce(l.company_name,l.business_name))) IS DISTINCT FROM n
      OR lower(btrim(l.city)) IS DISTINCT FROM c
      OR (prospect_id IS NOT NULL AND l.source_prospect_id IS NOT NULL AND l.source_prospect_id<>prospect_id) THEN
      RETURN jsonb_build_object('status','canonical_lead_conflict');
    END IF;
    -- Existing history and exclusions stay authoritative; no update.
    RETURN jsonb_build_object('status','existing_lead','contractor_lead_id',l.id);
  END IF;

  IF prospect_id IS NULL THEN
    INSERT INTO public.contractor_prospects
      (business_name, city, trade, category_slug, website_url, email, phone, phone_e164,
       source, source_key, source_record_id, source_url, raw_data,
       rbq_verified, needs_review, outreach_eligible, qualification_status)
    VALUES (v.business_name,v.city,v.category,v.service_category_slug,v.website_url,e,v.phone_e164,v.phone_e164,
       'manual','manual_laval_reconciliation',v.id::text,u,
       jsonb_build_object('verified_prospect_id',v.id,'source_url',u),
       false,true,false,'pending')
    RETURNING id INTO prospect_id;
  END IF;
  -- Source FK references contractor_prospects, NEVER the verified pool.
  -- These are pending qualification records, not approved send targets.
  INSERT INTO public.contractor_leads
    (source_prospect_id, company_name, business_name, city, trade, category_primary, website_url,
     email, phone, phone_e164, phone_validation_status, sms_eligible, sms_disabled,
     email_fallback_enabled, compliance_review_required, compliance_review_reason, metadata_json)
  VALUES (prospect_id,v.business_name,v.business_name,v.city,v.category,v.category,v.website_url,
     e,v.phone_e164,v.phone_e164,'unverified',false,true,false,true,
     'manual_import_requires_individual_evidence',
     jsonb_build_object('verified_prospect_id',v.id,'source_url',u))
  RETURNING id INTO lead_id;
  RETURN jsonb_build_object('status','pending_qualification','contractor_lead_id',lead_id,'contractor_prospect_id',prospect_id);
END;
$$;
REVOKE ALL ON FUNCTION public.reconcile_laval_import_lead(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_laval_import_lead(uuid) TO service_role;

-- No automatic backfill or outreach at migration time. The importer calls
-- this scoped function on both new and duplicate rows, returning canonical IDs.
