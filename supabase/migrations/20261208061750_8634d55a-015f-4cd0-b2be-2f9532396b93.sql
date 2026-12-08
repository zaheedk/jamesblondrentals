DO $migration$
DECLARE definition text; marker text := 'spec:=specs->_kind;'; extra text := $spec$specs:=specs || '{"rate_discount":{"code":false,"fields":{"pickup_location":{"type":"text","required":true},"dropoff_location":{"type":"text","required":true},"category_name":{"type":"text","required":true},"rate":{"type":"number","required":true,"min":0,"max":100},"web_discount":{"type":"boolean","nullable":true},"min_days":{"type":"number","min":1,"max":36500,"integer":true},"max_days":{"type":"number","min":1,"max":36500,"integer":true},"booking_from":{"type":"date"},"booking_to":{"type":"date"},"pickup_from":{"type":"date"},"dropoff_to":{"type":"date"},"campaign_code":{"type":"text"},"source_row":{"type":"number","min":1,"max":1000000,"integer":true},"source_year":{"type":"number","min":1900,"max":9999,"integer":true}}}}'::jsonb;
$spec$; validation text := $validation$
 IF _kind='rate_discount' THEN
 IF trim(d->>'pickup_location')='' OR trim(d->>'dropoff_location')='' OR trim(d->>'category_name')='' THEN RAISE EXCEPTION 'Discount location and category are required'; END IF;
 IF (d->>'min_days')::integer>(d->>'max_days')::integer THEN RAISE EXCEPTION 'Maximum days must be at least minimum days'; END IF;
 IF (coalesce(d->>'booking_from','')='') IS DISTINCT FROM (coalesce(d->>'booking_to','')='') OR (coalesce(d->>'pickup_from','')='') IS DISTINCT FROM (coalesce(d->>'dropoff_to','')='') THEN RAISE EXCEPTION 'Complete both dates or leave both blank'; END IF;
 IF nullif(d->>'booking_to','')::date<nullif(d->>'booking_from','')::date OR nullif(d->>'dropoff_to','')::date<nullif(d->>'pickup_from','')::date THEN RAISE EXCEPTION 'Date ranges must end on or after their start'; END IF;
 END IF;
$validation$;
BEGIN
 definition:=pg_get_functiondef('public.booking_system_setup_save(text,uuid,integer,jsonb)'::regprocedure);
 IF strpos(definition,marker)=0 OR strpos(definition,'IF cd<>')=0 OR strpos(definition,'"rate_discount"')>0 THEN RAISE EXCEPTION 'Unexpected setup function version'; END IF;
 definition:=replace(definition,marker,extra || marker);
 definition:=replace(definition,'IF cd<>',validation || 'IF cd<>');
 EXECUTE definition;
END $migration$;