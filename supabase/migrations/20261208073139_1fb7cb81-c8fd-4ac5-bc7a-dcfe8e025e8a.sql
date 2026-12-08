ALTER TABLE public.booking_rcm_financials
  ADD COLUMN days integer,
  ADD COLUMN daily_rates numeric(12,2),
  ADD COLUMN extra_fees jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN insurance_total numeric(12,2),
  ADD COLUMN extras_total numeric(12,2),
  ADD COLUMN state_tax numeric(12,2),
  ADD COLUMN sales_tax numeric(12,2),
  ADD COLUMN agent_commission numeric(12,2),
  ADD COLUMN agent_collected numeric(12,2);

ALTER TABLE public.booking_system_setup DROP CONSTRAINT booking_system_setup_kind_check;
ALTER TABLE public.booking_system_setup ADD CONSTRAINT booking_system_setup_kind_check CHECK (kind = ANY (ARRAY['season','rate_band','rate','extra_fee','mileage','tender','card_type','state','rental_source','referral','area','cancellation_reason','note_subject','quote_status','country','extra_fee_group','rate_discount','insurance','relocation_fee']::text[]));

DO $setup$
DECLARE definition text; marker text := 'spec:=specs->_kind;'; extra text := $spec$
specs:=jsonb_set(specs,'{season,fields,location_id,required}','false'::jsonb);
specs:=jsonb_set(specs,'{season,fields}',specs#>'{season,fields}' || '{"source_location":{"type":"text"}}'::jsonb);
specs:=jsonb_set(specs,'{rate,fields,location_id,required}','false'::jsonb);
specs:=jsonb_set(specs,'{rate,fields}',specs#>'{rate,fields}' || '{"source_location":{"type":"text"}}'::jsonb);
specs:=specs || '{"insurance":{"code":false,"fields":{"location_id":{"type":"location"},"type_id":{"type":"categoryType"},"category_id":{"type":"category"},"fee_type":{"type":"select","required":true,"options":["Daily","Fixed"]},"rate":{"type":"number","required":true,"min":0,"max":1000000},"max_price":{"type":"number","min":0,"max":1000000},"excess_fee":{"type":"number","min":0,"max":1000000},"age_from":{"type":"number","min":0,"max":100,"integer":true},"age_to":{"type":"number","min":0,"max":100,"integer":true},"from_day":{"type":"number","min":1,"max":36500,"integer":true},"to_day":{"type":"number","min":0,"max":36500,"integer":true},"is_default":{"type":"boolean"},"apply_gst":{"type":"boolean"},"source_location":{"type":"text"},"source_category_type":{"type":"text"},"source_category":{"type":"text"},"source_age":{"type":"text"},"source_rental_days":{"type":"text"}}},"relocation_fee":{"code":false,"fields":{"pickup_location_id":{"type":"location"},"dropoff_location_id":{"type":"location"},"source_pickup_location":{"type":"text"},"source_dropoff_location":{"type":"text"},"category_id":{"type":"category"},"source_category":{"type":"text"},"minimum_days":{"type":"number","min":0,"max":36500,"integer":true},"rate":{"type":"number","required":true,"min":0,"max":1000000},"free_from_days":{"type":"number","min":0,"max":36500,"integer":true},"online":{"type":"boolean"},"pickup_from":{"type":"date"},"pickup_to":{"type":"date"}}}}'::jsonb;
$spec$; validation text := $validation$
 IF _kind IN ('season','rate') AND coalesce(d->>'location_id','')='' AND coalesce(d->>'source_location','')='' THEN RAISE EXCEPTION 'Choose a location or preserve its source name'; END IF;
 IF _kind='insurance' AND (nullif(d->>'age_to','')::integer<nullif(d->>'age_from','')::integer OR nullif(d->>'to_day','')::integer<nullif(d->>'from_day','')::integer) THEN RAISE EXCEPTION 'Check insurance age and rental-day ranges'; END IF;
 IF _kind='relocation_fee' AND ((nullif(d->>'pickup_from','')='') IS DISTINCT FROM (nullif(d->>'pickup_to','')='') OR nullif(d->>'pickup_to','')::date<nullif(d->>'pickup_from','')::date) THEN RAISE EXCEPTION 'Complete a valid relocation date range'; END IF;
$validation$;
BEGIN
 definition:=pg_get_functiondef('public.booking_system_setup_save(text,uuid,integer,jsonb)'::regprocedure);
 IF strpos(definition,marker)=0 OR strpos(definition,'"insurance"')>0 OR strpos(definition,'IF cd<>')=0 THEN RAISE EXCEPTION 'Unexpected setup function version'; END IF;
 definition:=replace(definition,marker,extra || marker);
 definition:=replace(definition,'IF cd<>',validation || 'IF cd<>');
 definition:=replace(definition,'IF _kind=''rate'' AND field_type=''season'' AND related.data->>''location_id'' IS DISTINCT FROM d->>''location_id'' THEN','IF _kind=''rate'' AND field_type=''season'' AND (related.data->>''location_id'' IS DISTINCT FROM d->>''location_id'' OR coalesce(related.data->>''source_location'','''') IS DISTINCT FROM coalesce(d->>''source_location'','''')) THEN');
 EXECUTE definition;
END $setup$;

CREATE OR REPLACE FUNCTION public.booking_validate_reservation_json(_form jsonb, _drivers jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $function$
DECLARE
  k text;
  d jsonb;
  p jsonb;
  e jsonb;
  form_keys constant text[] := ARRAY['customer_company','customer_fax','customer_local_address','customer_occupation','customer_mailing_list','payment_type','invoicing_method','licence_class','licence_lifetime','do_not_move','reverse_booking','brand','departure_flight_number','collection_point','return_point','campaign_code','agency','agent_email','rental_source','transmission','travellers','current_location_id','kms_out','kms_in','fuel_out','fuel_in','pricing_selection'];
  boolean_keys constant text[] := ARRAY['customer_mailing_list','licence_lifetime','do_not_move','reverse_booking'];
  number_keys constant text[] := ARRAY['travellers','kms_out','kms_in'];
  driver_keys constant text[] := ARRAY['id','last_name','first_name','email','dob','licence_number','licence_issued_in','licence_expiry','licence_lifetime','licence_class','local_address','address','city','state','postcode','country','phone','mobile','fax','occupation','mailing_list'];
BEGIN
  IF jsonb_typeof(_form) IS DISTINCT FROM 'object' OR pg_column_size(_form)>16384 THEN RAISE EXCEPTION 'Check the booking form details'; END IF;
  FOR k IN SELECT jsonb_object_keys(_form) LOOP
    IF NOT k=ANY(form_keys) THEN RAISE EXCEPTION 'Unsupported booking form field'; END IF;
    IF k='pricing_selection' THEN
      IF jsonb_typeof(_form->k) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Check pricing selections'; END IF;
    ELSIF k=ANY(boolean_keys) AND jsonb_typeof(_form->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Check booking option %',k;
    ELSIF k=ANY(number_keys) AND jsonb_typeof(_form->k) NOT IN ('number','null') THEN RAISE EXCEPTION 'Check booking number %',k;
    ELSIF NOT k=ANY(boolean_keys) AND NOT k=ANY(number_keys) AND jsonb_typeof(_form->k) NOT IN ('string','null') THEN RAISE EXCEPTION 'Check booking field %',k;
    END IF;
  END LOOP;
  p:=COALESCE(_form->'pricing_selection','{}'::jsonb);
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN ('discount_id','insurance_id','mileage_id','extra_fees')) THEN RAISE EXCEPTION 'Unsupported pricing selection'; END IF;
  FOR k IN SELECT unnest(ARRAY['discount_id','insurance_id','mileage_id']) LOOP
    IF p ? k AND jsonb_typeof(p->k) NOT IN ('string','null') THEN RAISE EXCEPTION 'Check pricing option %',k; END IF;
    IF COALESCE(p->>k,'')<>'' AND p->>k !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$' THEN RAISE EXCEPTION 'Choose a valid pricing option'; END IF;
  END LOOP;
  IF jsonb_typeof(COALESCE(p->'extra_fees','[]'::jsonb)) IS DISTINCT FROM 'array' OR jsonb_array_length(COALESCE(p->'extra_fees','[]'::jsonb))>30 THEN RAISE EXCEPTION 'Check selected extra fees'; END IF;
  FOR e IN SELECT jsonb_array_elements(COALESCE(p->'extra_fees','[]'::jsonb)) LOOP
    IF jsonb_typeof(e) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(e) k WHERE k NOT IN ('id','quantity')) OR COALESCE(e->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$' OR jsonb_typeof(e->'quantity') IS DISTINCT FROM 'number' OR (e->>'quantity')::numeric<1 OR (e->>'quantity')::numeric>99 OR (e->>'quantity')::numeric<>trunc((e->>'quantity')::numeric) THEN RAISE EXCEPTION 'Check selected extra fee quantity'; END IF;
  END LOOP;
  IF (SELECT count(DISTINCT e->>'id') FROM jsonb_array_elements(COALESCE(p->'extra_fees','[]'::jsonb)) e)<>jsonb_array_length(COALESCE(p->'extra_fees','[]'::jsonb)) THEN RAISE EXCEPTION 'Selected extra fees must be unique'; END IF;
  IF length(COALESCE(_form->>'brand',''))>120 OR length(COALESCE(_form->>'customer_company',''))>120 OR length(COALESCE(_form->>'customer_fax',''))>30 OR length(COALESCE(_form->>'customer_local_address',''))>200 OR length(COALESCE(_form->>'customer_occupation',''))>80 OR length(COALESCE(_form->>'payment_type',''))>60 OR length(COALESCE(_form->>'invoicing_method',''))>60 OR length(COALESCE(_form->>'licence_class',''))>40 OR length(COALESCE(_form->>'departure_flight_number',''))>20 OR length(COALESCE(_form->>'collection_point',''))>200 OR length(COALESCE(_form->>'return_point',''))>200 OR length(COALESCE(_form->>'campaign_code',''))>60 OR length(COALESCE(_form->>'agency',''))>120 OR length(COALESCE(_form->>'agent_email',''))>254 OR length(COALESCE(_form->>'rental_source',''))>80 OR length(COALESCE(_form->>'transmission',''))>30 OR length(COALESCE(_form->>'fuel_out',''))>30 OR length(COALESCE(_form->>'fuel_in',''))>30 THEN RAISE EXCEPTION 'Check the booking form field lengths'; END IF;
  IF COALESCE(_form->>'agent_email','')<>'' AND _form->>'agent_email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Enter a valid agent email'; END IF;
  IF _form->>'current_location_id' IS NOT NULL AND COALESCE(_form->>'current_location_id','')<>'' AND _form->>'current_location_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$' THEN RAISE EXCEPTION 'Choose a valid current location'; END IF;
  IF (_form->'travellers' IS NOT NULL AND jsonb_typeof(_form->'travellers')='number' AND ((_form->>'travellers')::numeric<1 OR (_form->>'travellers')::numeric>30 OR (_form->>'travellers')::numeric<>trunc((_form->>'travellers')::numeric))) THEN RAISE EXCEPTION 'Travellers must be between 1 and 30'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(_form) n WHERE n IN ('kms_out','kms_in') AND jsonb_typeof(_form->n)='number' AND ((_form->>n)::numeric<0 OR (_form->>n)::numeric>10000000)) THEN RAISE EXCEPTION 'Check the odometer readings'; END IF;
  IF jsonb_typeof(_drivers) IS DISTINCT FROM 'array' OR jsonb_array_length(_drivers)>8 OR pg_column_size(_drivers)>32768 THEN RAISE EXCEPTION 'A booking can have up to eight additional drivers'; END IF;
  FOR d IN SELECT jsonb_array_elements(_drivers) LOOP
    IF jsonb_typeof(d) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Check the additional driver'; END IF;
    FOR k IN SELECT jsonb_object_keys(d) LOOP
      IF NOT k=ANY(driver_keys) THEN RAISE EXCEPTION 'Unsupported additional driver field'; END IF;
      IF k IN ('licence_lifetime','mailing_list') THEN
        IF jsonb_typeof(d->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Check additional driver option %',k; END IF;
      ELSIF jsonb_typeof(d->k) NOT IN ('string','null') THEN RAISE EXCEPTION 'Check additional driver field %',k; END IF;
    END LOOP;
    IF COALESCE(d->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$' OR length(trim(COALESCE(d->>'last_name','')))<1 THEN RAISE EXCEPTION 'Enter the additional driver surname'; END IF;
    IF length(COALESCE(d->>'last_name',''))>80 OR length(COALESCE(d->>'first_name',''))>80 OR length(COALESCE(d->>'email',''))>254 OR length(COALESCE(d->>'licence_number',''))>40 OR length(COALESCE(d->>'licence_issued_in',''))>60 OR length(COALESCE(d->>'licence_class',''))>40 OR length(COALESCE(d->>'local_address',''))>200 OR length(COALESCE(d->>'address',''))>200 OR length(COALESCE(d->>'city',''))>80 OR length(COALESCE(d->>'state',''))>80 OR length(COALESCE(d->>'postcode',''))>12 OR length(COALESCE(d->>'country',''))>60 OR length(COALESCE(d->>'phone',''))>30 OR length(COALESCE(d->>'mobile',''))>30 OR length(COALESCE(d->>'fax',''))>30 OR length(COALESCE(d->>'occupation',''))>80 THEN RAISE EXCEPTION 'Check the additional driver field lengths'; END IF;
    IF COALESCE(d->>'email','')<>'' AND d->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Enter a valid additional driver email'; END IF;
    IF COALESCE(d->>'dob','')<>'' AND d->>'dob' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Enter a valid additional driver date of birth'; END IF;
    IF COALESCE(d->>'licence_expiry','')<>'' AND d->>'licence_expiry' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Enter a valid additional driver licence expiry'; END IF;
  END LOOP;
  IF (SELECT count(DISTINCT d->>'id') FROM jsonb_array_elements(_drivers) d)<>jsonb_array_length(_drivers) THEN RAISE EXCEPTION 'Additional driver identifiers must be unique'; END IF;
END; $function$;
REVOKE ALL ON FUNCTION public.booking_validate_reservation_json(jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_validate_reservation_json(jsonb,jsonb) TO service_role;

COMMENT ON COLUMN public.booking_rcm_financials.extra_fees IS 'Exact supplied RCM fee lines, including signed refunds, bonds and insurance; never recalculated locally.';
COMMENT ON COLUMN public.booking_rcm_financials.payments IS 'Supplied RCM payment records: date, type, reference, amount and merchant fee; not bank settlement confirmation.';