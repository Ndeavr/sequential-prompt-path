-- STAGED — ne pas appliquer sans autorisation explicite (sauvegarde + préflight).
-- Présence IA 12 mois incluse dans un forfait payant : droit daté du premier
-- paiement signé (LIVE) d'une session `annual_presence = bundled_with_plan`.
-- Aucune écriture dans contractor_activation_ledger : pas de fausse activation 350 $.
CREATE OR REPLACE FUNCTION public.plan_bundled_presence_status(_contractor_id uuid, _include_test boolean DEFAULT false)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'valid', coalesce(max(e.received_at + interval '12 months') > now(), false),
    'first_paid_at', min(e.received_at),
    'valid_until', max(e.received_at + interval '12 months'))
  FROM public.stripe_webhook_events e
  WHERE e.contractor_id = _contractor_id
    AND e.event_type IN ('checkout.session.completed', 'checkout.session.async_payment_succeeded')
    AND (e.livemode = true OR (_include_test AND e.livemode = false))
    AND e.payload->'data'->'object'->>'payment_status' = 'paid'
    AND e.payload->'data'->'object'->>'mode' = 'subscription'
    AND lower(e.payload->'data'->'object'->>'currency') = 'cad'
    AND (e.payload->'data'->'object'->>'amount_subtotal')::bigint > 0
    AND e.payload->'data'->'object'->'metadata'->>'annual_presence' = 'bundled_with_plan'
$$;
REVOKE ALL ON FUNCTION public.plan_bundled_presence_status(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_bundled_presence_status(uuid, boolean) TO service_role;
-- Étape suivante (même migration, après revue) : annual_presence_decision() retourne
-- required=false, reason='valid_annual_presence' quand plan_bundled_presence_status().valid,
-- et contractor_plan_code() retourne 'presence' dans ce même cas.
