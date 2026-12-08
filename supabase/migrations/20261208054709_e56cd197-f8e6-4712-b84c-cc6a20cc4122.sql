DO $fix$
DECLARE definition text;
BEGIN
  definition=pg_get_functiondef('public.booking_validate_reservation_json(jsonb,jsonb)'::regprocedure);
  IF strpos(definition,'SELECT count(DISTINCT d->>''id'') FROM jsonb_array_elements(_drivers) d')=0 THEN RAISE EXCEPTION 'Driver validation changed; correction stopped safely'; END IF;
  EXECUTE replace(definition,'SELECT count(DISTINCT d->>''id'') FROM jsonb_array_elements(_drivers) d','SELECT count(DISTINCT item->>''id'') FROM jsonb_array_elements(_drivers) item');
END; $fix$;
REVOKE ALL ON FUNCTION public.booking_validate_reservation_json(jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_validate_reservation_json(jsonb,jsonb) TO service_role;

DO $verify$
DECLARE rejected boolean; definition text; driver jsonb := jsonb_build_object('id','00000000-0000-4000-8000-000000000001','last_name','Driver','first_name','Alex','email','alex@example.com','licence_lifetime',false,'mailing_list',false);
BEGIN
  PERFORM public.booking_validate_reservation_json(jsonb_build_object('brand','James Blond Rentals','travellers',2,'customer_mailing_list',false),jsonb_build_array(driver));
  rejected=false;
  BEGIN PERFORM public.booking_validate_reservation_json('{}'::jsonb,(SELECT jsonb_agg(driver) FROM generate_series(1,9))); EXCEPTION WHEN others THEN rejected=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Nine additional drivers were accepted'; END IF;
  rejected=false;
  BEGIN PERFORM public.booking_validate_reservation_json(jsonb_build_object('unsupported','value'),'[]'::jsonb); EXCEPTION WHEN others THEN rejected=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Unsupported booking field was accepted'; END IF;
  rejected=false;
  BEGIN PERFORM public.booking_validate_reservation_json('{}'::jsonb,jsonb_build_array(driver||jsonb_build_object('last_name',''))); EXCEPTION WHEN others THEN rejected=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Blank additional driver surname was accepted'; END IF;
  definition=pg_get_functiondef('public.booking_reservation_save(uuid,jsonb)'::regprocedure);
  IF definition NOT LIKE '%PERFORM public.booking_validate_reservation_json(r.form_data,r.additional_drivers);%' OR definition NOT LIKE '%form_data=r.form_data,additional_drivers=r.additional_drivers%' OR definition NOT LIKE '%old.additional_drivers<>r.additional_drivers%' THEN RAISE EXCEPTION 'Reservation save does not retain and validate all new fields'; END IF;
  IF has_function_privilege('anon','public.booking_reservation_save(uuid,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.booking_validate_reservation_json(jsonb,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Booking validation permission regression'; END IF;
  IF EXISTS(SELECT 1 FROM public.booking_reservations WHERE form_data IS NULL OR additional_drivers IS NULL) THEN RAISE EXCEPTION 'Booking form defaults are missing'; END IF;
END; $verify$;