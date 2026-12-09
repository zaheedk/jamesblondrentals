DO $do$ DECLARE src text; BEGIN
 src := pg_get_functiondef('public.booking_validate_reservation_json(jsonb,jsonb)'::regprocedure);
 IF position($$k NOT IN ('id','quantity')$$ IN src)=0 THEN RAISE EXCEPTION 'validator shape changed'; END IF;
 src := replace(src, $$k NOT IN ('id','quantity')$$, $$k NOT IN ('id','quantity','unit_price')) OR (e ? 'unit_price' AND (jsonb_typeof(e->'unit_price') IS DISTINCT FROM 'number' OR abs((e->>'unit_price')::numeric)>100000 OR (e->>'unit_price')::numeric<>round((e->>'unit_price')::numeric,2))$$);
 EXECUTE src;
END $do$;