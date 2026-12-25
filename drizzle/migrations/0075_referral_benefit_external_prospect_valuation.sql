-- Correction du propriétaire : le « rachat » couvre tout prospect externe (site web, Facebook, bouche-à-oreille,
-- plateforme, autre) sans preuve d'achat, prix payé, plafond ni rendez-vous tenu. La valeur équivalente est
-- calculée par le serveur selon public.appointment_pricing_benchmarks et figée à la demande.
-- Garantie, profil payé 350 $, consentement, non-cumul et protections 0073/0074 inchangés. Tables de demandes vides.

ALTER TABLE public.contractor_referral_benefit_claims ADD COLUMN valuation_basis text;
ALTER TABLE public.contractor_referral_benefit_events ADD COLUMN valuation_basis text;
DROP INDEX public.contractor_referral_benefit_claims_platform_proof;
ALTER TABLE public.contractor_referral_benefit_claims
  DROP CONSTRAINT contractor_referral_benefit_claims_kind_shape,
  DROP CONSTRAINT contractor_referral_benefit_claims_status_shape;
ALTER TABLE public.contractor_referral_benefit_claims
  ADD CONSTRAINT contractor_referral_benefit_claims_kind_shape CHECK (
    (kind = 'guarantee' AND appointment_id IS NOT NULL AND platform IS NULL AND proof IS NULL
       AND paid_cents IS NULL AND credit_cents IS NULL AND valuation_basis IS NULL)
    OR (kind = 'buyback' AND appointment_id IS NULL AND proof IS NULL AND paid_cents IS NULL
       AND platform IS NOT NULL AND platform IN ('website','facebook','referral','platform','other')
       AND credit_cents IS NOT NULL AND credit_cents > 0
       AND valuation_basis IS NOT NULL AND valuation_basis IN ('local','category','median'))),
  ADD CONSTRAINT contractor_referral_benefit_claims_status_shape CHECK (
    (status = 'pending' AND decision IS NULL AND decided_by IS NULL AND decided_at IS NULL
       AND redeemed_by IS NULL AND redeemed_at IS NULL)
    OR (status IN ('rejected','approved') AND decision IS NOT NULL AND decided_by IS NOT NULL AND decided_at IS NOT NULL
       AND redeemed_by IS NULL AND redeemed_at IS NULL)
    OR (status = 'redeemed' AND decision IS NOT NULL AND decided_by IS NOT NULL AND decided_at IS NOT NULL
       AND redeemed_by IS NOT NULL AND redeemed_at IS NOT NULL));
COMMENT ON COLUMN public.contractor_referral_benefit_claims.proof IS 'DEPRECATED: aucune preuve d''achat exigée (toujours NULL).';
COMMENT ON COLUMN public.contractor_referral_benefit_claims.paid_cents IS 'DEPRECATED: aucun prix payé exigé (toujours NULL); la valeur est dans credit_cents + valuation_basis.';

-- La valeur et sa base sont figées à la demande : immuables ensuite, pour quiconque.
CREATE FUNCTION public.guard_contractor_referral_benefit_valuation()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.credit_cents IS DISTINCT FROM OLD.credit_cents OR NEW.valuation_basis IS DISTINCT FROM OLD.valuation_basis
     OR NEW.kind <> OLD.kind OR NEW.platform IS DISTINCT FROM OLD.platform OR NEW.referral_id <> OLD.referral_id THEN
    RAISE EXCEPTION 'RB_VALUATION_FROZEN' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER contractor_referral_benefit_claims_valuation_frozen
  BEFORE UPDATE ON public.contractor_referral_benefit_claims
  FOR EACH ROW EXECUTE FUNCTION public.guard_contractor_referral_benefit_valuation();

CREATE FUNCTION public.rb_slug(p text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT btrim(regexp_replace(translate(lower(coalesce(p, '')),
    'àâäáãçéèêëíìîïñóòôöõúùûüýÿœæ', 'aaaaaceeeeiiiinooooouuuuyyoa'), '[^a-z0-9]+', '-', 'g'), '-')
$$;

-- Tarifs actifs et positifs du barème existant, en vigueur aujourd'hui.
CREATE FUNCTION public.rb_active_benchmarks()
RETURNS TABLE (category_slug text, market_slug text, cents integer) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT b.category_slug, b.market_slug, b.final_appointment_price_cents
  FROM public.appointment_pricing_benchmarks b
  WHERE b.is_active AND b.final_appointment_price_cents > 0
    AND b.effective_from <= current_date AND (b.effective_to IS NULL OR b.effective_to >= current_date)
$$;

-- Valeur équivalente d'un projet externe : service (FR/EN) + ville, sinon médiane du service,
-- sinon médiane globale. NULL si le barème ne contient aucun tarif : jamais de valeur inventée.
CREATE FUNCTION public.rb_external_project_value(_service text, _city text)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  s text := public.rb_slug(_service);
  ci text := public.rb_slug(_city);
  v_cat text;
  v_market text;
  v_cents double precision;
  v_basis text;
BEGIN
  IF s <> '' THEN
    SELECT x.category_slug INTO v_cat FROM (
      SELECT DISTINCT b.category_slug, 1 AS pri, length(b.category_slug) AS len
        FROM public.rb_active_benchmarks() b
       WHERE ('-' || s || '-') LIKE '%-' || b.category_slug || '-%'
      UNION ALL
      SELECT a.category_slug, 2, length(a.kw)
        FROM (VALUES
          ('toit','toiture'), ('couvreur','toiture'), ('roof','toiture'), ('shingle','toiture'), ('bardeau','toiture'),
          ('isol','isolation'), ('insulat','isolation'), ('entretoit','isolation'), ('attic','isolation'),
          ('thermopompe','thermopompe'), ('heat-pump','thermopompe'), ('heatpump','thermopompe'),
          ('gouttiere','gouttieres'), ('gutter','gouttieres'), ('eavestrough','gouttieres'),
          ('excavat','excavation'),
          ('pave','pave-uni'), ('paving','pave-uni'), ('interlock','pave-uni'),
          ('paysag','amenagement-paysager'), ('landscap','amenagement-paysager'),
          ('tonte','tonte-pelouse'), ('pelouse','tonte-pelouse'), ('gazon','tonte-pelouse'), ('lawn','tonte-pelouse'), ('mowing','tonte-pelouse')
        ) a(kw, category_slug)
       WHERE position(a.kw IN s) > 0
         AND EXISTS (SELECT 1 FROM public.rb_active_benchmarks() b WHERE b.category_slug = a.category_slug)
    ) x ORDER BY x.pri, x.len DESC, x.category_slug LIMIT 1;
  END IF;

  IF v_cat IS NOT NULL THEN
    IF ci <> '' THEN
      SELECT b.market_slug INTO v_market FROM public.rb_active_benchmarks() b
       WHERE b.category_slug = v_cat AND ('-' || ci || '-') LIKE '%-' || b.market_slug || '-%'
       ORDER BY position('-' || b.market_slug || '-' IN '-' || ci || '-'), length(b.market_slug) DESC, b.market_slug LIMIT 1;
    END IF;
    IF v_market IS NOT NULL THEN
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY b.cents::double precision) INTO v_cents
        FROM public.rb_active_benchmarks() b WHERE b.category_slug = v_cat AND b.market_slug = v_market;
      v_basis := 'local';
    END IF;
    IF v_cents IS NULL THEN
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY b.cents::double precision) INTO v_cents
        FROM public.rb_active_benchmarks() b WHERE b.category_slug = v_cat;
      v_basis := 'category';
    END IF;
  END IF;
  IF v_cents IS NULL THEN
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY b.cents::double precision) INTO v_cents
      FROM public.rb_active_benchmarks() b;
    v_basis := 'median';
  END IF;
  IF v_cents IS NULL OR round(v_cents) <= 0 THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('credit_cents', round(v_cents)::integer, 'valuation_basis', v_basis);
END $$;

CREATE OR REPLACE FUNCTION public.rb_claim_json(_claim_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT jsonb_build_object(
    'reference', lr.reference, 'kind', m.kind, 'status', m.status, 'appointment_id', m.appointment_id,
    'platform', m.platform, 'proof', m.proof, 'paid_cents', m.paid_cents, 'credit_cents', m.credit_cents,
    'valuation_basis', m.valuation_basis, 'reason', m.reason, 'decision', m.decision)
  FROM public.contractor_referral_benefit_claims m
  JOIN public.contractor_lead_referrals lr ON lr.id = m.referral_id
  WHERE m.id = _claim_id
$$;

CREATE OR REPLACE FUNCTION public.referral_benefit(p_action text, p_reference text DEFAULT '', p_data jsonb DEFAULT '{}'::jsonb)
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
  v_basis text;
  v_val jsonb;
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
               WHERE k NOT IN ('kind','reason','appointment_id','platform')) THEN
      RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023';
    END IF;
    v_kind := d->>'kind';
    v_reason := btrim(coalesce(d->>'reason', ''));
    -- Motif obligatoire pour la garantie; facultatif (automatique) pour un prospect externe.
    IF v_kind IS NULL OR v_kind NOT IN ('guarantee','buyback')
       OR (d ? 'reason' AND jsonb_typeof(d->'reason') <> 'string')
       OR (v_reason = '' AND v_kind = 'guarantee')
       OR (v_reason <> '' AND char_length(v_reason) NOT BETWEEN 10 AND 1000) THEN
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
      IF d ? 'platform'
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
      -- Tout prospect externe : source déclarée seulement, aucune preuve d'achat ni montant du navigateur.
      v_platform := d->>'platform';
      IF d ? 'appointment_id'
         OR jsonb_typeof(d->'platform') IS DISTINCT FROM 'string'
         OR v_platform NOT IN ('website','facebook','referral','platform','other') THEN
        RAISE EXCEPTION 'RB_INVALID_INPUT' USING ERRCODE = '22023';
      END IF;
      -- Valeur équivalente calculée par le serveur selon le barème existant, figée à la demande.
      v_val := public.rb_external_project_value(r.service_requested, r.city_or_postal);
      IF v_val IS NULL THEN RAISE EXCEPTION 'RB_VALUATION_UNAVAILABLE' USING ERRCODE = 'P0001'; END IF;
      v_credit := (v_val->>'credit_cents')::integer;
      v_basis := v_val->>'valuation_basis';
      IF v_reason = '' THEN
        v_reason := 'Prospect externe (' || v_platform || ') : valeur estimée automatiquement par Clara.';
      END IF;
    END IF;

    INSERT INTO public.contractor_referral_benefit_claims
      (referral_id, contractor_id, requested_by, kind, reason, appointment_id, platform, credit_cents, valuation_basis)
    VALUES (r.id, v_company, v_uid, v_kind, v_reason, v_appt, v_platform, v_credit, v_basis)
    RETURNING id INTO v_claim;
    INSERT INTO public.contractor_referral_benefit_events
      (claim_id, action, actor_user_id, actor_kind, from_status, to_status, note, credit_cents, valuation_basis, profile_verified)
    VALUES (v_claim, 'request', v_uid, 'contractor', 'none', 'pending', v_reason, v_credit, v_basis, true);
    RETURN jsonb_build_object('status', 'pending', 'credit_cents', v_credit, 'valuation_basis', v_basis);
  END IF;

  ---------------------------------------------------------------- administration
  IF NOT v_admin THEN RAISE EXCEPTION 'RB_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(d) k WHERE k NOT IN ('decision')) THEN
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
      -- Prospect externe : la valeur figée à la demande devient le crédit; aucun rendez-vous ni contrat exigé.
      v_credit := m.credit_cents;
      IF v_credit IS NULL OR v_credit <= 0 OR m.valuation_basis IS NULL THEN
        RAISE EXCEPTION 'RB_NOT_ELIGIBLE' USING ERRCODE = 'P0001';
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
    (claim_id, action, actor_user_id, actor_kind, from_status, to_status, note, credit_cents, valuation_basis, profile_verified, consent_version)
  VALUES (m.id, v_action, v_uid, 'admin', m.status, v_to, v_note, v_credit, m.valuation_basis,
          CASE WHEN v_action = 'approve' THEN true END,
          CASE WHEN v_action = 'approve' THEN v_consent_version END);
  RETURN public.rb_claim_json(m.id);
END $rb$;

REVOKE ALL ON FUNCTION public.referral_benefit(text, text, jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.referral_benefit(text, text, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.rb_claim_json(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rb_slug(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rb_active_benchmarks() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rb_external_project_value(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_contractor_referral_benefit_valuation() FROM PUBLIC, anon, authenticated;
