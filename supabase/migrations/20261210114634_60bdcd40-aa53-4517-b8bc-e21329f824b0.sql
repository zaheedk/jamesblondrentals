DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.booking_validate_reservation_json(jsonb,jsonb)'::regprocedure) INTO definition;
 definition=replace(definition,'jsonb_object_keys(p) k WHERE k NOT IN','jsonb_object_keys(p) AS keys(key) WHERE keys.key NOT IN');
 definition=replace(definition,'jsonb_object_keys(e) k WHERE k NOT IN','jsonb_object_keys(e) AS keys(key) WHERE keys.key NOT IN');
 definition=replace(definition,'count(DISTINCT e->>''id'') FROM jsonb_array_elements(COALESCE(p->''extra_fees'',''[]''::jsonb)) e','count(DISTINCT fees.value->>''id'') FROM jsonb_array_elements(COALESCE(p->''extra_fees'',''[]''::jsonb)) AS fees(value)');
 definition=replace(definition,'count(DISTINCT d->>''id'') FROM jsonb_array_elements(_drivers) d','count(DISTINCT drivers.value->>''id'') FROM jsonb_array_elements(_drivers) AS drivers(value)');
 EXECUTE definition;
END $$;