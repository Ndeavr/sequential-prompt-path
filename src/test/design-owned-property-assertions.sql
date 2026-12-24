-- Run only against the synthetic isolated fixture, never production.
DO $test$
DECLARE
  first_result jsonb;
  replay jsonb;
  rejected boolean := false;
BEGIN
  first_result := public.create_estimator_project('22222222-2222-2222-2222-222222222222','synthetic-owned-key','renovation-generale','Painting','Painting','alex_chat','test','123 rue Exemple','123 rue exemple','Laval',null,null,null,'maison',0,5000,'normal','{"address_confirmation":{"property_id":"11111111-1111-1111-1111-111111111111","provenance":"profile","geocode_status":"pending"}}');
  IF (SELECT count(*) FROM properties) <> 1 THEN RAISE EXCEPTION 'duplicate_property'; END IF;
  IF NOT EXISTS(SELECT 1 FROM projects WHERE property_id='11111111-1111-1111-1111-111111111111') THEN RAISE EXCEPTION 'owned_property_not_reused'; END IF;
  replay := public.create_estimator_project('22222222-2222-2222-2222-222222222222','synthetic-owned-key','renovation-generale','Painting','Painting','alex_chat','test','123 rue Exemple','123 rue exemple','Laval',null,null,null,'maison',0,5000,'normal','{"address_confirmation":{"property_id":"11111111-1111-1111-1111-111111111111"}}');
  IF replay->>'project_id' <> first_result->>'project_id' OR (SELECT count(*) FROM projects) <> 1 THEN RAISE EXCEPTION 'idempotency_failed'; END IF;
  BEGIN
    PERFORM public.create_estimator_project('33333333-3333-3333-3333-333333333333','synthetic-other-key','renovation-generale','Painting','Painting','alex_chat','test','123 rue Exemple','123 rue exemple','Laval',null,null,null,'maison',0,5000,'normal','{"address_confirmation":{"property_id":"11111111-1111-1111-1111-111111111111"}}');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'property_owner_mismatch' THEN RAISE; END IF;
    rejected := true;
  END;
  IF NOT rejected OR (SELECT count(*) FROM projects) <> 1 OR (SELECT count(*) FROM leads) <> 1 THEN RAISE EXCEPTION 'owner_gate_failed'; END IF;
  PERFORM public.create_estimator_project('33333333-3333-3333-3333-333333333333','synthetic-manual-key','renovation-generale','Painting','Painting','alex_chat','test','456 rue Exemple','456 rue exemple','Montréal',null,null,null,'maison',0,5000,'normal','{"address_confirmation":{"provenance":"manual","geocode_status":"pending"}}');
  IF NOT EXISTS(SELECT 1 FROM properties WHERE address='456 rue Exemple' AND latitude IS NULL AND longitude IS NULL) THEN RAISE EXCEPTION 'manual_coordinates_invented'; END IF;
  IF has_function_privilege('anon','public.create_estimator_project(uuid,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,numeric,numeric,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'anon_grant_widened'; END IF;
  IF NOT has_function_privilege('service_role','public.create_estimator_project(uuid,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,numeric,numeric,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'service_access_lost'; END IF;
  RAISE NOTICE 'PASS: owned reuse without normalization, idempotency, other-owner rejection, manual null coordinates, preserved grants';
END;
$test$;