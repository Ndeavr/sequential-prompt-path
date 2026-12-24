CREATE TABLE public.pay_it_forward_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('homeowner','contractor')),
  user_id uuid NOT NULL,
  contractor_id uuid NOT NULL REFERENCES public.contractors(id) ON DELETE CASCADE,
  homeowner_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (appointment_id, side)
);
CREATE INDEX pay_it_forward_consents_contractor_idx ON public.pay_it_forward_consents (contractor_id);

CREATE TABLE public.pay_it_forward_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  author_side text NOT NULL CHECK (author_side IN ('homeowner','contractor')),
  author_user_id uuid NOT NULL,
  contractor_id uuid NOT NULL REFERENCES public.contractors(id) ON DELETE CASCADE,
  homeowner_user_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 20 AND 600),
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved','under_review','removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (appointment_id, author_side)
);
CREATE INDEX pay_it_forward_comments_about_contractor_idx
  ON public.pay_it_forward_comments (contractor_id, created_at DESC, id DESC)
  WHERE author_side = 'homeowner' AND status = 'approved';
CREATE INDEX pay_it_forward_comments_about_homeowner_idx
  ON public.pay_it_forward_comments (homeowner_user_id, created_at DESC, id DESC)
  WHERE author_side = 'contractor' AND status = 'approved';

CREATE TABLE public.pay_it_forward_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NOT NULL REFERENCES public.pay_it_forward_comments(id) ON DELETE CASCADE,
  reporter_user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('report','contest')),
  reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','restored','removed')),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (comment_id, reporter_user_id)
);
CREATE INDEX pay_it_forward_reports_open_idx ON public.pay_it_forward_reports (created_at) WHERE status = 'open';

REVOKE ALL ON public.pay_it_forward_consents, public.pay_it_forward_comments, public.pay_it_forward_reports FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.pay_it_forward_consents, public.pay_it_forward_comments, public.pay_it_forward_reports TO service_role;
ALTER TABLE public.pay_it_forward_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pay_it_forward_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pay_it_forward_reports ENABLE ROW LEVEL SECURITY;

-- Automated moderation rules (no text ever leaves the database).
CREATE FUNCTION public.pif_moderation_reason(p_body text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN p_body IS NULL OR char_length(btrim(p_body)) < 20 THEN 'too_short'
    WHEN char_length(btrim(p_body)) > 600 THEN 'too_long'
    WHEN p_body ~* '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}' THEN 'personal_data'
    WHEN p_body ~* '(https?://|www\.|\.(com|ca|net|org|io|quebec)\M)' THEN 'personal_data'
    WHEN p_body ~ '(\+?1[ .-]?)?\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}' THEN 'personal_data'
    WHEN p_body ~ '[0-9]{7,}' THEN 'personal_data'
    WHEN p_body ~* '\m[a-z][0-9][a-z][ -]?[0-9][a-z][0-9]\M' THEN 'personal_data'
    WHEN p_body ~* '\m[0-9]{1,5},?\s+(rue|avenue|av\.|boul\.?|boulevard|chemin|rang|mont[ée]e|street|road|drive|blvd)\M' THEN 'personal_data'
    WHEN p_body ~* '(^|\s)@[[:alnum:]_]{2,}' THEN 'personal_data'
    WHEN p_body ~* '\m(connard|connasse|salope|salaud|pute|encul[ée]s?|trou de cul|crosseur|crosseuse|n[èe]gre|tapette|asshole|bitch|fuck[a-z]*|bastard|retard|faggot|nigg[a-z]*)\M' THEN 'abusive'
    WHEN p_body ~* '\m(voleur|voleuse|fraudeur|fraudeuse|escroc|arnaqueur|arnaqueuse|criminel|criminelle|thief|scammer|fraudster|crook|criminal)\M' THEN 'accusation'
    WHEN p_body ~* '(je vais (te|vous|le|la) (tuer|frapper|retrouver)|i will (kill|hurt|find) (you|him|her))' THEN 'threat'
    ELSE NULL
  END
$$;

-- Caller's verified role in a real appointment. Raises for third parties and self-dealing.
CREATE FUNCTION public.pif_context(p_appointment_id uuid,
  OUT side text, OUT contractor_id uuid, OUT homeowner_user_id uuid, OUT completed boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); a record;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'PIF_AUTH_REQUIRED' USING ERRCODE = '42501'; END IF;
  SELECT ap.homeowner_user_id AS h, ap.contractor_id AS c, ap.status::text AS st, ap.completed_at,
         ap.contractor_confirmed, ap.scheduled_at, c.user_id AS cu
    INTO a
    FROM public.appointments ap JOIN public.contractors c ON c.id = ap.contractor_id
   WHERE ap.id = p_appointment_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'PIF_NOT_PARTICIPANT' USING ERRCODE = '42501'; END IF;
  IF a.h = a.cu THEN RAISE EXCEPTION 'PIF_SELF' USING ERRCODE = '42501'; END IF;
  IF v_uid = a.h THEN side := 'homeowner';
  ELSIF v_uid = a.cu THEN side := 'contractor';
  ELSE RAISE EXCEPTION 'PIF_NOT_PARTICIPANT' USING ERRCODE = '42501';
  END IF;
  contractor_id := a.c;
  homeowner_user_id := a.h;
  completed := a.st = 'completed' AND a.completed_at IS NOT NULL AND a.completed_at <= now()
               AND COALESCE(a.contractor_confirmed, false)
               AND (a.scheduled_at IS NULL OR a.scheduled_at <= now());
END $$;

-- Deterministic last three admissible comments about one party.
CREATE FUNCTION public.pif_top3(p_about text, p_contractor_id uuid, p_homeowner_user_id uuid)
RETURNS TABLE (comment_id uuid, body text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT cm.id, cm.body
    FROM public.pay_it_forward_comments cm
    JOIN public.appointments ap ON ap.id = cm.appointment_id
     AND ap.status = 'completed' AND ap.completed_at IS NOT NULL
     AND ap.contractor_id = cm.contractor_id AND ap.homeowner_user_id = cm.homeowner_user_id
   WHERE cm.status = 'approved'
     AND ((p_about = 'contractor' AND cm.author_side = 'homeowner' AND cm.contractor_id = p_contractor_id)
       OR (p_about = 'homeowner' AND cm.author_side = 'contractor' AND cm.homeowner_user_id = p_homeowner_user_id))
     AND (SELECT count(*) FROM public.pay_it_forward_consents k
           WHERE k.appointment_id = cm.appointment_id
             AND k.contractor_id = cm.contractor_id
             AND k.homeowner_user_id = cm.homeowner_user_id) = 2
   ORDER BY cm.created_at DESC, cm.id DESC
   LIMIT 3
$$;

-- Verifies the caller's real viewing context and returns the party being viewed.
CREATE FUNCTION public.pif_view_scope(p_about text, p_ref uuid,
  OUT contractor_id uuid, OUT homeowner_user_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_owner uuid; a record;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'PIF_AUTH_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_about = 'contractor' THEN
    SELECT c.user_id INTO v_owner FROM public.contractors c WHERE c.id = p_ref;
    IF NOT FOUND THEN RAISE EXCEPTION 'PIF_NO_CONTEXT' USING ERRCODE = '42501'; END IF;
    IF v_owner = v_uid THEN RAISE EXCEPTION 'PIF_SELF' USING ERRCODE = '42501'; END IF;
    IF NOT (
      EXISTS (SELECT 1 FROM public.match_evaluations me WHERE me.user_id = v_uid AND me.contractor_id = p_ref)
      OR EXISTS (SELECT 1 FROM public.matches m JOIN public.leads l ON l.id = m.lead_id
                  WHERE l.owner_profile_id = v_uid AND m.contractor_id = p_ref)
    ) THEN RAISE EXCEPTION 'PIF_NO_CONTEXT' USING ERRCODE = '42501'; END IF;
    contractor_id := p_ref;
  ELSIF p_about = 'homeowner' THEN
    SELECT ap.homeowner_user_id AS h, ap.status::text AS st, c.user_id AS cu INTO a
      FROM public.appointments ap JOIN public.contractors c ON c.id = ap.contractor_id
     WHERE ap.id = p_ref;
    IF NOT FOUND OR a.cu IS DISTINCT FROM v_uid OR a.st NOT IN ('requested','under_review') THEN
      RAISE EXCEPTION 'PIF_NO_CONTEXT' USING ERRCODE = '42501';
    END IF;
    IF a.h = v_uid THEN RAISE EXCEPTION 'PIF_SELF' USING ERRCODE = '42501'; END IF;
    homeowner_user_id := a.h;
  ELSE
    RAISE EXCEPTION 'PIF_NO_CONTEXT' USING ERRCODE = '42501';
  END IF;
END $$;

CREATE FUNCTION public.pif_status(p_appointment_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c record;
BEGIN
  SELECT * INTO c FROM public.pif_context(p_appointment_id);
  RETURN jsonb_build_object(
    'side', c.side,
    'completed', c.completed,
    'consented', EXISTS (SELECT 1 FROM public.pay_it_forward_consents k
                          WHERE k.appointment_id = p_appointment_id AND k.side = c.side
                            AND k.user_id = auth.uid() AND k.contractor_id = c.contractor_id
                            AND k.homeowner_user_id = c.homeowner_user_id),
    'commented', EXISTS (SELECT 1 FROM public.pay_it_forward_comments m
                          WHERE m.appointment_id = p_appointment_id AND m.author_side = c.side));
END $$;

CREATE FUNCTION public.pif_consent(p_appointment_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c record;
BEGIN
  SELECT * INTO c FROM public.pif_context(p_appointment_id);
  IF NOT c.completed THEN RAISE EXCEPTION 'PIF_NOT_COMPLETED' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.pay_it_forward_consents (appointment_id, side, user_id, contractor_id, homeowner_user_id)
  VALUES (p_appointment_id, c.side, auth.uid(), c.contractor_id, c.homeowner_user_id)
  ON CONFLICT (appointment_id, side) DO NOTHING;
  RETURN jsonb_build_object('consented', true);
END $$;

CREATE FUNCTION public.pif_submit_comment(p_appointment_id uuid, p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c record; v_body text; v_reason text;
BEGIN
  SELECT * INTO c FROM public.pif_context(p_appointment_id);
  IF NOT c.completed THEN RAISE EXCEPTION 'PIF_NOT_COMPLETED' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.pay_it_forward_consents k
                  WHERE k.appointment_id = p_appointment_id AND k.side = c.side AND k.user_id = auth.uid()
                    AND k.contractor_id = c.contractor_id AND k.homeowner_user_id = c.homeowner_user_id) THEN
    RAISE EXCEPTION 'PIF_CONSENT_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.pay_it_forward_comments m
              WHERE m.appointment_id = p_appointment_id AND m.author_side = c.side) THEN
    RAISE EXCEPTION 'PIF_ALREADY_SUBMITTED' USING ERRCODE = '23505';
  END IF;
  v_body := regexp_replace(btrim(COALESCE(p_body, '')), '\s+', ' ', 'g');
  v_reason := public.pif_moderation_reason(v_body);
  IF v_reason IS NOT NULL THEN
    RAISE EXCEPTION 'PIF_MODERATION:%', v_reason USING ERRCODE = '22023';
  END IF;
  BEGIN
    INSERT INTO public.pay_it_forward_comments (appointment_id, author_side, author_user_id, contractor_id, homeowner_user_id, body)
    VALUES (p_appointment_id, c.side, auth.uid(), c.contractor_id, c.homeowner_user_id, v_body);
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'PIF_ALREADY_SUBMITTED' USING ERRCODE = '23505';
  END;
  RETURN jsonb_build_object('received', true);
END $$;

CREATE FUNCTION public.pif_recent_about_contractor(p_contractor_id uuid)
RETURNS TABLE (comment text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s record;
BEGIN
  SELECT * INTO s FROM public.pif_view_scope('contractor', p_contractor_id);
  RETURN QUERY SELECT t.body FROM public.pif_top3('contractor', s.contractor_id, NULL) t;
END $$;

CREATE FUNCTION public.pif_recent_about_homeowner(p_appointment_id uuid)
RETURNS TABLE (comment text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s record;
BEGIN
  SELECT * INTO s FROM public.pif_view_scope('homeowner', p_appointment_id);
  RETURN QUERY SELECT t.body FROM public.pif_top3('homeowner', NULL, s.homeowner_user_id) t;
END $$;

CREATE FUNCTION public.pif_report(p_about text, p_ref uuid, p_body_sha256 text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; v_id uuid;
BEGIN
  SELECT * INTO s FROM public.pif_view_scope(p_about, p_ref);
  SELECT t.comment_id INTO v_id
    FROM public.pif_top3(p_about, s.contractor_id, s.homeowner_user_id) t
   WHERE encode(sha256(convert_to(t.body, 'UTF8')), 'hex') = lower(COALESCE(p_body_sha256, ''))
   LIMIT 1;
  IF v_id IS NULL THEN RAISE EXCEPTION 'PIF_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.pay_it_forward_reports (comment_id, reporter_user_id, kind, reason)
  VALUES (v_id, auth.uid(), 'report', NULLIF(left(btrim(COALESCE(p_reason, '')), 500), ''))
  ON CONFLICT (comment_id, reporter_user_id) DO NOTHING;
  UPDATE public.pay_it_forward_comments SET status = 'under_review', updated_at = now()
   WHERE id = v_id AND status = 'approved';
  RETURN jsonb_build_object('received', true);
END $$;

-- The party a comment is about can contest it without ever seeing it.
CREATE FUNCTION public.pif_contest(p_appointment_id uuid, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c record; v_id uuid;
BEGIN
  SELECT * INTO c FROM public.pif_context(p_appointment_id);
  SELECT m.id INTO v_id FROM public.pay_it_forward_comments m
   WHERE m.appointment_id = p_appointment_id AND m.author_side <> c.side
     AND m.status IN ('approved','under_review');
  IF v_id IS NOT NULL THEN
    INSERT INTO public.pay_it_forward_reports (comment_id, reporter_user_id, kind, reason)
    VALUES (v_id, auth.uid(), 'contest', NULLIF(left(btrim(COALESCE(p_reason, '')), 500), ''))
    ON CONFLICT (comment_id, reporter_user_id) DO NOTHING;
    UPDATE public.pay_it_forward_comments SET status = 'under_review', updated_at = now()
     WHERE id = v_id AND status = 'approved';
  END IF;
  RETURN jsonb_build_object('received', true);
END $$;

CREATE FUNCTION public.pif_admin_open_reports()
RETURNS TABLE (report_id uuid, kind text, reason text, reported_at timestamptz, comment_id uuid, about text, body text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'PIF_ADMIN_ONLY' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT r.id, r.kind, r.reason, r.created_at, m.id,
           CASE m.author_side WHEN 'homeowner' THEN 'contractor' ELSE 'homeowner' END, m.body
      FROM public.pay_it_forward_reports r JOIN public.pay_it_forward_comments m ON m.id = r.comment_id
     WHERE r.status = 'open'
     ORDER BY r.created_at, r.id
     LIMIT 100;
END $$;

CREATE FUNCTION public.pif_admin_resolve(p_report_id uuid, p_decision text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_comment uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'PIF_ADMIN_ONLY' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('restore','remove') THEN RAISE EXCEPTION 'PIF_BAD_DECISION' USING ERRCODE = '22023'; END IF;
  SELECT r.comment_id INTO v_comment FROM public.pay_it_forward_reports r
   WHERE r.id = p_report_id AND r.status = 'open' FOR UPDATE;
  IF v_comment IS NULL THEN RAISE EXCEPTION 'PIF_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.pay_it_forward_reports
     SET status = CASE p_decision WHEN 'restore' THEN 'restored' ELSE 'removed' END,
         resolved_by = auth.uid(), resolved_at = now()
   WHERE comment_id = v_comment AND status = 'open';
  UPDATE public.pay_it_forward_comments
     SET status = CASE p_decision WHEN 'restore' THEN 'approved' ELSE 'removed' END, updated_at = now()
   WHERE id = v_comment AND status = 'under_review';
  RETURN jsonb_build_object('resolved', true);
END $$;

REVOKE ALL ON FUNCTION public.pif_moderation_reason(text), public.pif_context(uuid), public.pif_top3(text, uuid, uuid),
  public.pif_view_scope(text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pif_status(uuid), public.pif_consent(uuid), public.pif_submit_comment(uuid, text),
  public.pif_recent_about_contractor(uuid), public.pif_recent_about_homeowner(uuid),
  public.pif_report(text, uuid, text, text), public.pif_contest(uuid, text),
  public.pif_admin_open_reports(), public.pif_admin_resolve(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pif_status(uuid), public.pif_consent(uuid), public.pif_submit_comment(uuid, text),
  public.pif_recent_about_contractor(uuid), public.pif_recent_about_homeowner(uuid),
  public.pif_report(text, uuid, text, text), public.pif_contest(uuid, text),
  public.pif_admin_open_reports(), public.pif_admin_resolve(uuid, text) TO authenticated, service_role;