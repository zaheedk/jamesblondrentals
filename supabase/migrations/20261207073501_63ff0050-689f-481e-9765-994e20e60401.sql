CREATE TABLE public.booking_system_setup (
 id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('season','rate_band','rate','extra_fee','mileage','tender','card_type','state','rental_source','referral','area','cancellation_reason','note_subject','quote_status')),
 name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120), code text NOT NULL DEFAULT '' CHECK(length(code)<=30),
 rcm_id integer CHECK(rcm_id>0), data jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(data)='object' AND octet_length(data::text)<=24000),
 active boolean NOT NULL DEFAULT true, notes text NOT NULL DEFAULT '' CHECK(length(notes)<=4000), revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by uuid REFERENCES auth.users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_system_setup TO authenticated;
GRANT ALL ON public.booking_system_setup TO service_role;
ALTER TABLE public.booking_system_setup ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Office staff read isolated system setup" ON public.booking_system_setup FOR SELECT TO authenticated
 USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'moderator')));
CREATE UNIQUE INDEX booking_system_setup_rcm_id_idx ON public.booking_system_setup(kind,rcm_id) WHERE rcm_id IS NOT NULL;
CREATE INDEX booking_system_setup_kind_idx ON public.booking_system_setup(kind,active,name);
CREATE INDEX booking_system_setup_created_by_idx ON public.booking_system_setup(created_by);
CREATE TABLE public.booking_system_setup_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), setup_id uuid NOT NULL REFERENCES public.booking_system_setup(id), changed_by uuid REFERENCES auth.users(id),
 before_record jsonb, after_record jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_system_setup_history TO authenticated;
GRANT ALL ON public.booking_system_setup_history TO service_role;
ALTER TABLE public.booking_system_setup_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Office staff read setup history" ON public.booking_system_setup_history FOR SELECT TO authenticated
 USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'moderator')));
CREATE INDEX booking_system_setup_history_setup_idx ON public.booking_system_setup_history(setup_id,created_at);
CREATE INDEX booking_system_setup_history_actor_idx ON public.booking_system_setup_history(changed_by);
CREATE TRIGGER booking_system_setup_touch BEFORE UPDATE ON public.booking_system_setup FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER booking_system_setup_history_touch BEFORE UPDATE ON public.booking_system_setup_history FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE FUNCTION public.booking_system_setup_save(_kind text,_id uuid,_revision integer,_payload jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 specs jsonb := '{"season":{"code":false,"fields":{"location_id":{"type":"location","required":true},"start_date":{"type":"date","required":true},"end_date":{"type":"date","required":true}}},"rate_band":{"code":false,"fields":{"from_day":{"type":"number","required":true,"min":1,"max":36500,"integer":true},"to_day":{"type":"number","required":true,"min":0,"max":36500,"integer":true}}},"rate":{"code":false,"fields":{"location_id":{"type":"location","required":true},"season_id":{"type":"season"},"category_id":{"type":"category","required":true},"band_id":{"type":"band","required":true},"daily_rate":{"type":"number","min":0,"max":1000000,"required":true},"currency":{"type":"text","required":true}}},"extra_fee":{"code":false,"fields":{"location_id":{"type":"location"},"type_id":{"type":"categoryType"},"category_id":{"type":"category"},"fee_type":{"type":"select","required":true,"options":["Daily","Fixed","Percentage"]},"rate":{"type":"number","min":0,"max":1000000,"required":true},"max_price":{"type":"number","min":0,"max":1000000,"required":false},"gl_code":{"type":"text"},"fee_group":{"type":"text"},"bond":{"type":"boolean"},"cancellation_fee":{"type":"boolean"},"prepaid_fuel":{"type":"boolean"},"mandatory":{"type":"boolean"},"recovered_expense":{"type":"boolean"},"agency_commission":{"type":"boolean"},"referral_commission":{"type":"boolean"},"operator_commission":{"type":"boolean"},"apply_gst":{"type":"boolean"},"percentage_on_total":{"type":"boolean"},"item_supplied":{"type":"boolean"},"trackable_item":{"type":"boolean"},"allow_edit_name":{"type":"boolean"},"description":{"type":"textarea"}}},"mileage":{"code":false,"fields":{"location_id":{"type":"location"},"category_id":{"type":"category"},"daily_rate":{"type":"number","min":0,"max":1000000,"required":true},"included_km":{"type":"number","required":true,"min":0,"max":1000000,"integer":true},"additional_per_km":{"type":"number","min":0,"max":1000000,"required":true},"from_day":{"type":"number","required":true,"min":1,"max":36500,"integer":true},"to_day":{"type":"number","required":true,"min":0,"max":36500,"integer":true},"is_default":{"type":"boolean"},"online":{"type":"boolean"},"date_range":{"type":"boolean"},"pickup_from":{"type":"date"},"dropoff_to":{"type":"date"},"booking_from":{"type":"date"},"booking_to":{"type":"date"}}},"tender":{"code":false,"fields":{"bond":{"type":"boolean"},"on_account":{"type":"boolean"},"apply_merchant_fee":{"type":"boolean"},"merchant_fee_id":{"type":"fee"},"online_default":{"type":"boolean"}}},"card_type":{"code":false,"fields":{"digits":{"type":"number","required":true,"min":12,"max":19,"integer":true},"online":{"type":"boolean"}}},"state":{"code":true,"fields":{"country":{"type":"text","required":true},"tax_name":{"type":"text"},"tax_rate":{"type":"number","min":0,"max":100}}},"rental_source":{"code":false,"fields":{}},"referral":{"code":true,"fields":{"location_id":{"type":"location"},"commission":{"type":"number","min":0,"max":100},"contact_person":{"type":"text"},"address":{"type":"text"},"suburb":{"type":"text"},"city":{"type":"text"},"state":{"type":"text"},"postcode":{"type":"text"},"phone":{"type":"text"},"email":{"type":"text"},"fax":{"type":"text"}}},"area":{"code":false,"fields":{}},"cancellation_reason":{"code":false,"fields":{}},"note_subject":{"code":false,"fields":{}},"quote_status":{"code":false,"fields":{}}}'::jsonb;
 spec jsonb; f record; v jsonb; field_type text; d jsonb; old public.booking_system_setup; saved public.booking_system_setup;
 nm text; cd text; legacy integer; enabled boolean; nt text; related public.booking_system_setup; target text; n numeric;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 IF _id IS NULL OR _revision IS NULL OR _revision<0 OR jsonb_typeof(_payload) IS DISTINCT FROM 'object' OR octet_length(_payload::text)>30000 THEN RAISE EXCEPTION 'Invalid setup request'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN ('name','code','rcm_id','active','notes','data')) THEN RAISE EXCEPTION 'Unsupported setup fields'; END IF;
 spec:=specs->_kind; IF spec IS NULL THEN RAISE EXCEPTION 'Unknown setup module'; END IF;
 IF jsonb_typeof(_payload->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(_payload->'code') IS DISTINCT FROM 'string' OR jsonb_typeof(_payload->'notes') IS DISTINCT FROM 'string' OR jsonb_typeof(_payload->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid setup details'; END IF;
 nm:=trim(_payload->>'name'); cd:=trim(_payload->>'code'); nt:=_payload->>'notes'; enabled:=(_payload->>'active')::boolean;
 IF length(nm) NOT BETWEEN 1 AND 120 OR length(cd)>30 OR length(nt)>4000 OR ((spec->>'code')::boolean AND cd='') THEN RAISE EXCEPTION 'Check setup name, code and notes'; END IF;
 IF _payload->'rcm_id' IS NOT NULL AND _payload->'rcm_id'<>'null'::jsonb THEN
 IF jsonb_typeof(_payload->'rcm_id')<>'number' OR (_payload->>'rcm_id')::numeric<=0 OR (_payload->>'rcm_id')::numeric>2147483647 OR trunc((_payload->>'rcm_id')::numeric)<>(_payload->>'rcm_id')::numeric THEN RAISE EXCEPTION 'RCM identifier must be a positive integer'; END IF;
 legacy:=(_payload->>'rcm_id')::integer; END IF;
 d:=_payload->'data'; IF jsonb_typeof(d) IS DISTINCT FROM 'object' OR octet_length(d::text)>24000 THEN RAISE EXCEPTION 'Invalid setup data'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(d) k WHERE NOT (spec->'fields' ? k)) THEN RAISE EXCEPTION 'Unsupported setup data fields'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('booking-system-setup',0));
 SELECT * INTO old FROM public.booking_system_setup WHERE id=_id FOR UPDATE;
 IF old.id IS NULL THEN IF _revision<>0 THEN RAISE EXCEPTION 'Setup record not found'; END IF;
 ELSE
 IF old.kind<>_kind OR old.revision<>_revision THEN RAISE EXCEPTION 'This record changed. Reload before saving'; END IF;
 IF old.rcm_id IS NOT NULL AND old.rcm_id IS DISTINCT FROM legacy THEN RAISE EXCEPTION 'Existing RCM identifiers cannot be changed'; END IF; END IF;
 FOR f IN SELECT key,value FROM jsonb_each(spec->'fields') LOOP
 v:=d->f.key; field_type:=f.value->>'type';
 IF v IS NULL OR v='null'::jsonb OR v='""'::jsonb THEN IF coalesce((f.value->>'required')::boolean,false) OR field_type='boolean' THEN RAISE EXCEPTION 'Required setup field: %',f.key; END IF; CONTINUE; END IF;
 IF field_type='boolean' THEN IF jsonb_typeof(v)<>'boolean' THEN RAISE EXCEPTION 'Invalid boolean: %',f.key; END IF;
 ELSIF field_type='number' THEN
 IF jsonb_typeof(v)<>'number' THEN RAISE EXCEPTION 'Invalid number: %',f.key; END IF; n:=(d->>f.key)::numeric;
 IF n<coalesce((f.value->>'min')::numeric,0) OR n>coalesce((f.value->>'max')::numeric,1000000) OR (coalesce((f.value->>'integer')::boolean,false) AND n<>trunc(n)) THEN RAISE EXCEPTION 'Number out of range: %',f.key; END IF;
 ELSE
 IF jsonb_typeof(v)<>'string' OR length(d->>f.key)>(CASE WHEN field_type='textarea' THEN 4000 ELSE 500 END) THEN RAISE EXCEPTION 'Invalid text: %',f.key; END IF;
 IF field_type='select' AND NOT (f.value->'options' ? (d->>f.key)) THEN RAISE EXCEPTION 'Invalid option: %',f.key; END IF;
 IF field_type='date' THEN IF (d->>f.key)!~'^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Invalid date: %',f.key; END IF; PERFORM (d->>f.key)::date; END IF;
 IF field_type='location' AND NOT EXISTS(SELECT 1 FROM public.branches WHERE id=(d->>f.key)::uuid) THEN RAISE EXCEPTION 'Unknown location'; END IF;
 IF field_type='category' AND NOT EXISTS(SELECT 1 FROM public.vehicle_categories WHERE id=(d->>f.key)::uuid) THEN RAISE EXCEPTION 'Unknown category'; END IF;
 IF field_type='categoryType' AND NOT EXISTS(SELECT 1 FROM public.booking_category_types WHERE id=(d->>f.key)::uuid) THEN RAISE EXCEPTION 'Unknown category type'; END IF;
 IF field_type IN ('season','band','fee') THEN
 target:=CASE field_type WHEN 'band' THEN 'rate_band' WHEN 'fee' THEN 'extra_fee' ELSE 'season' END;
 SELECT * INTO related FROM public.booking_system_setup WHERE id=(d->>f.key)::uuid AND kind=target AND active;
 IF related.id IS NULL OR related.id=_id THEN RAISE EXCEPTION 'Unknown or inactive related setup record: %',f.key; END IF;
 IF _kind='rate' AND field_type='season' AND related.data->>'location_id' IS DISTINCT FROM d->>'location_id' THEN RAISE EXCEPTION 'Season belongs to another location'; END IF;
 IF _kind='tender' AND field_type='fee' AND (related.data->>'bond')::boolean THEN RAISE EXCEPTION 'A bond cannot be used as a merchant fee'; END IF;
 END IF; END IF; END LOOP;
 IF NOT enabled AND EXISTS(SELECT 1 FROM public.booking_system_setup WHERE active AND id<>_id AND (data->>'season_id'=_id::text OR data->>'band_id'=_id::text OR data->>'merchant_fee_id'=_id::text)) THEN RAISE EXCEPTION 'Archive dependent rates or tenders first'; END IF;
 IF _kind='season' THEN
 IF lower(nm)='default' OR (d->>'end_date')::date<=(d->>'start_date')::date THEN RAISE EXCEPTION 'Use a named season with an end date after its start'; END IF;
 IF enabled AND EXISTS(SELECT 1 FROM public.booking_system_setup s WHERE s.kind='season' AND s.active AND s.id<>_id AND s.data->>'location_id'=d->>'location_id' AND (s.data->>'start_date')::date<(d->>'end_date')::date AND (s.data->>'end_date')::date>(d->>'start_date')::date) THEN RAISE EXCEPTION 'Season dates overlap at this location'; END IF;
 IF old.id IS NOT NULL AND old.data->>'location_id' IS DISTINCT FROM d->>'location_id' AND EXISTS(SELECT 1 FROM public.booking_system_setup WHERE kind='rate' AND data->>'season_id'=_id::text) THEN RAISE EXCEPTION 'A season used by rates cannot move to another location'; END IF; END IF;
 IF _kind IN ('rate_band','mileage') AND (d->>'to_day')::integer<>0 AND (d->>'to_day')::integer<(d->>'from_day')::integer THEN RAISE EXCEPTION 'To day must be zero or at least From day'; END IF;
 IF _kind='rate_band' AND enabled AND EXISTS(SELECT 1 FROM public.booking_system_setup s WHERE s.kind='rate_band' AND s.active AND s.id<>_id AND (s.data->>'from_day')::integer<=CASE WHEN (d->>'to_day')::integer=0 THEN 2147483647 ELSE (d->>'to_day')::integer END AND CASE WHEN (s.data->>'to_day')::integer=0 THEN 2147483647 ELSE (s.data->>'to_day')::integer END >=(d->>'from_day')::integer) THEN RAISE EXCEPTION 'Rate structure days overlap'; END IF;
 IF _kind='rate' THEN
 IF d->>'currency'<>'NZD' THEN RAISE EXCEPTION 'Rental rate currency must be NZD'; END IF;
 IF enabled AND EXISTS(SELECT 1 FROM public.booking_system_setup s WHERE s.kind='rate' AND s.active AND s.id<>_id AND s.data->>'location_id'=d->>'location_id' AND s.data->>'category_id'=d->>'category_id' AND s.data->>'band_id'=d->>'band_id' AND coalesce(s.data->>'season_id','')=coalesce(d->>'season_id','')) THEN RAISE EXCEPTION 'A rate already exists for this location, season, category and duration'; END IF; END IF;
 IF _kind='state' AND (d->>'country'!~'^[A-Z]{2}$' OR (coalesce(d->>'tax_name','')<>'') IS DISTINCT FROM (d->>'tax_rate' IS NOT NULL)) THEN RAISE EXCEPTION 'Set a two-letter country and both tax name and percentage, or neither'; END IF;
 IF _kind='referral' AND coalesce(d->>'email','')<>'' AND d->>'email'!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Invalid referral email'; END IF;
 IF _kind='extra_fee' THEN
 IF d->>'fee_type'='Percentage' AND (d->>'rate')::numeric>100 THEN RAISE EXCEPTION 'Percentage cannot exceed 100'; END IF;
 IF (d->>'trackable_item')::boolean AND NOT (d->>'item_supplied')::boolean THEN RAISE EXCEPTION 'Tracked items must be physical items'; END IF;
 IF (d->>'bond')::boolean AND ((d->>'cancellation_fee')::boolean OR (d->>'recovered_expense')::boolean) THEN RAISE EXCEPTION 'Keep bonds separate from cancellation fees and recovered expenses'; END IF; END IF;
 IF _kind='tender' THEN
 IF (d->>'apply_merchant_fee')::boolean IS DISTINCT FROM (d->>'merchant_fee_id' IS NOT NULL AND coalesce(d->>'merchant_fee_id','')<>'') THEN RAISE EXCEPTION 'Select a merchant fee only when applying a merchant fee'; END IF;
 IF enabled AND (d->>'online_default')::boolean AND EXISTS(SELECT 1 FROM public.booking_system_setup WHERE kind='tender' AND active AND id<>_id AND (data->>'online_default')::boolean) THEN RAISE EXCEPTION 'Only one online default tender is allowed'; END IF; END IF;
 IF _kind='mileage' THEN
 IF (d->>'included_km')::numeric=0 AND (d->>'additional_per_km')::numeric<>0 THEN RAISE EXCEPTION 'Unlimited kilometres must have zero excess charge'; END IF;
 IF (d->>'date_range')::boolean THEN
 IF coalesce(d->>'pickup_from','')='' OR coalesce(d->>'dropoff_to','')='' OR coalesce(d->>'booking_from','')='' OR coalesce(d->>'booking_to','')='' OR (d->>'dropoff_to')::date<(d->>'pickup_from')::date OR (d->>'booking_to')::date<(d->>'booking_from')::date THEN RAISE EXCEPTION 'Complete valid pickup and booking date ranges'; END IF;
 ELSIF coalesce(d->>'pickup_from','')<>'' OR coalesce(d->>'dropoff_to','')<>'' OR coalesce(d->>'booking_from','')<>'' OR coalesce(d->>'booking_to','')<>'' THEN RAISE EXCEPTION 'Enable date eligibility or clear dates'; END IF; END IF;
 IF cd<>'' AND EXISTS(SELECT 1 FROM public.booking_system_setup WHERE kind=_kind AND id<>_id AND lower(code)=lower(cd)) THEN RAISE EXCEPTION 'Setup code already exists'; END IF;
 IF old.id IS NULL THEN INSERT INTO public.booking_system_setup(id,kind,name,code,rcm_id,data,active,notes,created_by) VALUES(_id,_kind,nm,cd,legacy,d,enabled,nt,auth.uid()) RETURNING * INTO saved;
 ELSE UPDATE public.booking_system_setup SET name=nm,code=cd,rcm_id=legacy,data=d,active=enabled,notes=nt,revision=revision+1 WHERE id=_id RETURNING * INTO saved; END IF;
 INSERT INTO public.booking_system_setup_history(setup_id,changed_by,before_record,after_record) VALUES(_id,auth.uid(),CASE WHEN old.id IS NULL THEN NULL ELSE to_jsonb(old) END,to_jsonb(saved));
 RETURN _id;
END; $$;
REVOKE ALL ON FUNCTION public.booking_system_setup_save(text,uuid,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.booking_system_setup_save(text,uuid,integer,jsonb) TO authenticated,service_role;
COMMENT ON TABLE public.booking_system_setup IS 'Isolated typed draft configuration; no live booking consumer or agent API. RCM legacy IDs are preserved, never inferred.';