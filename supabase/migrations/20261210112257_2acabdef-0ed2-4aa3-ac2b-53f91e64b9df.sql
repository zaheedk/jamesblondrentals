DO $$ DECLARE definition text; BEGIN
 definition=pg_get_functiondef('public.booking_maintenance_save(uuid,integer,jsonb)'::regprocedure);
 definition=replace(definition,'_data jsonb)','_data jsonb, _staff uuid)');
 definition=replace(definition,'auth.uid()','_staff');
 definition=replace(definition,'BEGIN','BEGIN'||chr(10)||' IF auth.role() IS DISTINCT FROM ''service_role'' THEN RAISE EXCEPTION ''Staff service required'' USING ERRCODE=''42501''; END IF;');
 EXECUTE definition;
 definition=pg_get_functiondef('public.booking_agreement_save(uuid,integer,jsonb,text,text)'::regprocedure);
 definition=replace(definition,'_additional text)','_additional text, _staff uuid)');
 definition=replace(definition,'auth.uid()','_staff');
 definition=replace(definition,'BEGIN','BEGIN'||chr(10)||' IF auth.role() IS DISTINCT FROM ''service_role'' THEN RAISE EXCEPTION ''Staff service required'' USING ERRCODE=''42501''; END IF;');
 EXECUTE definition;
END $$;
DROP FUNCTION public.booking_maintenance_save(uuid,integer,jsonb);
DROP FUNCTION public.booking_agreement_save(uuid,integer,jsonb,text,text);
REVOKE ALL ON FUNCTION public.booking_maintenance_save(uuid,integer,jsonb,uuid) FROM public,anon,authenticated;
REVOKE ALL ON FUNCTION public.booking_agreement_save(uuid,integer,jsonb,text,text,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_maintenance_save(uuid,integer,jsonb,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.booking_agreement_save(uuid,integer,jsonb,text,text,uuid) TO service_role;