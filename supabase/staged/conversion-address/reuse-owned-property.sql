-- Replace only the existing property selection; keep signature, grants,
-- idempotency, transactions, caps and all historical rows unchanged.
DO $migration$
DECLARE
  original text;
  updated text;
BEGIN
  SELECT pg_get_functiondef('public.create_estimator_project(uuid,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,numeric,numeric,text,jsonb)'::regprocedure) INTO original;
  IF md5(original) <> 'a9e9bb9b6efc3cc752599c6d0e07843f' THEN
    RAISE EXCEPTION 'create_estimator_project_preflight_changed';
  END IF;
  updated := replace(original, $old$  SELECT id INTO v_property_id
  FROM public.properties
  WHERE user_id = p_user_id AND normalized_address = p_normalized_address
  ORDER BY created_at ASC LIMIT 1;$old$, $new$  IF nullif(p_payload #>> '{address_confirmation,property_id}', '') IS NOT NULL THEN
    SELECT id INTO v_property_id FROM public.properties
    WHERE user_id = p_user_id
      AND id = (p_payload #>> '{address_confirmation,property_id}')::uuid;
    IF v_property_id IS NULL THEN RAISE EXCEPTION 'property_owner_mismatch'; END IF;
  ELSE
    SELECT id INTO v_property_id
    FROM public.properties
    WHERE user_id = p_user_id AND normalized_address = p_normalized_address
    ORDER BY created_at ASC LIMIT 1;
  END IF;$new$);
  IF updated = original THEN RAISE EXCEPTION 'create_estimator_project_selection_missing'; END IF;
  EXECUTE updated;
END;
$migration$;