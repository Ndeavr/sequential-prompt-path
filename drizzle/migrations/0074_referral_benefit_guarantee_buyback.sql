-- Garantie UNPRO et rachat externe : demandes liées à une référence réciproque (0073).
-- Crédits internes non monétaires. Aucun lien Stripe, wallet ou paiement. Aucune donnée préexistante modifiée.
-- Écritures uniquement par public.referral_benefit.

CREATE TABLE public.contractor_referral_benefit_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id uuid NOT NULL UNIQUE REFERENCES public.contractor_lead_referrals(id) ON DELETE RESTRICT,
  contractor_id uuid NOT NULL REFERENCES public.contractors(id) ON DELETE RESTRICT,
  requested_by uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('guarantee','buyback')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','redeemed')),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 10 AND 1000),
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE RESTRICT,
  platform text,
  proof text,
  paid_cents integer,
  credit_cents integer,
  decision text,
  decided_by uuid,
  decided_at timestamptz,
  redeemed_by uuid,
  redeemed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contractor_referral_benefit_claims_kind_shape CHECK (
    (kind = 'guarantee' AND appointment_id IS NOT NULL AND platform IS NULL AND proof IS NULL
       AND paid_cents IS NULL AND credit_cents IS NULL)
    OR (kind = 'buyback' AND appointment_id IS NULL AND platform IS NOT NULL AND proof IS NOT NULL
       AND paid_cents IS NOT NULL AND paid_cents > 0
       AND (credit_cents IS NULL OR credit_cents BETWEEN 1 AND paid_cents))),
  CONSTRAINT contractor_referral_benefit_claims_status_shape CHECK (
    (status = 'pending' AND decision IS NULL AND decided_by IS NULL AND decided_at IS NULL
       AND redeemed_by IS NULL AND redeemed_at IS NULL AND credit_cents IS NULL)
    OR (status = 'rejected' AND decision IS NOT NULL AND decided_by IS NOT NULL AND decided_at IS NOT NULL
       AND redeemed_by IS NULL AND redeemed_at IS NULL AND credit_cents IS NULL)
    OR (status = 'approved' AND decision IS NOT NULL AND decided_by IS NOT NULL AND decided_at IS NOT NULL
       AND redeemed_by IS NULL AND redeemed_at IS NULL AND (kind = 'guarantee' OR credit_cents IS NOT NULL))
    OR (status = 'redeemed' AND decision IS NOT NULL AND decided_by IS NOT NULL AND decided_at IS NOT NULL
       AND redeemed_by IS NOT NULL AND redeemed_at IS NOT NULL AND (kind = 'guarantee' OR credit_cents IS NOT NULL)))
);
CREATE UNIQUE INDEX contractor_referral_benefit_claims_appointment
  ON public.contractor_referral_benefit_claims (appointment_id) WHERE appointment_id IS NOT NULL;
CREATE UNIQUE INDEX contractor_referral_benefit_claims_platform_proof
  ON public.contractor_referral_benefit_claims (lower(platform), lower(proof)) WHERE kind = 'buyback';
CREATE INDEX contractor_referral_benefit_claims_contractor
  ON public.contractor_referral_benefit_claims (contractor_id, created_at DESC);

CREATE TABLE public.contractor_referral_benefit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL REFERENCES public.contractor_referral_benefit_claims(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('request','approve','reject','redeem')),
  actor_user_id uuid NOT NULL,
  actor_kind text NOT NULL CHECK (actor_kind IN ('contractor','admin')),
  from_status text NOT NULL CHECK (from_status IN ('none','pending','approved')),
  to_status text NOT NULL CHECK (to_status IN ('pending','approved','rejected','redeemed')),
  note text NOT NULL,
  credit_cents integer,
  profile_verified boolean,
  consent_version text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contractor_referral_benefit_events_claim
  ON public.contractor_referral_benefit_events (claim_id, created_at);

REVOKE ALL ON public.contractor_referral_benefit_claims, public.contractor_referral_benefit_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.contractor_referral_benefit_claims, public.contractor_referral_benefit_events TO service_role;
ALTER TABLE public.contractor_referral_benefit_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contractor_referral_benefit_events ENABLE ROW LEVEL SECURITY;

-- Historique en ajout seulement (ni modification ni suppression).
CREATE FUNCTION public.contractor_referral_benefit_events_append_only()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'RB_HISTORY_APPEND_ONLY' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER contractor_referral_benefit_events_append_only
  BEFORE UPDATE OR DELETE ON public.contractor_referral_benefit_events
  FOR EACH ROW EXECUTE FUNCTION public.contractor_referral_benefit_events_append_only();

-- Non-cumul, sens 1 : aucun crédit 0073 (« granted ») tant qu'une demande non rejetée existe.
CREATE FUNCTION public.guard_contractor_lead_referral_benefit_cumul()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.credit_status = 'granted' AND OLD.credit_status IS DISTINCT FROM 'granted'
     AND EXISTS (SELECT 1 FROM public.contractor_referral_benefit_claims m
                 WHERE m.referral_id = NEW.id AND m.status <> 'rejected') THEN
    RAISE EXCEPTION 'RB_CUMUL_FORBIDDEN' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER contractor_lead_referrals_benefit_cumul_guard
  BEFORE UPDATE OF credit_status ON public.contractor_lead_referrals
  FOR EACH ROW EXECUTE FUNCTION public.guard_contractor_lead_referral_benefit_cumul();

-- Non-cumul, sens 2 : aucune demande active sur une référence déjà créditée (verrou de la référence).
CREATE FUNCTION public.guard_contractor_referral_benefit_claim()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_credit text;
BEGIN
  IF NEW.status <> 'rejected' THEN
    SELECT lr.credit_status INTO v_credit FROM public.contractor_lead_referrals lr
     WHERE lr.id = NEW.referral_id FOR UPDATE;
    IF v_credit = 'granted' THEN
      RAISE EXCEPTION 'RB_CUMUL_FORBIDDEN' USING ERRCODE = '23505';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER contractor_referral_benefit_claims_cumul_guard
  BEFORE INSERT OR UPDATE OF status ON public.contractor_referral_benefit_claims
  FOR EACH ROW EXECUTE FUNCTION public.guard_contractor_referral_benefit_claim();

-- Comptes de test (même convention que 0007/0044/0073).
CREATE FUNCTION public.rb_any_test_user(_ids uuid[])
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM auth.users u
                 WHERE u.id = ANY(_ids)
                   AND (u.email ILIKE 'e2e+%@unpro.ca' OR coalesce(u.raw_user_meta_data->>'e2e_test', '') = 'true'))
$$;

-- Preuve LIVE stricte du profil payé 350 $ CA, actif 12 mois, ni remboursé ni contesté :
-- ligne du registre d'activation + événement Stripe signé LIVE correspondant (même règle que 0023/0056,
-- limitée à l'offre profil 350 $ / 12 mois). Aucun profil gratuit, de test ou expiré.
CREATE FUNCTION public.rb_live_profile_350(_contractor_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.contractor_activation_ledger l
    JOIN public.contractors k ON k.id = l.contractor_id
    JOIN public.stripe_webhook_events e
      ON e.stripe_event_id = l.metadata->>'stripe_event_id'
     AND e.session_id = l.metadata->>'stripe_session_id'
    WHERE l.contractor_id = _contractor_id
      AND l.action = 'entry_activation_350_paid'
      AND l.source = 'stripe_webhook'
      AND l.metadata->>'livemode' = 'true'
      AND e.livemode = true
      AND e.event_type IN ('checkout.session.completed', 'checkout.session.async_payment_succeeded')
      AND e.payload->'data'->'object'->>'payment_status' = 'paid'
      AND lower(e.payload->'data'->'object'->>'currency') = 'cad'
      AND e.payload->'data'->'object'->'metadata'->>'offer' IN ('entry_activation_350', 'entry_pack_350')
      AND e.payload->'data'->'object'->>'amount_subtotal' = '35000'
      AND coalesce(e.payload->'data'->'object'->'metadata'->>'presence_tier', 'launch_12m') = 'launch_12m'
      AND l.created_at <= now()
      AND l.created_at + interval '12 months' > now()
      AND NOT EXISTS (
        SELECT 1 FROM public.contractor_activation_ledger x
        WHERE x.action = 'deactivated'
          AND x.metadata->>'stripe_session_id' = l.metadata->>'stripe_session_id')
      AND NOT EXISTS (
        SELECT 1 FROM public.stripe_webhook_events x
        WHERE x.event_type IN ('charge.refunded', 'charge.dispute.created')
          AND coalesce(x.payment_intent_id, x.payload->'data'->'object'->>'payment_intent')
            = coalesce(e.payment_intent_id, e.payload->'data'->'object'->>'payment_intent'))
      AND NOT public.rb_any_test_user(ARRAY[k.user_id])
  )
$$;

CREATE FUNCTION public.rb_claim_json(_claim_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT jsonb_build_object(
    'reference', lr.reference, 'kind', m.kind, 'status', m.status, 'appointment_id', m.appointment_id,
    'platform', m.platform, 'proof', m.proof, 'paid_cents', m.paid_cents, 'credit_cents', m.credit_cents,
    'reason', m.reason, 'decision', m.decision)
  FROM public.contractor_referral_benefit_claims m
  JOIN public.contractor_lead_referrals lr ON lr.id = m.referral_id
  WHERE m.id = _claim_id
$$;

CREATE FUNCTION public.referral_benefit(p_action text, p_reference text DEFAULT '', p_data jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $rb$
DECLARE
  v_uid uuid := auth.uid();
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_ref text := upper(btrim(coalesce(p_reference, '')));
  d jsonb := coalesce(p_data, '{}'::jsonb);
  v_admin boolean;
  v_company uuid;
  v_eligible boolean;
  r public.contractor_lead_referrals%ROWTYPE;
  c public.contractor_lead_referral_cases%ROWTYPE;
  m public.contractor_referral_benefit_claims%ROWTYPE;
  v_kind text;
  v_reason text;
  v_note text;
  v_platform text;
  v_proof text;
  v_paid integer;
  v_credit integer;
  v_appt uuid;
  v_claim uuid;
  v_to text;
  v_issuer_user uuid;
  a_status text;
  a_contractor uuid;
  a_homeowner uuid;
  u_email text;
  u_email_ok boolean;
  u_phone text;
  u_phone_ok boolean;
  v_uuid_re CONSTANT text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_consent_version CONSTANT text := 'reciprocal-referral-consent-v1';
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'RB_AUTH_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF v_action NOT IN ('overview','request','approve','reject','redeem') THEN
    RAISE EXCEPTION 'RB_INVALID_ACTION' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(d) <> 'object' THEN RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023'; END IF;
  v_admin := public.has_role(v_uid, 'admin'::public.app_role);
  -- Même entreprise que submit-lead-referral : la plus ancienne du compte.
  SELECT k.id INTO v_company FROM public.contractors k
   WHERE k.user_id = v_uid ORDER BY k.created_at ASC, k.id ASC LIMIT 1;

  ---------------------------------------------------------------- overview
  IF v_action = 'overview' THEN
    IF v_ref <> '' OR d <> '{}'::jsonb THEN RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023'; END IF;
    v_eligible := v_company IS NOT NULL AND public.rb_live_profile_350(v_company);
    RETURN jsonb_build_object(
      'eligible', v_eligible,
      'appointments', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'id', a.id, 'scheduled_at', a.scheduled_at, 'project_category', a.project_category)
                 ORDER BY a.sort_at DESC, a.id), '[]'::jsonb)
        FROM (SELECT ap.id, ap.scheduled_at, ap.project_category, coalesce(ap.scheduled_at, ap.created_at) AS sort_at
              FROM public.appointments ap
              WHERE ap.contractor_id = v_company
                AND ap.status::text IN ('confirmed','completed')
                AND coalesce(ap.scheduled_at, ap.created_at) >= now() - interval '12 months'
              ORDER BY coalesce(ap.scheduled_at, ap.created_at) DESC, ap.id
              LIMIT 50) a),
      'claims', (
        SELECT coalesce(jsonb_agg(public.rb_claim_json(m2.id) ORDER BY m2.created_at DESC, m2.id), '[]'::jsonb)
        FROM public.contractor_referral_benefit_claims m2
        WHERE v_admin OR (v_company IS NOT NULL AND m2.contractor_id = v_company)));
  END IF;

  ---------------------------------------------------------------- request (entreprise émettrice)
  IF v_action = 'request' THEN
    IF EXISTS (SELECT 1 FROM jsonb_object_keys(d) k
               WHERE k NOT IN ('kind','reason','appointment_id','platform','proof','paid_cents')) THEN
      RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023';
    END IF;
    v_kind := d->>'kind';
    v_reason := btrim(coalesce(d->>'reason', ''));
    IF v_kind IS NULL OR v_kind NOT IN ('guarantee','buyback')
       OR jsonb_typeof(d->'reason') IS DISTINCT FROM 'string'
       OR char_length(v_reason) NOT BETWEEN 10 AND 1000 THEN
      RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023';
    END IF;
    IF v_company IS NULL OR NOT public.rb_live_profile_350(v_company) THEN
      RAISE EXCEPTION 'RB_NOT_ELIGIBLE' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO r FROM public.contractor_lead_referrals WHERE reference = v_ref FOR UPDATE;
    IF NOT FOUND OR r.contractor_id <> v_company THEN
      RAISE EXCEPTION 'RB_NOT_FOUND' USING ERRCODE = 'P0002';
    END IF;
    IF r.credit_status = 'granted' THEN RAISE EXCEPTION 'RB_CUMUL_FORBIDDEN' USING ERRCODE = '23505'; END IF;
    SELECT * INTO c FROM public.contractor_lead_referral_cases WHERE referral_id = r.id;
    IF r.is_synthetic OR r.status = 'refused'
       OR coalesce(c.stage, 'pending') IN ('declined','withdrawn')
       OR public.rb_any_test_user(ARRAY[v_uid, r.submitted_by]) THEN
      RAISE EXCEPTION 'RB_NOT_ELIGIBLE' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.contractor_referral_benefit_claims x WHERE x.referral_id = r.id) THEN
      RAISE EXCEPTION 'RB_CLAIM_EXISTS' USING ERRCODE = '23505';
    END IF;

    IF v_kind = 'guarantee' THEN
      IF d ?| ARRAY['platform','proof','paid_cents']
         OR jsonb_typeof(d->'appointment_id') IS DISTINCT FROM 'string'
         OR (d->>'appointment_id') !~* v_uuid_re THEN
        RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023';
      END IF;
      v_appt := (d->>'appointment_id')::uuid;
      SELECT ap.status::text, ap.contractor_id, ap.homeowner_user_id
        INTO a_status, a_contractor, a_homeowner
        FROM public.appointments ap WHERE ap.id = v_appt FOR UPDATE;
      IF NOT FOUND OR a_contractor <> v_company OR a_status NOT IN ('confirmed','completed')
         OR a_homeowner = v_uid OR a_homeowner = r.submitted_by
         OR public.rb_any_test_user(ARRAY[a_homeowner]) THEN
        RAISE EXCEPTION 'RB_APPOINTMENT_INVALID' USING ERRCODE = 'P0001';
      END IF;
      -- Même propriétaire vérifié : contact confirmé du compte du rendez-vous = contact normalisé de la référence.
      SELECT lower(btrim(u.email::text)), u.email_confirmed_at IS NOT NULL,
             public.rr_phone10(u.phone), u.phone_confirmed_at IS NOT NULL
        INTO u_email, u_email_ok, u_phone, u_phone_ok
        FROM auth.users u WHERE u.id = a_homeowner;
      IF NOT coalesce(
           (coalesce(u_email_ok, false) AND coalesce(u_email, '') <> ''
              AND u_email = lower(btrim(coalesce(r.client_email, ''))))
           OR (coalesce(u_phone_ok, false) AND u_phone IS NOT NULL
              AND u_phone = public.rr_phone10(r.client_phone)), false) THEN
        RAISE EXCEPTION 'RB_APPOINTMENT_INVALID' USING ERRCODE = 'P0001';
      END IF;
      IF EXISTS (SELECT 1 FROM public.contractor_referral_benefit_claims x WHERE x.appointment_id = v_appt)
         OR EXISTS (SELECT 1 FROM public.contractor_lead_referral_cases x WHERE x.appointment_id = v_appt) THEN
        RAISE EXCEPTION 'RB_APPOINTMENT_TAKEN' USING ERRCODE = '23505';
      END IF;
    ELSE
      v_platform := regexp_replace(btrim(coalesce(d->>'platform', '')), '\s+', ' ', 'g');
      v_proof := btrim(coalesce(d->>'proof', ''));
      IF d ? 'appointment_id'
         OR jsonb_typeof(d->'platform') IS DISTINCT FROM 'string'
         OR jsonb_typeof(d->'proof') IS DISTINCT FROM 'string'
         OR jsonb_typeof(d->'paid_cents') IS DISTINCT FROM 'number'
         OR v_platform !~ '^[[:alnum:]][[:alnum:] &''-]{1,59}$'
         -- Numéro de justificatif seulement : ni URL, ni courriel, ni coordonnées.
         OR v_proof !~ '^[A-Za-z0-9][A-Za-z0-9 _#-]{2,59}$'
         OR (public.rr_phone10(r.client_phone) IS NOT NULL
             AND position(public.rr_phone10(r.client_phone) IN regexp_replace(v_proof, '[^0-9]', '', 'g')) > 0)
         OR (d->>'paid_cents') !~ '^[1-9][0-9]{0,8}$' THEN
        RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023';
      END IF;
      v_paid := (d->>'paid_cents')::integer;
      IF EXISTS (SELECT 1 FROM public.contractor_referral_benefit_claims x
                 WHERE x.kind = 'buyback' AND lower(x.platform) = lower(v_platform) AND lower(x.proof) = lower(v_proof)) THEN
        RAISE EXCEPTION 'RB_PROOF_TAKEN' USING ERRCODE = '23505';
      END IF;
    END IF;

    INSERT INTO public.contractor_referral_benefit_claims
      (referral_id, contractor_id, requested_by, kind, reason, appointment_id, platform, proof, paid_cents)
    VALUES (r.id, v_company, v_uid, v_kind, v_reason, v_appt, v_platform, v_proof, v_paid)
    RETURNING id INTO v_claim;
    INSERT INTO public.contractor_referral_benefit_events
      (claim_id, action, actor_user_id, actor_kind, from_status, to_status, note, profile_verified)
    VALUES (v_claim, 'request', v_uid, 'contractor', 'none', 'pending', v_reason, true);
    RETURN jsonb_build_object('status', 'pending');
  END IF;

  ---------------------------------------------------------------- administration
  IF NOT v_admin THEN RAISE EXCEPTION 'RB_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(d) k WHERE k NOT IN ('decision','credit_cents')) THEN
    RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023';
  END IF;
  v_note := btrim(coalesce(d->>'decision', ''));
  IF jsonb_typeof(d->'decision') IS DISTINCT FROM 'string' OR char_length(v_note) NOT BETWEEN 5 AND 1000 THEN
    RAISE EXCEPTION 'RB_DECISION_REQUIRED' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO r FROM public.contractor_lead_referrals WHERE reference = v_ref FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RB_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO m FROM public.contractor_referral_benefit_claims WHERE referral_id = r.id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RB_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;

  IF v_action = 'reject' THEN
    IF m.status <> 'pending' THEN RAISE EXCEPTION 'RB_STATUS_INVALID' USING ERRCODE = 'P0001'; END IF;
    IF d ? 'credit_cents' THEN RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023'; END IF;
    v_to := 'rejected';
    UPDATE public.contractor_referral_benefit_claims
       SET status = v_to, decision = v_note, decided_by = v_uid, decided_at = now(), updated_at = now()
     WHERE id = m.id;

  ELSIF v_action = 'approve' THEN
    IF m.status <> 'pending' THEN RAISE EXCEPTION 'RB_STATUS_INVALID' USING ERRCODE = 'P0001'; END IF;
    IF r.credit_status = 'granted' THEN RAISE EXCEPTION 'RB_CUMUL_FORBIDDEN' USING ERRCODE = '23505'; END IF;
    SELECT k.user_id INTO v_issuer_user FROM public.contractors k WHERE k.id = m.contractor_id;
    SELECT * INTO c FROM public.contractor_lead_referral_cases WHERE referral_id = r.id;
    -- Dossier accepté (révision humaine), hors synthétique et tests, profil LIVE revérifié.
    IF r.is_synthetic OR r.status <> 'accepted' OR r.contractor_id <> m.contractor_id
       OR NOT public.rb_live_profile_350(m.contractor_id)
       OR public.rb_any_test_user(ARRAY[m.requested_by, r.submitted_by, v_issuer_user, c.owner_user_id]) THEN
      RAISE EXCEPTION 'RB_NOT_ELIGIBLE' USING ERRCODE = 'P0001';
    END IF;
    -- Consentement v1 du propriétaire, actif et prouvé par l'historique 0073.
    IF c.referral_id IS NULL OR c.owner_user_id IS NULL OR c.decided_at IS NULL
       OR c.consent_version IS DISTINCT FROM v_consent_version
       OR c.stage NOT IN ('consented','booked','signed','lost')
       OR (m.kind = 'buyback' AND c.stage NOT IN ('booked','signed'))
       OR NOT EXISTS (SELECT 1 FROM public.contractor_lead_referral_events ev
                      WHERE ev.referral_id = r.id AND ev.action = 'consent' AND ev.to_stage = 'consented'
                        AND ev.actor_user_id = c.owner_user_id AND ev.consent_version = v_consent_version) THEN
      RAISE EXCEPTION 'RB_CONSENT_REQUIRED' USING ERRCODE = 'P0001';
    END IF;
    -- Auto-référencement.
    IF c.owner_user_id = m.requested_by OR c.owner_user_id = r.submitted_by
       OR c.owner_user_id IS NOT DISTINCT FROM v_issuer_user THEN
      RAISE EXCEPTION 'RB_NOT_ELIGIBLE' USING ERRCODE = 'P0001';
    END IF;

    IF m.kind = 'guarantee' THEN
      IF d ? 'credit_cents' THEN RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023'; END IF;
      SELECT ap.status::text, ap.contractor_id, ap.homeowner_user_id INTO a_status, a_contractor, a_homeowner
        FROM public.appointments ap WHERE ap.id = m.appointment_id;
      IF NOT FOUND OR a_contractor <> m.contractor_id OR a_status NOT IN ('confirmed','completed')
         OR a_homeowner <> c.owner_user_id THEN
        RAISE EXCEPTION 'RB_APPOINTMENT_INVALID' USING ERRCODE = 'P0001';
      END IF;
    ELSE
      IF jsonb_typeof(d->'credit_cents') IS DISTINCT FROM 'number' OR (d->>'credit_cents') !~ '^[1-9][0-9]{0,8}$' THEN
        RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023';
      END IF;
      v_credit := (d->>'credit_cents')::integer;
      IF v_credit > m.paid_cents THEN RAISE EXCEPTION 'RB_CREDIT_OVER_CAP' USING ERRCODE = '22023'; END IF;
      -- Tenue du nouveau rendez-vous lié par 0073 (aucune signature exigée).
      IF c.appointment_id IS NULL OR NOT EXISTS (
           SELECT 1 FROM public.appointments ap
           WHERE ap.id = c.appointment_id AND ap.status::text = 'completed'
             AND ap.homeowner_user_id = c.owner_user_id AND ap.contractor_id <> m.contractor_id) THEN
        RAISE EXCEPTION 'RB_APPOINTMENT_NOT_COMPLETED' USING ERRCODE = 'P0001';
      END IF;
    END IF;
    v_to := 'approved';
    UPDATE public.contractor_referral_benefit_claims
       SET status = v_to, decision = v_note, credit_cents = v_credit, decided_by = v_uid, decided_at = now(), updated_at = now()
     WHERE id = m.id;

  ELSE -- redeem : utilisation manuelle unique du crédit
    IF m.status <> 'approved' THEN RAISE EXCEPTION 'RB_STATUS_INVALID' USING ERRCODE = 'P0001'; END IF;
    IF d ? 'credit_cents' THEN RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023'; END IF;
    v_to := 'redeemed';
    v_credit := m.credit_cents;
    UPDATE public.contractor_referral_benefit_claims
       SET status = v_to, decision = v_note, redeemed_by = v_uid, redeemed_at = now(), updated_at = now()
     WHERE id = m.id;
  END IF;

  INSERT INTO public.contractor_referral_benefit_events
    (claim_id, action, actor_user_id, actor_kind, from_status, to_status, note, credit_cents, profile_verified, consent_version)
  VALUES (m.id, v_action, v_uid, 'admin', m.status, v_to, v_note, v_credit,
          CASE WHEN v_action = 'approve' THEN true END,
          CASE WHEN v_action = 'approve' THEN v_consent_version END);
  RETURN public.rb_claim_json(m.id);
END $rb$;

REVOKE ALL ON FUNCTION public.referral_benefit(text, text, jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.referral_benefit(text, text, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.rb_live_profile_350(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rb_any_test_user(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rb_claim_json(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_contractor_lead_referral_benefit_cumul() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_contractor_referral_benefit_claim() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.contractor_referral_benefit_events_append_only() FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.contractor_referral_benefit_claims IS 'Garantie UNPRO et rachat externe : une demande par référence réciproque, crédit interne non monétaire. Écrit uniquement par public.referral_benefit.';
COMMENT ON TABLE public.contractor_referral_benefit_events IS 'Garantie UNPRO et rachat externe : historique en ajout seulement des demandes et décisions.';
