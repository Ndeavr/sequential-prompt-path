DO $guard$
BEGIN
  IF md5(pg_get_functiondef('public.claim_outreach_email(text,text,text)'::regprocedure)) <> '77ed86870546adbd2d4227b3c500a6c0'
     OR md5(pg_get_functiondef('public.reserve_outreach_sms_slot(text,uuid,text)'::regprocedure)) <> '1dc2515ace83ead486a6dcdc34d1ac38' THEN
    RAISE EXCEPTION 'outreach_definition_changed_revalidate_before_write';
  END IF;
  IF EXISTS (SELECT 1 FROM public.outreach_email_claims WHERE status='sending') THEN
    RAISE EXCEPTION 'outreach_inflight_revalidate_before_write';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.system_flags WHERE key='OUTREACH_ENABLED' AND value='false') THEN
    RAISE EXCEPTION 'historical_sms_pause_required';
  END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.claim_outreach_email(p_key text, p_recipient text, p_campaign text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r public.outreach_email_claims%ROWTYPE; v_email text := lower(trim(p_recipient)); v_day_count int;
BEGIN
  IF p_key IS NULL OR v_email IS NULL OR v_email = '' OR p_campaign IS NULL THEN RETURN 'invalid'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('outreach_email:' || v_email));
  PERFORM pg_advisory_xact_lock(hashtext('outreach_email_daily_cap'));
  PERFORM pg_advisory_xact_lock(hashtext('outreach_sms_daily_cap'));
  SELECT (SELECT count(*) FROM public.outreach_email_claims
          WHERE (created_at AT TIME ZONE 'America/Toronto')::date = (now() AT TIME ZONE 'America/Toronto')::date
             OR (updated_at AT TIME ZONE 'America/Toronto')::date = (now() AT TIME ZONE 'America/Toronto')::date
             OR status = 'sending')
       + (SELECT count(*) FROM public.outreach_daily_sms_reservations
          WHERE day_local = (now() AT TIME ZONE 'America/Toronto')::date) INTO v_day_count;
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
  INSERT INTO public.outreach_email_claims (idempotency_key, recipient_email, campaign) VALUES (p_key, v_email, p_campaign);
  RETURN 'claimed';
END $function$;
CREATE OR REPLACE FUNCTION public.reserve_outreach_sms_slot(p_dedupe_key text, p_prospect_id uuid DEFAULT NULL::uuid, p_lane text DEFAULT 'paid'::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_day date := (now() AT TIME ZONE 'America/Toronto')::date;
  v_lane text := CASE WHEN p_lane = 'free' THEN 'free' ELSE 'paid' END;
  v_cap int; v_free_cap int; v_lane_cap int; v_used int; v_lane_used int;
BEGIN
  v_cap := NULL; v_lane_cap := NULL;
  PERFORM pg_advisory_xact_lock(hashtext('outreach_sms_daily_cap'));
  IF EXISTS (SELECT 1 FROM outreach_daily_sms_reservations WHERE day_local = v_day AND dedupe_key = p_dedupe_key) THEN
    RETURN jsonb_build_object('granted', false, 'reason', 'already_reserved_today', 'cap', v_cap, 'lane', v_lane);
  END IF;
  SELECT count(*), count(*) FILTER (WHERE lane = v_lane) INTO v_used, v_lane_used FROM outreach_daily_sms_reservations WHERE day_local = v_day;
  SELECT v_used + count(*) INTO v_used FROM public.outreach_email_claims
    WHERE (created_at AT TIME ZONE 'America/Toronto')::date = v_day
       OR (updated_at AT TIME ZONE 'America/Toronto')::date = v_day
       OR status = 'sending';
  INSERT INTO outreach_daily_sms_reservations(day_local, dedupe_key, prospect_id, lane) VALUES (v_day, p_dedupe_key, p_prospect_id, v_lane);
  RETURN jsonb_build_object('granted', true, 'cap', v_cap, 'used', v_used + 1, 'lane', v_lane, 'lane_cap', v_lane_cap, 'lane_used', v_lane_used + 1);
END $function$;