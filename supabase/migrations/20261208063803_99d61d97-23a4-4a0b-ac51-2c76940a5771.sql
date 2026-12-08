DO $migration$
DECLARE def text; marker text := 'IF _kind=''rate_discount'' THEN'; rule text := $rule$
 IF d->>'campaign_code'='earlyweekcommercial50' AND ((d->>'rate')::numeric IS DISTINCT FROM 50 OR (d->>'min_hours')::numeric IS DISTINCT FROM 4 OR d->>'hire_weekdays' IS DISTINCT FROM 'Monday to Thursday' OR d->>'discount_basis' IS DISTINCT FROM 'Hire rates only') THEN RAISE EXCEPTION 'EarlyWeek50 must remain 50 percent on hire rates only, minimum 4 hours, Monday to Thursday'; END IF;
$rule$;
BEGIN
 def:=pg_get_functiondef('public.booking_system_setup_save(text,uuid,integer,jsonb)'::regprocedure);
 IF strpos(def,marker)=0 OR strpos(def,'EarlyWeek50 must remain')>0 THEN RAISE EXCEPTION 'Unexpected setup function version'; END IF;
 EXECUTE replace(def,marker,marker || rule);
END $migration$;