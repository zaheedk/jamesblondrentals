DO $$ DECLARE definition text; needle text; BEGIN
 definition=pg_get_functiondef('public.booking_reservation_save(uuid,jsonb)'::regprocedure);
 needle=$n$IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not found'; END IF;$n$;
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Booking save definition changed'; END IF;
 EXECUTE replace(definition,needle,needle||chr(10)||$n$ IF old.interim_id IS NOT NULL OR old.source LIKE 'rcm-import-%' THEN RAISE EXCEPTION 'Use customer maintenance; original dates and allocation are protected'; END IF;$n$);
END $$;