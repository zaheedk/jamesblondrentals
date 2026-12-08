DO $migration$
DECLARE definition text; marker text := 'spec:=specs->_kind;'; extra text := $spec$specs:=jsonb_set(specs,'{mileage,fields}',specs#>'{mileage,fields}' || '{"unlimited":{"type":"boolean"},"max_charge":{"type":"number","min":0,"max":1000000}}'::jsonb);
$spec$;
BEGIN
 definition:=pg_get_functiondef('public.booking_system_setup_save(text,uuid,integer,jsonb)'::regprocedure);
 IF strpos(definition,marker)=0 OR strpos(definition,'"unlimited"')>0 OR strpos(definition,'IF (d->>''included_km'')::numeric=0 AND (d->>''additional_per_km'')::numeric<>0')=0 THEN RAISE EXCEPTION 'Unexpected setup function version'; END IF;
 definition:=replace(definition,marker,extra || marker);
 definition:=replace(definition,'IF (d->>''included_km'')::numeric=0 AND (d->>''additional_per_km'')::numeric<>0 THEN','IF coalesce((d->>''unlimited'')::boolean,false) AND (d->>''additional_per_km'')::numeric<>0 THEN');
 EXECUTE definition;
END $migration$;