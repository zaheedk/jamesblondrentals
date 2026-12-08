ALTER TABLE public.booking_system_setup DROP CONSTRAINT booking_system_setup_kind_check;
ALTER TABLE public.booking_system_setup ADD CONSTRAINT booking_system_setup_kind_check CHECK (kind IN ('season','rate_band','rate','extra_fee','mileage','tender','card_type','state','rental_source','referral','area','cancellation_reason','note_subject','quote_status','country','extra_fee_group'));
CREATE UNIQUE INDEX booking_setup_fee_group_name_idx ON public.booking_system_setup(lower(trim(name))) WHERE kind='extra_fee_group';
DO $patch$
DECLARE fn text;
BEGIN
 SELECT pg_get_functiondef('public.booking_system_setup_save(text,uuid,integer,jsonb)'::regprocedure) INTO fn;
 IF position('spec:=specs->_kind;' IN fn)=0 OR position('IF _kind=''extra_fee'' THEN' IN fn)=0 THEN RAISE EXCEPTION 'Review changed setup save function'; END IF;
 fn:=replace(fn,'spec:=specs->_kind;', 'specs:=jsonb_set(specs,''{extra_fee,fields,rate,min}'',''-1000000''::jsonb);
 specs:=specs || ''{"extra_fee_group":{"code":false,"fields":{"order_number":{"type":"number","min":0,"max":1000000,"integer":true}}}}''::jsonb;
 specs:=jsonb_set(specs,''{extra_fee,fields}'',specs#>''{extra_fee,fields}'' || ''{"trackable_group":{"type":"text"},"source_type":{"type":"text"},"source_category":{"type":"text"},"apply_state_tax":{"type":"boolean","nullable":true},"merchant_service_fee":{"type":"boolean","nullable":true},"prepaid_fuel":{"type":"boolean","nullable":true},"agency_commission":{"type":"boolean","nullable":true},"referral_commission":{"type":"boolean","nullable":true},"operator_commission":{"type":"boolean","nullable":true},"percentage_on_total":{"type":"boolean","nullable":true},"trackable_item":{"type":"boolean","nullable":true},"allow_edit_name":{"type":"boolean","nullable":true}}''::jsonb);
 spec:=specs->_kind;');
 fn:=replace(fn,'OR field_type=''boolean'' THEN', 'OR (field_type=''boolean'' AND NOT coalesce((f.value->>''nullable'')::boolean,false)) THEN');
 fn:=replace(fn,'IF _kind=''extra_fee'' THEN','IF _kind=''extra_fee_group'' THEN
 IF EXISTS(SELECT 1 FROM public.booking_system_setup WHERE kind=''extra_fee_group'' AND id<>_id AND lower(trim(name))=lower(nm)) THEN RAISE EXCEPTION ''Extra fee group already exists''; END IF;
 IF old.id IS NOT NULL AND (old.name IS DISTINCT FROM nm OR NOT enabled) AND EXISTS(SELECT 1 FROM public.booking_system_setup WHERE kind=''extra_fee'' AND active AND data->>''fee_group''=old.name) THEN RAISE EXCEPTION ''Update fees using this group before renaming or archiving it''; END IF;
 END IF;
 IF _kind=''extra_fee'' THEN
 IF coalesce(d->>''fee_group'','''')<>'''' AND NOT EXISTS(SELECT 1 FROM public.booking_system_setup WHERE kind=''extra_fee_group'' AND active AND name=d->>''fee_group'') THEN RAISE EXCEPTION ''Choose an active extra fee group''; END IF;
 IF coalesce(d->>''trackable_group'','''')<>'''' AND NOT coalesce((d->>''item_supplied'')::boolean,false) THEN RAISE EXCEPTION ''Tracked items must be physical items''; END IF;
 IF coalesce(d->>''source_type'','''')<>'''' AND coalesce(d->>''type_id'','''')='''' THEN RAISE EXCEPTION ''Resolve the imported category type before saving''; END IF;
 IF coalesce(d->>''source_category'','''')<>'''' AND coalesce(d->>''category_id'','''')='''' THEN RAISE EXCEPTION ''Resolve the imported vehicle category before saving''; END IF;');
 fn:=replace(fn,'AND (d->>''rate'')::numeric>100','AND abs((d->>''rate'')::numeric)>100');
 fn:=replace(fn,'Percentage cannot exceed 100','Percentage must be between -100 and 100');
 EXECUTE fn;
END $patch$;
REVOKE ALL ON FUNCTION public.booking_system_setup_save(text,uuid,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.booking_system_setup_save(text,uuid,integer,jsonb) TO authenticated,service_role;