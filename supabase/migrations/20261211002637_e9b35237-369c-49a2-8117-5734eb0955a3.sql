DO $do$ DECLARE src text; BEGIN
 src := pg_get_functiondef('public.booking_validate_reservation_json(jsonb,jsonb)'::regprocedure);
 IF position($$keys.key NOT IN ('discount_id','insurance_id','mileage_id','extra_fees','agent_collects')$$ IN src)=0 THEN RAISE EXCEPTION 'validator shape changed'; END IF;
 src := replace(src, $$keys.key NOT IN ('discount_id','insurance_id','mileage_id','extra_fees','agent_collects')) THEN RAISE EXCEPTION 'Unsupported pricing selection'; END IF;$$,
  $$keys.key NOT IN ('discount_id','insurance_id','mileage_id','extra_fees','agent_collects','skipped_fees')) THEN RAISE EXCEPTION 'Unsupported pricing selection'; END IF;
  IF p ? 'skipped_fees' AND (jsonb_typeof(p->'skipped_fees') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'skipped_fees')>10 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p->'skipped_fees') a WHERE jsonb_typeof(a) IS DISTINCT FROM 'string' OR a#>>'{}' !~ '^[0-9a-fA-F-]{36}$')) THEN RAISE EXCEPTION 'Check removed fees'; END IF;$$);
 EXECUTE src;
END $do$;