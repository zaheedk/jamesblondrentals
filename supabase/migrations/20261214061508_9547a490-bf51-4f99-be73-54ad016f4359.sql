CREATE OR REPLACE FUNCTION public.booking_rate_grid_save(_location uuid, _season uuid, _rates jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 r jsonb; old public.booking_system_setup; saved public.booking_system_setup; season public.booking_system_setup;
 cat_name text; band public.booking_system_setup; new_rate numeric; rev integer; changed integer := 0; new_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.booking_staff_menu(auth.uid(),'setup:rate') OR NOT public.booking_staff_location(auth.uid(),_location) THEN
  RAISE EXCEPTION 'You can only manage rates for your own location' USING ERRCODE='42501'; END IF;
 IF _location IS NULL OR NOT EXISTS(SELECT 1 FROM public.branches WHERE id=_location) THEN RAISE EXCEPTION 'Unknown location'; END IF;
 IF jsonb_typeof(_rates) IS DISTINCT FROM 'array' OR jsonb_array_length(_rates)=0 OR jsonb_array_length(_rates)>3000 THEN RAISE EXCEPTION 'Invalid rate grid'; END IF;
 IF _season IS NOT NULL THEN
  SELECT * INTO season FROM public.booking_system_setup WHERE id=_season AND kind='season' AND active;
  IF season.id IS NULL OR season.data->>'location_id' IS DISTINCT FROM _location::text THEN RAISE EXCEPTION 'Season belongs to another location'; END IF;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('booking-system-setup',0));
 FOR r IN SELECT * FROM jsonb_array_elements(_rates) LOOP
  IF jsonb_typeof(r) <> 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(r) k WHERE k NOT IN ('category_id','band_id','daily_rate','revision')) THEN RAISE EXCEPTION 'Invalid rate cell'; END IF;
  IF jsonb_typeof(r->'revision') <> 'number' THEN RAISE EXCEPTION 'Invalid rate revision'; END IF;
  rev := (r->>'revision')::integer;
  IF r->'daily_rate' IS NULL OR r->'daily_rate'='null'::jsonb THEN new_rate := NULL;
  ELSIF jsonb_typeof(r->'daily_rate') <> 'number' THEN RAISE EXCEPTION 'Rates must be numbers';
  ELSE new_rate := round((r->>'daily_rate')::numeric, 2); IF new_rate < 0 OR new_rate > 1000000 THEN RAISE EXCEPTION 'Rate out of range'; END IF; END IF;
  SELECT name INTO cat_name FROM public.vehicle_categories WHERE id=(r->>'category_id')::uuid;
  IF cat_name IS NULL THEN RAISE EXCEPTION 'Unknown category'; END IF;
  SELECT * INTO band FROM public.booking_system_setup WHERE id=(r->>'band_id')::uuid AND kind='rate_band' AND active;
  IF band.id IS NULL THEN RAISE EXCEPTION 'Unknown rate structure'; END IF;
  SELECT * INTO old FROM public.booking_system_setup s WHERE s.kind='rate' AND s.active AND s.data->>'location_id'=_location::text
   AND s.data->>'category_id'=r->>'category_id' AND s.data->>'band_id'=r->>'band_id' AND coalesce(s.data->>'season_id','')=coalesce(_season::text,'') FOR UPDATE;
  IF old.id IS NULL THEN
   IF rev <> 0 THEN RAISE EXCEPTION 'Rates changed while you were editing. Reload before saving' USING ERRCODE='40001'; END IF;
   IF new_rate IS NULL THEN CONTINUE; END IF;
   new_id := gen_random_uuid();
   INSERT INTO public.booking_system_setup(id,kind,name,code,data,active,notes,created_by)
   VALUES(new_id,'rate',left(cat_name||' · '||coalesce(season.name,'Default')||' · '||band.name,120),'',
    jsonb_strip_nulls(jsonb_build_object('location_id',_location,'season_id',_season,'category_id',r->>'category_id','band_id',r->>'band_id','daily_rate',new_rate,'currency','NZD')),true,'',auth.uid()) RETURNING * INTO saved;
   INSERT INTO public.booking_system_setup_history(setup_id,changed_by,before_record,after_record) VALUES(new_id,auth.uid(),NULL,to_jsonb(saved));
   changed := changed + 1;
  ELSE
   IF old.revision <> rev THEN RAISE EXCEPTION 'Rates changed while you were editing. Reload before saving' USING ERRCODE='40001'; END IF;
   IF new_rate IS NULL THEN
    UPDATE public.booking_system_setup SET active=false, revision=revision+1 WHERE id=old.id RETURNING * INTO saved;
   ELSIF (old.data->>'daily_rate')::numeric = new_rate THEN CONTINUE;
   ELSE
    UPDATE public.booking_system_setup SET data=jsonb_set(data,'{daily_rate}',to_jsonb(new_rate)), revision=revision+1 WHERE id=old.id RETURNING * INTO saved;
   END IF;
   INSERT INTO public.booking_system_setup_history(setup_id,changed_by,before_record,after_record) VALUES(old.id,auth.uid(),to_jsonb(old),to_jsonb(saved));
   changed := changed + 1;
  END IF;
 END LOOP;
 RETURN changed;
END; $$;
REVOKE ALL ON FUNCTION public.booking_rate_grid_save(uuid,uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_rate_grid_save(uuid,uuid,jsonb) TO authenticated, service_role;

DO $patch$
DECLARE fn text; marker text := 'PERFORM pg_advisory_xact_lock(hashtextextended(''booking-system-setup'',0));';
BEGIN
 SELECT pg_get_functiondef('public.booking_system_setup_save(text,uuid,integer,jsonb)'::regprocedure) INTO fn;
 IF position(marker IN fn)=0 THEN RAISE EXCEPTION 'Review changed setup save function'; END IF;
 fn := replace(fn, marker, 'IF _kind IN (''rate'',''season'') AND NOT public.booking_staff_location(auth.uid(), nullif(d->>''location_id'','''')::uuid) THEN RAISE EXCEPTION ''You can only manage rates and seasons for your own location'' USING ERRCODE=''42501''; END IF;
 IF _kind IN (''rate'',''season'') AND EXISTS(SELECT 1 FROM public.booking_system_setup x WHERE x.id=_id AND NOT public.booking_staff_location(auth.uid(), nullif(x.data->>''location_id'','''')::uuid)) THEN RAISE EXCEPTION ''You can only manage rates and seasons for your own location'' USING ERRCODE=''42501''; END IF;
 ' || marker);
 EXECUTE fn;
END $patch$;