DO $g$ BEGIN IF md5(pg_get_functiondef('public.guard_outreach_new_company()'::regprocedure)) <> '220d7792106a3e8098839a459102a470' THEN RAISE EXCEPTION 'outreach_guard_changed_revalidate'; END IF; END $g$;
CREATE OR REPLACE FUNCTION public.guard_outreach_new_company()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $f$
DECLARE ch text; dest text; pid uuid; today date:=(now() AT TIME ZONE 'America/Toronto')::date; used integer; ceiling integer; prior_email boolean; prior_sms boolean; testkey text;
BEGIN
 ch:=CASE WHEN TG_TABLE_NAME='outreach_email_claims' THEN 'email' ELSE 'sms' END;
 IF ch='email' THEN dest:=NEW.recipient_email; pid:=NULL; ELSE dest:=NEW.dedupe_key; pid:=NEW.prospect_id; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('outreach_new_company_daily'));
 NEW.company_key:=public.outreach_company_identity(ch,dest,pid);
 IF NEW.company_key IS NULL THEN RAISE EXCEPTION 'company_identity_unresolved'; END IF;
 IF EXISTS(SELECT 1 FROM public.contractor_prospects p WHERE
 (('anchor:'||p.id::text)=NEW.company_key OR ('domain:'||regexp_replace(lower(trim(p.normalized_domain)),'^www\.',''))=NEW.company_key)
 AND (p.do_not_contact IS TRUE OR p.suppression_reason IS NOT NULL)) THEN RAISE EXCEPTION 'company_suppressed'; END IF;
 IF EXISTS(SELECT 1 FROM public.contractor_prospects p JOIN public.contractor_leads l
 ON l.source_prospect_id=p.id OR l.metadata_json->>'verified_prospect_id'=p.source_record_id OR lower(trim(l.email))=lower(trim(p.email))
 WHERE (('anchor:'||p.id::text)=NEW.company_key OR ('domain:'||regexp_replace(lower(trim(p.normalized_domain)),'^www\.',''))=NEW.company_key)
 AND (l.do_not_contact IS TRUE OR l.unsubscribed_at IS NOT NULL
 OR (NEW.contact_kind='first_contact' AND (l.last_sms_at IS NOT NULL OR l.last_email_at IS NOT NULL OR l.last_contacted_at IS NOT NULL OR l.personal_sms_sent_at IS NOT NULL)))) THEN RAISE EXCEPTION 'company_history_blocked'; END IF;
 SELECT EXISTS(SELECT 1 FROM public.outreach_email_claims WHERE company_key=NEW.company_key),
 EXISTS(SELECT 1 FROM public.outreach_daily_sms_reservations WHERE company_key=NEW.company_key) INTO prior_email,prior_sms;
 IF NEW.contact_kind='followup' THEN
  IF (ch='email' AND NOT prior_email) OR (ch='sms' AND NOT prior_sms) THEN RAISE EXCEPTION 'followup_without_channel_history'; END IF;
 ELSE
  IF NEW.contact_kind <> 'first_contact' THEN RAISE EXCEPTION 'invalid_contact_kind'; END IF;
  IF prior_email OR prior_sms THEN RAISE EXCEPTION 'company_already_contacted'; END IF;
  SELECT new_company_daily_limit INTO ceiling FROM public.outreach_settings WHERE id=true;
  IF ceiling IS NULL OR ceiling<0 OR ceiling>100 THEN RAISE EXCEPTION 'new_company_limit_invalid'; END IF;
  SELECT count(DISTINCT k) INTO used FROM (
   SELECT company_key AS k FROM public.outreach_email_claims WHERE contact_kind='first_contact' AND (created_at AT TIME ZONE 'America/Toronto')::date=today
   UNION ALL SELECT company_key FROM public.outreach_daily_sms_reservations WHERE contact_kind='first_contact' AND day_local=today
  ) s;
  IF used>=ceiling THEN RAISE EXCEPTION 'daily_new_company_cap_reached'; END IF;
 END IF;
 SELECT coalesce(nullif(p.category_slug,''),nullif(p.trade,''),'unknown') INTO NEW.trade_slug
 FROM public.contractor_prospects p WHERE ('anchor:'||p.id::text)=NEW.company_key OR ('domain:'||regexp_replace(lower(trim(p.normalized_domain)),'^www\.',''))=NEW.company_key ORDER BY p.id LIMIT 1;
 NEW.trade_slug:=coalesce(NEW.trade_slug,'unknown');
 testkey:='acquisition-preview-v1:'||ch||':'||NEW.trade_slug;
 IF ch='sms' THEN NEW.ab_variant:=NULL; RETURN NEW; END IF;
 IF NEW.campaign<>'entry350-hiver-2026' THEN NEW.ab_variant:=NULL; RETURN NEW; END IF;
 NEW.ab_variant:=public.outreach_ab_bucket(NEW.company_key,ch,NEW.trade_slug);
 IF NOT EXISTS(SELECT 1 FROM public.ab_test_assignments WHERE test_key=testkey AND visitor_id=md5(NEW.company_key)) THEN
 INSERT INTO public.ab_test_assignments(test_key,bucket,visitor_id,path) VALUES(testkey,NEW.ab_variant,md5(NEW.company_key),'outreach'); END IF;
 RETURN NEW;
END $f$;
