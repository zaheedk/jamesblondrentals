DO $$ DECLARE definition text; original text; BEGIN
 SELECT pg_get_functiondef('public.booking_staff_save(uuid,uuid,integer,jsonb)'::regprocedure) INTO definition;
 original := 'IF k NOT IN (''overview'',''reservations'',''daily-activity'',''reports'',''vehicles'',''vehicle-status'',''compliance'',''system-setup'',''system-parameters'',''company'',''locations'',''category-types'',''categories'',''agencies'',''extras'',''staff'') OR jsonb_typeof(nextrow.menus->k)<>''boolean'' THEN RAISE EXCEPTION ''Invalid menu access''; END IF;';
 IF strpos(definition,original)=0 THEN RAISE EXCEPTION 'Staff menu validation changed; review before applying'; END IF;
 definition := replace(definition,original,'IF (k NOT IN (''overview'',''reservations'',''daily-activity'',''reports'',''vehicles'',''vehicle-status'',''compliance'',''system-setup'',''system-parameters'',''company'',''locations'',''category-types'',''categories'',''agencies'',''extras'',''staff'') AND k !~ ''^(reservation|report|fleet|setup):[a-z][a-z0-9_-]{0,79}$'') OR jsonb_typeof(nextrow.menus->k)<>''boolean'' THEN RAISE EXCEPTION ''Invalid menu access''; END IF;');
 EXECUTE definition;
END $$;