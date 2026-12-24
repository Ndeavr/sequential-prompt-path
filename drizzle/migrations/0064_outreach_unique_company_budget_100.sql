DO $guard$
BEGIN
 IF md5(pg_get_functiondef('public.claim_outreach_email(text,text,text)'::regprocedure)) <> '43ba59fc1b36c684bbe6bdb931f41d10'
 OR md5(pg_get_functiondef('public.reserve_outreach_sms_slot(text,uuid,text)'::regprocedure)) <> 'e402b7217c95af79989508b750e627db' THEN RAISE EXCEPTION 'outreach_definition_changed_revalidate'; END IF;
 IF EXISTS (SELECT 1 FROM public.outreach_email_claims WHERE status='sending') THEN RAISE EXCEPTION 'outreach_inflight_revalidate'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.system_flags WHERE key='OUTREACH_ENABLED' AND value='false') THEN RAISE EXCEPTION 'historical_sms_pause_required'; END IF;
END $guard$;
ALTER TABLE public.outreach_settings ADD COLUMN new_company_daily_limit integer NOT NULL DEFAULT 100;
COMMENT ON COLUMN public.outreach_settings.new_company_daily_limit IS 'Combined new-company email+SMS ceiling per America/Toronto day; follow-ups excluded. Provider and compliance gates still apply.';
COMMENT ON COLUMN public.outreach_settings.email_daily_limit IS 'Legacy setting: canonical new-company reservations use new_company_daily_limit, not a per-channel ceiling.';
COMMENT ON COLUMN public.outreach_settings.sms_daily_limit IS 'Legacy setting: canonical new-company reservations use new_company_daily_limit, not a per-channel ceiling.';
ALTER TABLE public.outreach_email_claims ADD COLUMN company_key text, ADD COLUMN contact_kind text NOT NULL DEFAULT 'first_contact', ADD COLUMN ab_variant text, ADD COLUMN trade_slug text;
ALTER TABLE public.outreach_daily_sms_reservations ADD COLUMN company_key text, ADD COLUMN contact_kind text NOT NULL DEFAULT 'first_contact', ADD COLUMN ab_variant text, ADD COLUMN trade_slug text;
-- Resolve identity only from the existing CRM bridge, never from a browser-supplied company key.
CREATE OR REPLACE FUNCTION public.outreach_company_identity(p_channel text, p_destination text, p_id uuid DEFAULT NULL)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $f$
 WITH anchors AS (
 SELECT p.id,p.normalized_domain FROM public.contractor_prospects p
 WHERE p.id=p_id OR p.source_record_id=p_id::text
 OR (p_channel='email' AND lower(trim(p.email))=lower(trim(p_destination)))
 OR (p_channel='sms' AND length(regexp_replace(p_destination,'[^0-9]','','g'))>=10 AND right(regexp_replace(coalesce(p.phone_e164,p.phone,''),'[^0-9]','','g'),10)=right(regexp_replace(p_destination,'[^0-9]','','g'),10))
 UNION
 SELECT p.id,p.normalized_domain FROM public.contractor_leads l JOIN public.contractor_prospects p
 ON p.id=l.source_prospect_id OR p.source_record_id=l.metadata_json->>'verified_prospect_id'
 WHERE l.id=p_id OR l.metadata_json->>'verified_prospect_id'=p_id::text
 OR (p_channel='email' AND lower(trim(l.email))=lower(trim(p_destination)))
 OR (p_channel='sms' AND length(regexp_replace(p_destination,'[^0-9]','','g'))>=10 AND right(regexp_replace(coalesce(l.phone_e164,l.phone,''),'[^0-9]','','g'),10)=right(regexp_replace(p_destination,'[^0-9]','','g'),10))
 ), normalized AS (SELECT id,nullif(regexp_replace(lower(trim(normalized_domain)),'^www\.',''),'') AS domain FROM anchors)
 SELECT CASE WHEN count(DISTINCT domain)>1 THEN NULL
 WHEN count(DISTINCT domain)=1 THEN 'domain:'||min(domain)
 WHEN count(DISTINCT id)=1 THEN 'anchor:'||min(id::text) ELSE NULL END FROM normalized;
$f$;
REVOKE ALL ON FUNCTION public.outreach_company_identity(text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.outreach_company_identity(text,text,uuid) TO service_role;
-- Historical reservations remain intact, including unresolved records (conservative counting).
UPDATE public.outreach_email_claims SET company_key=coalesce(public.outreach_company_identity('email',recipient_email), 'email:'||lower(trim(recipient_email)));
UPDATE public.outreach_daily_sms_reservations SET company_key=coalesce(public.outreach_company_identity('sms',dedupe_key,prospect_id),'phone:'||right(regexp_replace(dedupe_key,'[^0-9]','','g'),10));
CREATE INDEX outreach_email_company_day_idx ON public.outreach_email_claims(company_key,created_at);
CREATE INDEX outreach_sms_company_day_idx ON public.outreach_daily_sms_reservations(company_key,day_local);
CREATE OR REPLACE FUNCTION public.outreach_ab_bucket(p_company text,p_channel text,p_trade text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $f$
 SELECT CASE WHEN (('x'||substr(md5('acquisition-preview-v1:'||p_channel||':'||p_trade||':'||p_company),1,8))::bit(32)::bigint % 2)=0 THEN 'A' ELSE 'B' END;
$f$;
REVOKE ALL ON FUNCTION public.outreach_ab_bucket(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.outreach_ab_bucket(text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.guard_outreach_new_company()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $f$
DECLARE ch text; dest text; pid uuid; today date:=(now() AT TIME ZONE 'America/Toronto')::date; used integer; ceiling integer; prior_email boolean; prior_sms boolean; testkey text;
BEGIN
 ch:=CASE WHEN TG_TABLE_NAME='outreach_email_claims' THEN 'email' ELSE 'sms' END;
 IF ch='email' THEN dest:=NEW.recipient_email; pid:=NULL; ELSE dest:=NEW.dedupe_key; pid:=NEW.prospect_id; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('outreach_new_company_daily'));
 NEW.company_key:=public.outreach_company_identity(ch,dest,pid);
 IF NEW.company_key IS NULL THEN RAISE EXCEPTION 'company_identity_unresolved'; END IF;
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
 -- Reserve the experiment for the paid-email preview actually returned by the gateway.
 -- SMS and free-offer messages are not falsely labelled as having received this copy.
 IF ch='sms' THEN NEW.ab_variant:=NULL; RETURN NEW; END IF;
 IF NEW.campaign<>'entry350-hiver-2026' THEN NEW.ab_variant:=NULL; RETURN NEW; END IF;
 NEW.ab_variant:=public.outreach_ab_bucket(NEW.company_key,ch,NEW.trade_slug);
 IF NOT EXISTS(SELECT 1 FROM public.ab_test_assignments WHERE test_key=testkey AND visitor_id=md5(NEW.company_key)) THEN
 INSERT INTO public.ab_test_assignments(test_key,bucket,visitor_id,path) VALUES(testkey,NEW.ab_variant,md5(NEW.company_key),'outreach'); END IF;
 RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.guard_outreach_new_company() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER outreach_email_new_company_guard BEFORE INSERT ON public.outreach_email_claims FOR EACH ROW EXECUTE FUNCTION public.guard_outreach_new_company();
CREATE TRIGGER outreach_sms_new_company_guard BEFORE INSERT ON public.outreach_daily_sms_reservations FOR EACH ROW EXECUTE FUNCTION public.guard_outreach_new_company();

CREATE OR REPLACE FUNCTION public.claim_outreach_email(p_key text, p_recipient text, p_campaign text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.outreach_email_claims%ROWTYPE; v_email text := lower(trim(p_recipient));
BEGIN
  IF p_key IS NULL OR v_email IS NULL OR v_email = '' OR p_campaign IS NULL THEN RETURN 'invalid'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('outreach_email:' || v_email));
  PERFORM pg_advisory_xact_lock(hashtext('outreach_email_daily_cap'));
  PERFORM pg_advisory_xact_lock(hashtext('outreach_sms_daily_cap'));
  SELECT * INTO r FROM public.outreach_email_claims WHERE idempotency_key = p_key FOR UPDATE;
  IF FOUND THEN
    IF r.recipient_email IS DISTINCT FROM v_email OR r.campaign IS DISTINCT FROM p_campaign THEN RETURN 'invalid'; END IF;
    IF r.status = 'sent' THEN RETURN 'duplicate_sent'; END IF;
    IF r.status = 'sending' THEN RETURN 'duplicate_in_flight'; END IF;
    IF r.status = 'failed_final' OR r.attempts >= 3 THEN RETURN 'retry_exhausted'; END IF;
    IF r.updated_at > now() - interval '30 minutes' THEN RETURN 'retry_too_soon'; END IF;
    UPDATE public.outreach_email_claims SET status='sending', attempts=attempts+1, updated_at=now() WHERE idempotency_key=p_key;
    RETURN 'claimed_retry';
  END IF;
  IF EXISTS (SELECT 1 FROM public.outreach_email_claims WHERE recipient_email=v_email AND status IN ('sent','sending') AND created_at > now() - interval '7 days') THEN
    RETURN 'recipient_cooldown';
  END IF;
  INSERT INTO public.outreach_email_claims (idempotency_key, recipient_email, campaign,contact_kind)
  VALUES (p_key, v_email, p_campaign,CASE WHEN EXISTS (
    SELECT 1 FROM public.outreach_email_claims WHERE recipient_email=v_email AND campaign=p_campaign AND status='sent' AND created_at<=now()-interval '7 days'
  ) THEN 'followup' ELSE 'first_contact' END);
  RETURN 'claimed';
EXCEPTION WHEN raise_exception THEN RETURN SQLERRM;
END $function$;
CREATE OR REPLACE FUNCTION public.reserve_outreach_sms_slot(p_dedupe_key text, p_prospect_id uuid DEFAULT NULL::uuid, p_lane text DEFAULT 'paid'::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_day date := (now() AT TIME ZONE 'America/Toronto')::date;
  v_lane text := CASE WHEN p_lane IN ('free','followup_free') THEN 'free' ELSE 'paid' END;
  v_cap int; v_free_cap int; v_lane_cap int; v_used int; v_lane_used int;
BEGIN
  v_cap := 100; v_lane_cap := NULL;
  PERFORM pg_advisory_xact_lock(hashtext('outreach_sms_daily_cap'));
  IF EXISTS (SELECT 1 FROM outreach_daily_sms_reservations WHERE day_local = v_day AND dedupe_key = p_dedupe_key) THEN
    RETURN jsonb_build_object('granted', false, 'reason', 'already_reserved_today', 'cap', v_cap, 'lane', v_lane);
  END IF;
  SELECT count(*), count(*) FILTER (WHERE lane = v_lane) INTO v_used, v_lane_used FROM outreach_daily_sms_reservations WHERE day_local = v_day;
  INSERT INTO outreach_daily_sms_reservations(day_local, dedupe_key, prospect_id, lane,contact_kind) VALUES (v_day, p_dedupe_key, p_prospect_id, v_lane, CASE WHEN p_lane IN ('followup','followup_paid','followup_free') THEN 'followup' ELSE 'first_contact' END);
  v_used := (public.outreach_budget_snapshot()->>'used')::int;
  RETURN jsonb_build_object('granted', true, 'cap', v_cap, 'used', v_used, 'lane', v_lane, 'lane_cap', v_lane_cap, 'lane_used', v_lane_used + 1);
EXCEPTION WHEN raise_exception THEN RETURN jsonb_build_object('granted',false,'reason',SQLERRM,'cap',100);
END $function$;
CREATE OR REPLACE FUNCTION public.outreach_budget_snapshot()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $f$
 WITH day AS (SELECT (now() AT TIME ZONE 'America/Toronto')::date AS d), entries AS (
 SELECT company_key,contact_kind,'email' AS channel FROM public.outreach_email_claims,day WHERE (created_at AT TIME ZONE 'America/Toronto')::date=day.d
 UNION ALL SELECT company_key,contact_kind,'sms' FROM public.outreach_daily_sms_reservations,day WHERE day_local=day.d
 ), counts AS (SELECT count(DISTINCT company_key) FILTER(WHERE contact_kind='first_contact') AS used,
 count(DISTINCT company_key) FILTER(WHERE contact_kind='first_contact' AND channel='email') AS em,
 count(DISTINCT company_key) FILTER(WHERE contact_kind='first_contact' AND channel='sms') AS sm,
 count(*) FILTER(WHERE contact_kind='followup') AS followups FROM entries)
 SELECT jsonb_build_object('day_local',day.d,'cap',s.new_company_daily_limit,'target',100,'monthly_cap',NULL,'used',c.used,'used_email',c.em,'used_sms',c.sm,'remaining',greatest(0,s.new_company_daily_limit-c.used),'followups',c.followups,'limit_policy','unique_new_companies_provider_and_compliance','provider_limits_verified',false)
 FROM counts c CROSS JOIN day CROSS JOIN public.outreach_settings s WHERE s.id=true;
$f$;
REVOKE ALL ON FUNCTION public.outreach_budget_snapshot() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.outreach_budget_snapshot() TO service_role;
-- Attach experiment context to real recorded events; never synthesize success.
CREATE OR REPLACE FUNCTION public.outreach_experiment_context(p_lead uuid,p_prospect uuid,p_contractor uuid,p_user uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $f$
 WITH candidates AS (
 SELECT DISTINCT public.outreach_company_identity('email',l.email,l.id) AS company_key FROM public.contractor_leads l
 WHERE l.id=p_lead OR l.source_prospect_id=p_prospect OR l.metadata_json->>'verified_prospect_id'=p_prospect::text OR l.contractor_id=p_contractor
 OR EXISTS(SELECT 1 FROM public.contractors c WHERE c.user_id=p_user AND (c.id=l.contractor_id OR lower(trim(c.email))=lower(trim(l.email))))
 ), identity AS (SELECT min(company_key) AS k FROM candidates HAVING count(DISTINCT company_key)=1), touches AS (
 SELECT e.ab_variant,e.trade_slug,'email' AS channel,e.created_at FROM public.outreach_email_claims e,identity WHERE e.company_key=identity.k AND e.status='sent' AND e.ab_variant IS NOT NULL
 UNION ALL SELECT s.ab_variant,s.trade_slug,'sms',s.created_at FROM public.outreach_daily_sms_reservations s,identity WHERE s.company_key=identity.k AND s.ab_variant IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.sms_events_v2 ev WHERE ev.twilio_sid IS NOT NULL AND ev.status IN ('sent','delivered') AND right(regexp_replace(ev.normalized_phone,'[^0-9]','','g'),10)=right(regexp_replace(s.dedupe_key,'[^0-9]','','g'),10) AND ev.created_at>=s.created_at AND ev.created_at<s.created_at+interval '1 day')
 ) SELECT jsonb_build_object('outreach_experiment','acquisition-preview-v1','outreach_variant',ab_variant,'outreach_channel',channel,'outreach_trade',trade_slug) FROM touches ORDER BY created_at LIMIT 1;
$f$;
REVOKE ALL ON FUNCTION public.outreach_experiment_context(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.outreach_experiment_context(uuid,uuid,uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.attach_outreach_experiment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $f$
DECLARE ctx jsonb;
BEGIN
 IF TG_TABLE_NAME='outreach_replies' THEN
 ctx:=public.outreach_experiment_context(NEW.lead_id,NULL,NULL);
 ELSE ctx:=public.outreach_experiment_context(NEW.lead_id,NEW.prospect_id,NEW.contractor_id,NEW.user_id);
 END IF;
 IF ctx IS NOT NULL THEN NEW.metadata:=coalesce(NEW.metadata,'{}'::jsonb)||ctx; END IF;
 RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.attach_outreach_experiment() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER outreach_reply_experiment BEFORE INSERT ON public.outreach_replies FOR EACH ROW EXECUTE FUNCTION public.attach_outreach_experiment();
CREATE TRIGGER outreach_pipeline_experiment BEFORE INSERT ON public.pipeline_engagement_events FOR EACH ROW EXECUTE FUNCTION public.attach_outreach_experiment();
CREATE OR REPLACE FUNCTION public.record_outreach_live_activation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $f$
DECLARE ctx jsonb;
BEGIN
 IF NEW.action='entry_activation_350_paid' AND NEW.source='stripe_webhook' AND NEW.metadata->>'livemode'='true'
 AND nullif(NEW.metadata->>'stripe_session_id','') IS NOT NULL THEN
 ctx:=public.outreach_experiment_context(NULL,NULL,NEW.contractor_id);
 IF ctx IS NOT NULL THEN
 PERFORM public.record_engagement_event(_event_type:='outreach_activation_paid_live',_channel:=ctx->>'outreach_channel',_status:='paid',_provider:='stripe',_contractor_id:=NEW.contractor_id,_source_table:='contractor_activation_ledger',_source_row_id:=NEW.id::text,_metadata:=ctx||jsonb_build_object('livemode',true),_idempotency_key:='outreach_live_activation:'||(NEW.metadata->>'stripe_session_id'));
 END IF;
 END IF;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'outreach_activation_tracking_failed:%',SQLSTATE;
 RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.record_outreach_live_activation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER outreach_paid_live_experiment AFTER INSERT ON public.contractor_activation_ledger FOR EACH ROW EXECUTE FUNCTION public.record_outreach_live_activation();
