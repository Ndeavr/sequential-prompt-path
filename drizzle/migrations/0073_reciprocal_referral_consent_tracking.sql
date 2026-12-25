-- Référencement réciproque : consentement du propriétaire, suivi et crédit interne non monétaire.
-- Réutilise public.contractor_lead_referrals (statuts, RLS et trigger de révision inchangés).
-- Aucune donnée préexistante n'est modifiée. Écritures uniquement par public.reciprocal_referral.

CREATE TABLE public.contractor_lead_referral_cases (
  referral_id uuid PRIMARY KEY REFERENCES public.contractor_lead_referrals(id) ON DELETE CASCADE,
  stage text NOT NULL DEFAULT 'pending'
    CHECK (stage IN ('pending','consented','declined','withdrawn','booked','signed','lost','cancelled')),
  owner_user_id uuid,
  consent_version text,
  decided_at timestamptz,
  appointment_id uuid UNIQUE REFERENCES public.appointments(id) ON DELETE RESTRICT,
  booked_at timestamptz,
  booked_by uuid,
  contract_reference text,
  signed_at timestamptz,
  signed_by uuid,
  closed_at timestamptz,
  closed_by uuid,
  credit_granted_at timestamptz,
  credit_granted_by uuid,
  credit_withdrawn_at timestamptz,
  credit_withdrawn_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX contractor_lead_referral_cases_contract_ref
  ON public.contractor_lead_referral_cases (lower(contract_reference)) WHERE contract_reference IS NOT NULL;
CREATE INDEX contractor_lead_referral_cases_owner
  ON public.contractor_lead_referral_cases (owner_user_id) WHERE owner_user_id IS NOT NULL;

CREATE TABLE public.contractor_lead_referral_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id uuid NOT NULL REFERENCES public.contractor_lead_referrals(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('consent','decline','withdraw','book','sign','lose','cancel','grant')),
  actor_user_id uuid NOT NULL,
  actor_kind text NOT NULL CHECK (actor_kind IN ('owner','admin')),
  from_stage text NOT NULL,
  to_stage text NOT NULL,
  consent_version text,
  consent_text text,
  appointment_id uuid,
  contract_reference text,
  credit_status text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contractor_lead_referral_events_referral
  ON public.contractor_lead_referral_events (referral_id, created_at);

REVOKE ALL ON public.contractor_lead_referral_cases, public.contractor_lead_referral_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.contractor_lead_referral_cases, public.contractor_lead_referral_events TO service_role;
ALTER TABLE public.contractor_lead_referral_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contractor_lead_referral_events ENABLE ROW LEVEL SECURITY;

-- Historique en ajout seulement.
CREATE FUNCTION public.contractor_lead_referral_events_append_only()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'RR_HISTORY_APPEND_ONLY' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER contractor_lead_referral_events_append_only BEFORE UPDATE ON public.contractor_lead_referral_events
  FOR EACH ROW EXECUTE FUNCTION public.contractor_lead_referral_events_append_only();

-- Crédit « granted » : uniquement par la RPC (marqueur transactionnel posé par elle).
CREATE FUNCTION public.guard_contractor_lead_referral_credit()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.credit_status = 'granted'
     AND (TG_OP = 'INSERT' OR OLD.credit_status IS DISTINCT FROM 'granted')
     AND coalesce(current_setting('unpro.reciprocal_referral_grant', true), '') <> NEW.id::text THEN
    RAISE EXCEPTION 'RR_CREDIT_GRANT_REQUIRES_RPC' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER contractor_lead_referrals_credit_guard
  BEFORE INSERT OR UPDATE OF credit_status ON public.contractor_lead_referrals
  FOR EACH ROW EXECUTE FUNCTION public.guard_contractor_lead_referral_credit();

-- Téléphone nord-américain normalisé à 10 chiffres, sinon NULL.
CREATE FUNCTION public.rr_phone10(p text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN d ~ '^1[0-9]{10}$' THEN substr(d, 2)
    WHEN d ~ '^[0-9]{10}$' THEN d
    ELSE NULL END
  FROM (SELECT regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') AS d) s
$$;

CREATE FUNCTION public.reciprocal_referral(p_action text, p_reference text, p_value text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $rr$
DECLARE
  v_uid uuid := auth.uid();
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_ref text := upper(btrim(coalesce(p_reference, '')));
  v_value text := btrim(coalesce(p_value, ''));
  v_admin boolean;
  r public.contractor_lead_referrals%ROWTYPE;
  c public.contractor_lead_referral_cases%ROWTYPE;
  v_stage text;
  v_to text;
  v_email text;
  v_email_ok boolean;
  v_phone text;
  v_phone_ok boolean;
  v_match boolean;
  v_issuer_user uuid;
  v_appt uuid;
  a_status text;
  a_homeowner uuid;
  a_contractor uuid;
  a_created timestamptz;
  a_contractor_user uuid;
  v_credit text;
  v_consent_version CONSTANT text := 'reciprocal-referral-consent-v1';
  v_consent_text CONSTANT text := 'J’autorise Clara (UNPRO) à rechercher un autre professionnel compatible pour mon projet. Mes coordonnées ne sont transmises qu’au professionnel que je choisis, au moment de la réservation. J’accepte qu’UNPRO suive l’issue du contrat et qu’un crédit de référencement puisse être accordé à l’entreprise qui m’a référé.';
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'RR_AUTH_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF v_action NOT IN ('inspect','consent','decline','withdraw','list','book','sign','lose','cancel','grant') THEN
    RAISE EXCEPTION 'RR_INVALID_ACTION' USING ERRCODE = '22023';
  END IF;
  v_admin := public.has_role(v_uid, 'admin'::public.app_role);

  ---------------------------------------------------------------- list
  IF v_action = 'list' THEN
    IF v_ref <> '' THEN RAISE EXCEPTION 'RR_INVALID_INPUT' USING ERRCODE = '22023'; END IF;
    IF v_admin THEN
      RETURN (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'reference', lr.reference, 'stage', coalesce(cs.stage, 'pending'),
                 'appointment_id', cs.appointment_id, 'contract_reference', cs.contract_reference,
                 'credit_status', lr.credit_status) ORDER BY lr.created_at DESC, lr.id), '[]'::jsonb)
        FROM public.contractor_lead_referrals lr
        LEFT JOIN public.contractor_lead_referral_cases cs ON cs.referral_id = lr.id);
    END IF;
    RETURN (
      SELECT coalesce(jsonb_agg(x.j ORDER BY x.created_at DESC, x.id), '[]'::jsonb)
      FROM (
        -- Émetteur : ses références, étape et crédit; aucun identifiant de tiers.
        SELECT lr.created_at, lr.id, jsonb_build_object(
                 'reference', lr.reference, 'stage', coalesce(cs.stage, 'pending'),
                 'appointment_id', NULL, 'contract_reference', NULL, 'credit_status', lr.credit_status) AS j
        FROM public.contractor_lead_referrals lr
        LEFT JOIN public.contractor_lead_referral_cases cs ON cs.referral_id = lr.id
        WHERE lr.submitted_by = v_uid
           OR EXISTS (SELECT 1 FROM public.contractors k WHERE k.id = lr.contractor_id AND k.user_id = v_uid)
        UNION ALL
        -- Destinataire : seulement ses propres rendez-vous liés.
        SELECT lr.created_at, lr.id, jsonb_build_object(
                 'reference', lr.reference, 'stage', cs.stage,
                 'appointment_id', cs.appointment_id, 'contract_reference', NULL, 'credit_status', NULL)
        FROM public.contractor_lead_referral_cases cs
        JOIN public.contractor_lead_referrals lr ON lr.id = cs.referral_id
        JOIN public.appointments ap ON ap.id = cs.appointment_id
        JOIN public.contractors k ON k.id = ap.contractor_id
        WHERE k.user_id = v_uid
      ) x);
  END IF;

  ---------------------------------------------------------------- propriétaire
  IF v_action IN ('inspect','consent','decline','withdraw') THEN
    IF v_action = 'inspect' THEN
      SELECT * INTO r FROM public.contractor_lead_referrals WHERE reference = v_ref;
    ELSE
      SELECT * INTO r FROM public.contractor_lead_referrals WHERE reference = v_ref FOR UPDATE;
    END IF;
    IF NOT FOUND
       OR r.submitted_by = v_uid
       OR EXISTS (SELECT 1 FROM public.contractors k WHERE k.id = r.contractor_id AND k.user_id = v_uid)
       OR (r.status = 'refused' AND v_action <> 'withdraw') THEN
      RAISE EXCEPTION 'RR_NOT_AVAILABLE' USING ERRCODE = '42501';
    END IF;

    SELECT lower(btrim(u.email::text)), u.email_confirmed_at IS NOT NULL,
           public.rr_phone10(u.phone), u.phone_confirmed_at IS NOT NULL
      INTO v_email, v_email_ok, v_phone, v_phone_ok
      FROM auth.users u WHERE u.id = v_uid;
    v_match := (coalesce(v_email_ok, false) AND coalesce(v_email, '') <> ''
                AND v_email = lower(btrim(coalesce(r.client_email, ''))))
            OR (coalesce(v_phone_ok, false) AND v_phone IS NOT NULL
                AND v_phone = public.rr_phone10(r.client_phone));
    IF NOT coalesce(v_match, false) THEN
      RAISE EXCEPTION 'RR_NOT_AVAILABLE' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO c FROM public.contractor_lead_referral_cases WHERE referral_id = r.id;
    IF FOUND AND c.owner_user_id IS NOT NULL AND c.owner_user_id <> v_uid THEN
      RAISE EXCEPTION 'RR_NOT_AVAILABLE' USING ERRCODE = '42501';
    END IF;
    v_stage := coalesce(c.stage, 'pending');
    v_to := v_stage;

    IF v_action = 'consent' THEN
      IF v_stage = 'pending' THEN v_to := 'consented';
      ELSIF v_stage NOT IN ('consented','booked','signed') THEN
        RAISE EXCEPTION 'RR_STAGE_INVALID' USING ERRCODE = 'P0001';
      END IF;
    ELSIF v_action = 'decline' THEN
      IF v_stage = 'pending' THEN v_to := 'declined';
      ELSIF v_stage <> 'declined' THEN
        RAISE EXCEPTION 'RR_STAGE_INVALID' USING ERRCODE = 'P0001';
      END IF;
    ELSIF v_action = 'withdraw' THEN
      IF v_stage IN ('consented','booked') THEN v_to := 'withdrawn';
      ELSIF v_stage <> 'withdrawn' THEN
        RAISE EXCEPTION 'RR_STAGE_INVALID' USING ERRCODE = 'P0001';
      END IF;
    END IF;

    IF v_to <> v_stage THEN
      INSERT INTO public.contractor_lead_referral_cases (referral_id) VALUES (r.id) ON CONFLICT (referral_id) DO NOTHING;
      UPDATE public.contractor_lead_referral_cases SET
        stage = v_to,
        owner_user_id = v_uid,
        consent_version = v_consent_version,
        decided_at = now(),
        closed_at = CASE WHEN v_to IN ('declined','withdrawn') THEN now() ELSE closed_at END,
        closed_by = CASE WHEN v_to IN ('declined','withdrawn') THEN v_uid ELSE closed_by END,
        updated_at = now()
      WHERE referral_id = r.id;
      INSERT INTO public.contractor_lead_referral_events
        (referral_id, action, actor_user_id, actor_kind, from_stage, to_stage, consent_version, consent_text, appointment_id)
      VALUES (r.id, v_action, v_uid, 'owner', v_stage, v_to, v_consent_version,
              CASE WHEN v_action = 'consent' THEN v_consent_text END, c.appointment_id);
    END IF;

    RETURN jsonb_build_object('stage', v_to, 'service', r.service_requested,
                              'city', r.city_or_postal, 'description', r.project_description);
  END IF;

  ---------------------------------------------------------------- administration
  IF NOT v_admin THEN RAISE EXCEPTION 'RR_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  SELECT * INTO r FROM public.contractor_lead_referrals WHERE reference = v_ref FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RR_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO c FROM public.contractor_lead_referral_cases WHERE referral_id = r.id;
  v_stage := coalesce(c.stage, 'pending');
  v_to := v_stage;
  v_credit := r.credit_status;
  SELECT k.user_id INTO v_issuer_user FROM public.contractors k WHERE k.id = r.contractor_id;

  IF v_action IN ('book','sign','grant') AND (r.is_synthetic OR r.status <> 'accepted') THEN
    RAISE EXCEPTION 'RR_NOT_ELIGIBLE' USING ERRCODE = 'P0001';
  END IF;

  IF v_action = 'book' THEN
    IF v_stage <> 'consented' OR c.owner_user_id IS NULL OR c.decided_at IS NULL THEN
      RAISE EXCEPTION 'RR_STAGE_INVALID' USING ERRCODE = 'P0001';
    END IF;
    IF v_value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'RR_INVALID_INPUT' USING ERRCODE = '22023';
    END IF;
    v_appt := v_value::uuid;
    SELECT ap.status::text, ap.homeowner_user_id, ap.contractor_id, ap.created_at, k.user_id
      INTO a_status, a_homeowner, a_contractor, a_created, a_contractor_user
      FROM public.appointments ap JOIN public.contractors k ON k.id = ap.contractor_id
      WHERE ap.id = v_appt FOR UPDATE OF ap;
    IF NOT FOUND
       OR a_status <> 'confirmed'
       OR a_homeowner <> c.owner_user_id
       OR a_created <= c.decided_at
       OR a_contractor = r.contractor_id
       OR a_contractor_user IS NOT DISTINCT FROM v_issuer_user
       OR a_contractor_user = r.submitted_by
       OR a_contractor_user = c.owner_user_id
       OR EXISTS (SELECT 1 FROM auth.users u
                  WHERE u.id IN (a_homeowner, a_contractor_user, r.submitted_by, v_issuer_user)
                    AND (u.email ILIKE 'e2e+%@unpro.ca' OR coalesce(u.raw_user_meta_data->>'e2e_test', '') = 'true')) THEN
      RAISE EXCEPTION 'RR_APPOINTMENT_INVALID' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.contractor_lead_referral_cases x WHERE x.appointment_id = v_appt) THEN
      RAISE EXCEPTION 'RR_APPOINTMENT_TAKEN' USING ERRCODE = '23505';
    END IF;
    v_to := 'booked';
    UPDATE public.contractor_lead_referral_cases
       SET stage = v_to, appointment_id = v_appt, booked_at = now(), booked_by = v_uid, updated_at = now()
     WHERE referral_id = r.id;

  ELSIF v_action = 'sign' THEN
    IF v_stage <> 'booked' OR c.appointment_id IS NULL THEN
      RAISE EXCEPTION 'RR_STAGE_INVALID' USING ERRCODE = 'P0001';
    END IF;
    IF v_value !~ '^[A-Za-z0-9][A-Za-z0-9 ._/#-]{2,79}$' THEN
      RAISE EXCEPTION 'RR_INVALID_INPUT' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.appointments ap WHERE ap.id = c.appointment_id
                     AND ap.status::text IN ('confirmed','completed')) THEN
      RAISE EXCEPTION 'RR_APPOINTMENT_INVALID' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.contractor_lead_referral_cases x
               WHERE lower(x.contract_reference) = lower(v_value)) THEN
      RAISE EXCEPTION 'RR_CONTRACT_REFERENCE_TAKEN' USING ERRCODE = '23505';
    END IF;
    v_to := 'signed';
    UPDATE public.contractor_lead_referral_cases
       SET stage = v_to, contract_reference = v_value, signed_at = now(), signed_by = v_uid, updated_at = now()
     WHERE referral_id = r.id;

  ELSIF v_action = 'lose' THEN
    IF v_stage NOT IN ('consented','booked') THEN
      RAISE EXCEPTION 'RR_STAGE_INVALID' USING ERRCODE = 'P0001';
    END IF;
    v_to := 'lost';
    UPDATE public.contractor_lead_referral_cases
       SET stage = v_to, closed_at = now(), closed_by = v_uid, updated_at = now()
     WHERE referral_id = r.id;

  ELSIF v_action = 'cancel' THEN
    IF v_stage NOT IN ('pending','consented','booked','signed','lost','cancelled') THEN
      RAISE EXCEPTION 'RR_STAGE_INVALID' USING ERRCODE = 'P0001';
    END IF;
    IF v_stage <> 'cancelled' THEN
      v_to := 'cancelled';
      INSERT INTO public.contractor_lead_referral_cases (referral_id) VALUES (r.id) ON CONFLICT (referral_id) DO NOTHING;
      IF r.credit_status = 'granted' THEN
        UPDATE public.contractor_lead_referrals SET credit_status = 'not_granted' WHERE id = r.id;
        v_credit := 'not_granted';
      END IF;
      UPDATE public.contractor_lead_referral_cases SET
        stage = v_to, closed_at = now(), closed_by = v_uid, updated_at = now(),
        credit_withdrawn_at = CASE WHEN r.credit_status = 'granted' THEN now() ELSE credit_withdrawn_at END,
        credit_withdrawn_by = CASE WHEN r.credit_status = 'granted' THEN v_uid ELSE credit_withdrawn_by END
      WHERE referral_id = r.id;
    END IF;

  ELSIF v_action = 'grant' THEN
    IF v_stage <> 'signed' OR c.contract_reference IS NULL OR c.appointment_id IS NULL THEN
      RAISE EXCEPTION 'RR_STAGE_INVALID' USING ERRCODE = 'P0001';
    END IF;
    IF r.credit_status = 'granted' OR c.credit_granted_at IS NOT NULL THEN
      RAISE EXCEPTION 'RR_CREDIT_ALREADY_GRANTED' USING ERRCODE = '23505';
    END IF;
    -- Auto-référencement revérifié au moment de l'octroi.
    SELECT ap.contractor_id, k.user_id INTO a_contractor, a_contractor_user
      FROM public.appointments ap JOIN public.contractors k ON k.id = ap.contractor_id
      WHERE ap.id = c.appointment_id;
    IF NOT FOUND OR a_contractor = r.contractor_id
       OR a_contractor_user IS NOT DISTINCT FROM v_issuer_user
       OR a_contractor_user = r.submitted_by
       OR a_contractor_user = c.owner_user_id THEN
      RAISE EXCEPTION 'RR_NOT_ELIGIBLE' USING ERRCODE = 'P0001';
    END IF;
    PERFORM set_config('unpro.reciprocal_referral_grant', r.id::text, true);
    UPDATE public.contractor_lead_referrals SET credit_status = 'granted' WHERE id = r.id;
    PERFORM set_config('unpro.reciprocal_referral_grant', '', true);
    v_credit := 'granted';
    UPDATE public.contractor_lead_referral_cases
       SET credit_granted_at = now(), credit_granted_by = v_uid, updated_at = now()
     WHERE referral_id = r.id;
  END IF;

  SELECT * INTO c FROM public.contractor_lead_referral_cases WHERE referral_id = r.id;
  IF v_to <> v_stage OR v_action = 'grant' THEN
    INSERT INTO public.contractor_lead_referral_events
      (referral_id, action, actor_user_id, actor_kind, from_stage, to_stage, appointment_id, contract_reference, credit_status)
    VALUES (r.id, v_action, v_uid, 'admin', v_stage, v_to, c.appointment_id, c.contract_reference, v_credit);
  END IF;

  RETURN jsonb_build_object('reference', r.reference, 'stage', v_to, 'appointment_id', c.appointment_id,
                            'contract_reference', c.contract_reference, 'credit_status', v_credit);
END $rr$;

REVOKE ALL ON FUNCTION public.reciprocal_referral(text, text, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.reciprocal_referral(text, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.rr_phone10(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_contractor_lead_referral_credit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.contractor_lead_referral_events_append_only() FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.contractor_lead_referral_cases IS 'Référencement réciproque : état privé du consentement et du suivi (1 ligne par référence). Écrit uniquement par public.reciprocal_referral.';
COMMENT ON TABLE public.contractor_lead_referral_events IS 'Référencement réciproque : historique en ajout seulement des décisions et du suivi.';
