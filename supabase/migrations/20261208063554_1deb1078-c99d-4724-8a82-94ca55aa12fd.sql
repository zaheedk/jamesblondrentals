DO $migration$
DECLARE def text; marker text := 'spec:=specs->_kind;'; extra text := $spec$specs:=jsonb_set(specs,'{rate_discount,fields}',specs#>'{rate_discount,fields}' || '{"min_hours":{"type":"number","min":0,"max":876000},"hire_weekdays":{"type":"select","options":["Monday to Thursday"]},"discount_basis":{"type":"select","options":["Hire rates only"]}}'::jsonb);
$spec$;
BEGIN
 def:=pg_get_functiondef('public.booking_system_setup_save(text,uuid,integer,jsonb)'::regprocedure);
 IF strpos(def,marker)=0 OR strpos(def,'"min_hours"')>0 THEN RAISE EXCEPTION 'Unexpected setup function version'; END IF;
 EXECUTE replace(def,marker,extra || marker);
END $migration$;