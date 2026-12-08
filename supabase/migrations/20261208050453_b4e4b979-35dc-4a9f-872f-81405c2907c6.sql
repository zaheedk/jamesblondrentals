DO $tests$
BEGIN
 IF public.booking_format_reservation_number('AKL',4000) <> 'AKL-04000' THEN RAISE EXCEPTION 'First reservation number regression'; END IF;
 IF public.booking_format_reservation_number('AKL',4001) <> 'AKL-04001' THEN RAISE EXCEPTION 'Next reservation number regression'; END IF;
 IF public.booking_format_reservation_number('WLG',4000) <> 'WLG-04000' THEN RAISE EXCEPTION 'Location prefix regression'; END IF;
 IF public.booking_format_reservation_number('AKL',99999) <> 'AKL-99999' THEN RAISE EXCEPTION 'Five digit upper limit regression'; END IF;
 IF has_sequence_privilege('authenticated','public.booking_reservation_display_seq','USAGE') OR has_function_privilege('anon','public.booking_reservation_save(uuid,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Numbering permission regression'; END IF;
 IF pg_get_functiondef('public.booking_reservation_save(uuid,jsonb)'::regprocedure) NOT LIKE '%public.booking_next_reservation_number(r.pickup_location_id)%' THEN RAISE EXCEPTION 'Save numbering regression'; END IF;
END; $tests$;