ALTER TABLE public.booking_reservations ADD COLUMN customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL, ADD COLUMN customer_mobile text NOT NULL DEFAULT '', ADD COLUMN customer_dob date, ADD COLUMN customer_address text NOT NULL DEFAULT '', ADD COLUMN customer_city text NOT NULL DEFAULT '', ADD COLUMN customer_state text NOT NULL DEFAULT '', ADD COLUMN customer_postcode text NOT NULL DEFAULT '', ADD COLUMN customer_country text NOT NULL DEFAULT 'New Zealand', ADD COLUMN licence_number text NOT NULL DEFAULT '', ADD COLUMN licence_issued_in text NOT NULL DEFAULT '', ADD COLUMN licence_expiry date;
CREATE OR REPLACE FUNCTION public.booking_reservation_save(_id uuid, _data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.booking_reservations; old public.booking_reservations; saved uuid; prefix text; turn numeric; v public.vehicles; c public.vehicle_categories; loc public.branches; prior public.booking_reservations; following public.booking_reservations;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('booking-reservation-allocation'));
 r=jsonb_populate_record(NULL::public.booking_reservations,_data);
 IF r.status IS NULL OR r.status NOT IN ('quotation','reservation','cancelled') THEN RAISE EXCEPTION 'Only draft reservations and quotations can be saved at this stage'; END IF;
 IF r.pickup_at IS NULL OR r.return_at IS NULL OR r.return_at<=r.pickup_at OR r.return_at>r.pickup_at+interval '366 days' THEN RAISE EXCEPTION 'Enter a valid pickup and return time'; END IF;
 IF r.pickup_location_id IS NULL OR r.return_location_id IS NULL OR r.category_id IS NULL THEN RAISE EXCEPTION 'Choose locations and a vehicle category'; END IF;
 SELECT * INTO c FROM public.vehicle_categories WHERE id=r.category_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Vehicle category not found'; END IF;
 SELECT * INTO loc FROM public.branches WHERE id=r.pickup_location_id;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.branches WHERE id=r.return_location_id) THEN RAISE EXCEPTION 'Location not found'; END IF;
 IF length(trim(COALESCE(r.customer_last_name,'')))<1 OR length(r.customer_last_name)>80 OR length(COALESCE(r.customer_first_name,''))>80 THEN RAISE EXCEPTION 'Enter the customer surname'; END IF;
 IF COALESCE(r.customer_email,'')<>'' AND (length(r.customer_email)>254 OR r.customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN RAISE EXCEPTION 'Enter a valid customer email'; END IF;
 IF length(COALESCE(r.customer_phone,''))>30 OR length(COALESCE(r.agent_name,''))>120 OR length(COALESCE(r.agent_reference,''))>60 OR length(COALESCE(r.flight_number,''))>20 OR length(COALESCE(r.notes,''))>4000 OR length(COALESCE(r.cancel_reason,''))>500 OR (r.driver_age IS NOT NULL AND (r.driver_age<16 OR r.driver_age>100)) THEN RAISE EXCEPTION 'Check the reservation details'; END IF;
 IF length(COALESCE(r.customer_mobile,''))>30 OR length(COALESCE(r.customer_address,''))>200 OR length(COALESCE(r.customer_city,''))>80 OR length(COALESCE(r.customer_state,''))>80 OR length(COALESCE(r.customer_postcode,''))>12 OR length(COALESCE(r.customer_country,''))>60 OR length(COALESCE(r.licence_number,''))>40 OR length(COALESCE(r.licence_issued_in,''))>60 OR (r.customer_dob IS NOT NULL AND (r.customer_dob>current_date OR r.customer_dob<'1900-01-01')) THEN RAISE EXCEPTION 'Check the driver details'; END IF;
 IF r.customer_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.customers WHERE id=r.customer_id) THEN RAISE EXCEPTION 'Customer record not found'; END IF;
 IF r.status='cancelled' AND length(trim(COALESCE(r.cancel_reason,'')))<1 THEN RAISE EXCEPTION 'Enter a cancellation reason'; END IF;
 IF r.status='quotation' AND r.vehicle_id IS NOT NULL THEN RAISE EXCEPTION 'Quotation drafts do not allocate vehicles'; END IF;
 IF _id IS NULL THEN
  IF r.request_id IS NULL THEN RAISE EXCEPTION 'Save request identifier required'; END IF;
  SELECT * INTO old FROM public.booking_reservations WHERE request_id=r.request_id;
  IF FOUND THEN
   IF old.customer_last_name<>trim(r.customer_last_name) OR old.pickup_at<>r.pickup_at OR old.return_at<>r.return_at OR old.category_id<>r.category_id OR old.pickup_location_id<>r.pickup_location_id OR old.return_location_id<>r.return_location_id OR old.vehicle_id IS DISTINCT FROM r.vehicle_id OR old.customer_email<>lower(trim(COALESCE(r.customer_email,''))) OR old.status<>r.status THEN RAISE EXCEPTION 'Request identifier does not match the saved draft'; END IF;
   RETURN old.id;
  END IF;
 ELSE
  SELECT * INTO old FROM public.booking_reservations WHERE id=_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not found'; END IF;
  IF r.revision IS NULL OR old.revision<>r.revision THEN RAISE EXCEPTION 'This draft changed since you opened it; refresh and try again'; END IF;
  IF old.status='cancelled' THEN RAISE EXCEPTION 'Cancelled drafts cannot be reopened'; END IF;
 END IF;
 IF r.vehicle_id IS NOT NULL AND r.status='reservation' THEN
  SELECT * INTO v FROM public.vehicles WHERE id=r.vehicle_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Vehicle not found or inactive'; END IF;
  IF lower(trim(COALESCE(v.category,''))) NOT IN (lower(trim(c.code)),lower(trim(c.name))) THEN RAISE EXCEPTION 'Vehicle does not match the selected category'; END IF;
  SELECT COALESCE(turnaround_hours,0) INTO turn FROM public.booking_location_settings WHERE location_id=r.pickup_location_id; turn=COALESCE(turn,0);
  IF EXISTS(SELECT 1 FROM public.booking_reservations o LEFT JOIN public.booking_location_settings s ON s.location_id=o.return_location_id WHERE o.vehicle_id=r.vehicle_id AND o.id IS DISTINCT FROM _id AND o.status='reservation' AND o.pickup_at < r.return_at + make_interval(secs=>greatest(turn,COALESCE(s.turnaround_hours,0))*3600) AND o.return_at > r.pickup_at - make_interval(secs=>greatest(turn,COALESCE(s.turnaround_hours,0))*3600)) THEN RAISE EXCEPTION 'This vehicle already has an overlapping draft hold or turnaround'; END IF;
  SELECT * INTO prior FROM public.booking_reservations WHERE vehicle_id=r.vehicle_id AND id IS DISTINCT FROM _id AND status='reservation' AND return_at<=r.pickup_at ORDER BY return_at DESC LIMIT 1;
  IF (prior.id IS NOT NULL AND prior.return_location_id<>r.pickup_location_id) OR (prior.id IS NULL AND COALESCE(v.branch,'')<>loc.code) THEN RAISE EXCEPTION 'Vehicle is not at the selected pickup location'; END IF;
  SELECT * INTO following FROM public.booking_reservations WHERE vehicle_id=r.vehicle_id AND id IS DISTINCT FROM _id AND status='reservation' AND pickup_at>=r.return_at ORDER BY pickup_at LIMIT 1;
  IF following.id IS NOT NULL AND following.pickup_location_id<>r.return_location_id THEN RAISE EXCEPTION 'Return location conflicts with the next draft hold'; END IF;
 END IF;
 IF _id IS NULL THEN
  SELECT NULLIF(reservation_prefix,'') INTO prefix FROM public.booking_location_settings WHERE location_id=r.pickup_location_id;
  INSERT INTO public.booking_reservations(request_id,reservation_no,status,pickup_location_id,return_location_id,pickup_at,return_at,category_id,vehicle_id,customer_first_name,customer_last_name,customer_email,customer_phone,driver_age,agent_name,agent_reference,flight_number,source,notes,cancel_reason,created_by)
  VALUES(r.request_id,'D-'||COALESCE(prefix,'')||nextval('public.booking_reservation_seq')::text,r.status,r.pickup_location_id,r.return_location_id,r.pickup_at,r.return_at,r.category_id,r.vehicle_id,trim(COALESCE(r.customer_first_name,'')),trim(r.customer_last_name),lower(trim(COALESCE(r.customer_email,''))),trim(COALESCE(r.customer_phone,'')),r.driver_age,COALESCE(r.agent_name,''),COALESCE(r.agent_reference,''),upper(COALESCE(r.flight_number,'')),'office',COALESCE(r.notes,''),COALESCE(r.cancel_reason,''),auth.uid()) RETURNING id INTO saved;
 ELSE
  UPDATE public.booking_reservations SET status=r.status,pickup_location_id=r.pickup_location_id,return_location_id=r.return_location_id,pickup_at=r.pickup_at,return_at=r.return_at,category_id=r.category_id,vehicle_id=r.vehicle_id,customer_first_name=trim(COALESCE(r.customer_first_name,'')),customer_last_name=trim(r.customer_last_name),customer_email=lower(trim(COALESCE(r.customer_email,''))),customer_phone=trim(COALESCE(r.customer_phone,'')),driver_age=r.driver_age,agent_name=COALESCE(r.agent_name,''),agent_reference=COALESCE(r.agent_reference,''),flight_number=upper(COALESCE(r.flight_number,'')),notes=COALESCE(r.notes,''),cancel_reason=COALESCE(r.cancel_reason,''),revision=revision+1 WHERE id=_id RETURNING id INTO saved;
 END IF;
 UPDATE public.booking_reservations SET customer_id=r.customer_id,customer_mobile=trim(COALESCE(r.customer_mobile,'')),customer_dob=r.customer_dob,customer_address=trim(COALESCE(r.customer_address,'')),customer_city=trim(COALESCE(r.customer_city,'')),customer_state=trim(COALESCE(r.customer_state,'')),customer_postcode=trim(COALESCE(r.customer_postcode,'')),customer_country=COALESCE(NULLIF(trim(COALESCE(r.customer_country,'')),''),'New Zealand'),licence_number=upper(trim(COALESCE(r.licence_number,''))),licence_issued_in=trim(COALESCE(r.licence_issued_in,'')),licence_expiry=r.licence_expiry WHERE id=saved;
 INSERT INTO public.booking_reservation_history(reservation_id,changed_by,action,detail) VALUES(saved,auth.uid(),CASE WHEN _id IS NULL THEN 'created' WHEN old.vehicle_id IS DISTINCT FROM r.vehicle_id THEN 'allocation' WHEN old.status IS DISTINCT FROM r.status THEN 'status' ELSE 'updated' END,jsonb_build_object('before',CASE WHEN _id IS NULL THEN NULL ELSE to_jsonb(old)-'request_id' END,'after',(SELECT to_jsonb(b)-'request_id' FROM public.booking_reservations b WHERE b.id=saved)));
 RETURN saved;
END; $$;
REVOKE ALL ON FUNCTION public.booking_reservation_save(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_reservation_save(uuid,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.booking_customer_search(_q text) RETURNS TABLE(id uuid, first_name text, last_name text, email text, phone text, mobile text, dob date, address text, suburb text, city text, state_province text, postcode text, country text, license_number text, license_country text, license_expiry date) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE q text := lower(trim(COALESCE(_q,''))); digits text := regexp_replace(COALESCE(_q,''),'[^0-9]','','g');
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 IF length(q)<2 OR length(q)>80 THEN RETURN; END IF;
 RETURN QUERY SELECT c.id,c.first_name,c.last_name,c.email,c.phone,c.mobile,c.dob,c.address,c.suburb,c.city,c.state_province,c.postcode,c.country,c.license_number,c.license_country,c.license_expiry FROM public.customers c
  WHERE lower(c.last_name) LIKE q||'%' OR lower(c.email) LIKE q||'%' OR (length(digits)>=4 AND (regexp_replace(COALESCE(c.mobile,''),'[^0-9]','','g') LIKE '%'||digits||'%' OR regexp_replace(COALESCE(c.phone,''),'[^0-9]','','g') LIKE '%'||digits||'%'))
  ORDER BY c.last_name, c.first_name LIMIT 10;
END; $$;
REVOKE ALL ON FUNCTION public.booking_customer_search(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_customer_search(text) TO authenticated;