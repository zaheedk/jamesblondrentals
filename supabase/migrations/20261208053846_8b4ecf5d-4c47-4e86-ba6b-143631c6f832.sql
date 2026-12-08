ALTER TABLE public.booking_reservations
  ADD COLUMN form_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN additional_drivers jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE FUNCTION public.booking_validate_reservation_json(_form jsonb, _drivers jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $function$
DECLARE
  k text;
  d jsonb;
  form_keys constant text[] := ARRAY['customer_company','customer_fax','customer_local_address','customer_occupation','customer_mailing_list','payment_type','invoicing_method','licence_class','licence_lifetime','do_not_move','reverse_booking','brand','departure_flight_number','collection_point','return_point','campaign_code','agency','agent_email','rental_source','transmission','travellers','current_location_id','kms_out','kms_in','fuel_out','fuel_in'];
  boolean_keys constant text[] := ARRAY['customer_mailing_list','licence_lifetime','do_not_move','reverse_booking'];
  number_keys constant text[] := ARRAY['travellers','kms_out','kms_in'];
  driver_keys constant text[] := ARRAY['id','last_name','first_name','email','dob','licence_number','licence_issued_in','licence_expiry','licence_lifetime','licence_class','local_address','address','city','state','postcode','country','phone','mobile','fax','occupation','mailing_list'];
BEGIN
  IF jsonb_typeof(_form) IS DISTINCT FROM 'object' OR pg_column_size(_form)>16384 THEN RAISE EXCEPTION 'Check the booking form details'; END IF;
  FOR k IN SELECT jsonb_object_keys(_form) LOOP
    IF NOT k=ANY(form_keys) THEN RAISE EXCEPTION 'Unsupported booking form field'; END IF;
    IF k=ANY(boolean_keys) AND jsonb_typeof(_form->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Check booking option %',k; END IF;
    IF k=ANY(number_keys) AND jsonb_typeof(_form->k) NOT IN ('number','null') THEN RAISE EXCEPTION 'Check booking number %',k; END IF;
    IF NOT k=ANY(boolean_keys) AND NOT k=ANY(number_keys) AND jsonb_typeof(_form->k) NOT IN ('string','null') THEN RAISE EXCEPTION 'Check booking field %',k; END IF;
  END LOOP;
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

DO $patch$
DECLARE definition text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('booking-reservation-allocation'));
  definition=pg_get_functiondef('public.booking_reservation_save(uuid,jsonb)'::regprocedure);
  IF strpos(definition,'r=jsonb_populate_record(NULL::public.booking_reservations,_data);')=0 OR strpos(definition,'licence_expiry=r.licence_expiry WHERE id=saved;')=0 OR strpos(definition,'old.status<>r.status THEN')=0 THEN RAISE EXCEPTION 'Reservation save changed; migration stopped safely'; END IF;
  definition=replace(definition,'r=jsonb_populate_record(NULL::public.booking_reservations,_data);','r=jsonb_populate_record(NULL::public.booking_reservations,_data); PERFORM public.booking_validate_reservation_json(r.form_data,r.additional_drivers);');
  definition=replace(definition,'old.status<>r.status THEN','old.status<>r.status OR old.form_data<>r.form_data OR old.additional_drivers<>r.additional_drivers THEN');
  definition=replace(definition,'licence_expiry=r.licence_expiry WHERE id=saved;','licence_expiry=r.licence_expiry,form_data=r.form_data,additional_drivers=r.additional_drivers WHERE id=saved;');
  EXECUTE definition;
END; $patch$;
REVOKE ALL ON FUNCTION public.booking_reservation_save(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.booking_reservation_save(uuid,jsonb) TO authenticated;
COMMENT ON COLUMN public.booking_reservations.form_data IS 'Validated non-financial booking-form details for the isolated staff draft desk.';
COMMENT ON COLUMN public.booking_reservations.additional_drivers IS 'Up to eight validated additional drivers saved atomically with the isolated booking draft.';