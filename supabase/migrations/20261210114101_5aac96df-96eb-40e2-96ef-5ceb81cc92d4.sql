CREATE OR REPLACE FUNCTION public.booking_maintenance_save(_id uuid, _revision integer, _data jsonb, _staff uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old public.booking_reservations; r public.booking_reservations; v public.vehicles; p public.branches; d public.branches; c public.vehicle_categories; own_hold uuid; live public.interim_reservations; pad numeric; active_hold boolean; allocation_changed boolean; prev public.booking_reservations; nxt public.booking_reservations;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR _staff IS NULL OR NOT (public.has_role(_staff,'admin') OR public.has_role(_staff,'moderator')) THEN RAISE EXCEPTION 'Office staff access required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 PERFORM pg_advisory_xact_lock(hashtext('booking-reservation-allocation'));
 SELECT * INTO old FROM public.booking_reservations WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
 IF old.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'This booking changed; reopen it before saving'; END IF;
 IF jsonb_typeof(_data) IS DISTINCT FROM 'object' OR pg_column_size(_data)>40000 OR EXISTS(SELECT 1 FROM jsonb_object_keys(_data) k WHERE k NOT IN ('customer_first_name','customer_last_name','customer_email','customer_phone','customer_id','customer_mobile','customer_dob','customer_address','customer_city','customer_state','customer_postcode','customer_country','licence_number','licence_issued_in','licence_expiry','driver_age','flight_number','notes','form_data','additional_drivers','status','pickup_location_id','return_location_id','pickup_at','return_at','category_id','vehicle_id','agent_name','agent_reference','cancel_reason')) THEN RAISE EXCEPTION 'Unsupported booking details'; END IF;
 r=jsonb_populate_record(old,_data);
 PERFORM public.booking_validate_reservation_json(r.form_data,r.additional_drivers);
 IF r.status IS NULL OR r.status NOT IN ('reservation','quotation','on_hire','returned','cancelled','maintenance') THEN RAISE EXCEPTION 'Invalid booking status'; END IF;
 IF r.pickup_at IS NULL OR r.return_at IS NULL OR r.return_at<=r.pickup_at OR r.return_at>r.pickup_at+interval '366 days' THEN RAISE EXCEPTION 'Enter a valid pickup and return time'; END IF;
 SELECT * INTO p FROM public.branches WHERE id=r.pickup_location_id; SELECT * INTO d FROM public.branches WHERE id=r.return_location_id; SELECT * INTO c FROM public.vehicle_categories WHERE id=r.category_id;
 IF p.id IS NULL OR d.id IS NULL OR c.id IS NULL THEN RAISE EXCEPTION 'Choose valid locations and category'; END IF;
 IF length(trim(coalesce(r.customer_last_name,''))) NOT BETWEEN 1 AND 80 OR length(r.customer_first_name)>80 OR length(r.customer_email)>254 OR (r.customer_email<>'' AND r.customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') OR length(r.customer_phone)>30 OR length(r.customer_mobile)>30 OR length(r.customer_address)>200 OR length(r.customer_city)>80 OR length(r.customer_state)>80 OR length(r.customer_postcode)>12 OR length(r.customer_country)>60 OR length(r.licence_number)>40 OR length(r.licence_issued_in)>60 OR length(r.flight_number)>20 OR length(r.notes)>4000 OR length(r.agent_name)>120 OR length(r.agent_reference)>60 OR length(r.cancel_reason)>500 OR (r.driver_age IS NOT NULL AND (r.driver_age<16 OR r.driver_age>100)) OR (r.customer_dob IS NOT NULL AND (r.customer_dob>current_date OR r.customer_dob<'1900-01-01')) THEN RAISE EXCEPTION 'Check customer and booking details'; END IF;
 IF r.customer_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.customers WHERE id=r.customer_id) THEN RAISE EXCEPTION 'Customer not found'; END IF;
 IF r.status='cancelled' AND length(trim(coalesce(r.cancel_reason,'')))=0 THEN RAISE EXCEPTION 'Enter a cancellation reason'; END IF;
 IF r.status='quotation' AND r.vehicle_id IS NOT NULL THEN RAISE EXCEPTION 'Quotations cannot allocate vehicles'; END IF;
 active_hold=r.status IN ('reservation','on_hire','maintenance');
 allocation_changed=ROW(r.vehicle_id,r.category_id,r.pickup_location_id,r.return_location_id,r.pickup_at,r.return_at,r.status) IS DISTINCT FROM ROW(old.vehicle_id,old.category_id,old.pickup_location_id,old.return_location_id,old.pickup_at,old.return_at,old.status);
 IF old.interim_id IS NOT NULL THEN
  SELECT * INTO live FROM public.interim_reservations WHERE id=old.interim_id FOR UPDATE; own_hold=live.occupancy_id;
  IF r.vehicle_id IS NULL OR r.status='quotation' THEN RAISE EXCEPTION 'A live website or broker booking must retain a vehicle; cancel it to release the hold'; END IF;
  IF r.driver_age IS NOT NULL AND (r.driver_age<21 OR r.driver_age>99) THEN RAISE EXCEPTION 'Live booking driver age must be 21 to 99'; END IF;
 ELSE
  SELECT id INTO own_hold FROM public.interim_occupancies WHERE source_key='rcm-'||old.reservation_no OR (kind='rcm_manual' AND booking_reference=regexp_replace(old.reservation_no,'^#','')) OR source_key='desk:'||_id::text ORDER BY created_at LIMIT 1;
 END IF;
 IF allocation_changed AND r.vehicle_id IS NOT NULL THEN
  SELECT * INTO v FROM public.vehicles WHERE id=r.vehicle_id;
  IF v.id IS NULL OR (active_hold AND NOT v.active) THEN RAISE EXCEPTION 'Vehicle not found or inactive'; END IF;
  IF lower(trim(coalesce(v.category,''))) NOT IN (lower(trim(c.code)),lower(trim(c.name))) THEN RAISE EXCEPTION 'Vehicle does not match the selected category'; END IF;
  pad=greatest(2,coalesce((SELECT turnaround_hours FROM public.booking_location_settings WHERE location_id=p.id),0));
  IF active_hold THEN
   IF EXISTS(SELECT 1 FROM public.booking_reservations o LEFT JOIN public.booking_location_settings s ON s.location_id=o.return_location_id WHERE o.id<>_id AND o.vehicle_id=r.vehicle_id AND o.status IN ('reservation','on_hire','maintenance') AND o.pickup_at<r.return_at+make_interval(secs=>greatest(pad,coalesce(s.turnaround_hours,0))*3600) AND o.return_at>r.pickup_at-make_interval(secs=>greatest(pad,coalesce(s.turnaround_hours,0))*3600)) OR EXISTS(SELECT 1 FROM public.interim_occupancies o WHERE upper(o.vehicle_id)=upper(v.rego) AND o.active AND o.id IS DISTINCT FROM own_hold AND o.starts_at<r.return_at+make_interval(secs=>pad*3600) AND o.ends_at>r.pickup_at-make_interval(secs=>pad*3600)) THEN RAISE EXCEPTION 'Vehicle has an overlapping booking or turnaround'; END IF;
   IF EXISTS(SELECT 1 FROM public.interim_vehicles WHERE upper(id)=upper(v.rego) AND status<>'clear') THEN RAISE EXCEPTION 'Vehicle is blocked for booking'; END IF;
   SELECT * INTO prev FROM public.booking_reservations WHERE vehicle_id=r.vehicle_id AND id<>_id AND status IN ('reservation','on_hire','returned','maintenance') AND return_at<=r.pickup_at ORDER BY return_at DESC LIMIT 1;
   IF coalesce((SELECT dropoff_branch FROM public.interim_occupancies WHERE upper(vehicle_id)=upper(v.rego) AND active AND id IS DISTINCT FROM own_hold AND ends_at<=r.pickup_at ORDER BY ends_at DESC LIMIT 1),(SELECT code FROM public.branches WHERE id=prev.return_location_id),v.branch) IS DISTINCT FROM p.code THEN RAISE EXCEPTION 'Vehicle is not at the pickup location'; END IF;
   SELECT * INTO nxt FROM public.booking_reservations WHERE vehicle_id=r.vehicle_id AND id<>_id AND status IN ('reservation','on_hire','maintenance') AND pickup_at>=r.return_at ORDER BY pickup_at LIMIT 1;
   IF (nxt.id IS NOT NULL AND nxt.pickup_location_id<>d.id) OR EXISTS(SELECT 1 FROM public.interim_occupancies WHERE upper(vehicle_id)=upper(v.rego) AND active AND id IS DISTINCT FROM own_hold AND starts_at=(SELECT min(starts_at) FROM public.interim_occupancies WHERE upper(vehicle_id)=upper(v.rego) AND active AND id IS DISTINCT FROM own_hold AND starts_at>=r.return_at) AND pickup_branch<>d.code) THEN RAISE EXCEPTION 'Return location conflicts with the next booking'; END IF;
  END IF;
 END IF;
 IF allocation_changed AND old.interim_id IS NOT NULL THEN
  UPDATE public.interim_occupancies SET vehicle_id=v.rego,starts_at=r.pickup_at,ends_at=r.return_at,pickup_branch=p.code,dropoff_branch=d.code,active=active_hold WHERE id=own_hold;
 ELSIF allocation_changed AND own_hold IS NOT NULL THEN
  UPDATE public.interim_occupancies SET vehicle_id=coalesce(v.rego,vehicle_id),starts_at=r.pickup_at,ends_at=r.return_at,pickup_branch=p.code,dropoff_branch=d.code,active=active_hold AND r.vehicle_id IS NOT NULL WHERE id=own_hold;
 ELSIF allocation_changed AND active_hold AND v.id IS NOT NULL AND EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=v.rego) THEN
  INSERT INTO public.interim_occupancies(source_key,vehicle_id,starts_at,ends_at,pickup_branch,dropoff_branch,kind,booking_reference) VALUES('desk:'||_id::text,v.rego,r.pickup_at,r.return_at,p.code,d.code,'imported',old.reservation_no);
 END IF;
 IF old.interim_id IS NOT NULL THEN
  UPDATE public.interim_reservations SET vehicle_id=coalesce(v.rego,vehicle_id),branch=p.code,starts_at=r.pickup_at,ends_at=r.return_at,customer_name=trim(r.customer_first_name||' '||r.customer_last_name),customer_email=lower(trim(r.customer_email)),customer_phone=coalesce(nullif(r.customer_mobile,''),r.customer_phone),driver_age=r.driver_age,staff_note=r.notes,status=CASE WHEN r.status='cancelled' THEN 'cancelled' WHEN r.status='returned' THEN 'completed' ELSE status END WHERE id=old.interim_id;
 END IF;
 UPDATE public.booking_reservations SET status=r.status,pickup_location_id=r.pickup_location_id,return_location_id=r.return_location_id,pickup_at=r.pickup_at,return_at=r.return_at,category_id=r.category_id,vehicle_id=r.vehicle_id,customer_first_name=trim(r.customer_first_name),customer_last_name=trim(r.customer_last_name),customer_email=lower(trim(r.customer_email)),customer_phone=r.customer_phone,customer_id=r.customer_id,customer_mobile=r.customer_mobile,customer_dob=r.customer_dob,customer_address=r.customer_address,customer_city=r.customer_city,customer_state=r.customer_state,customer_postcode=r.customer_postcode,customer_country=r.customer_country,licence_number=r.licence_number,licence_issued_in=r.licence_issued_in,licence_expiry=r.licence_expiry,driver_age=r.driver_age,flight_number=r.flight_number,agent_name=r.agent_name,agent_reference=r.agent_reference,cancel_reason=r.cancel_reason,notes=r.notes,form_data=r.form_data,additional_drivers=r.additional_drivers,revision=old.revision+1,updated_at=now() WHERE id=_id;
 INSERT INTO public.booking_reservation_history(reservation_id,changed_by,action,detail) VALUES(_id,_staff,'booking_maintenance',jsonb_build_object('before',to_jsonb(old),'after',(SELECT to_jsonb(b) FROM public.booking_reservations b WHERE id=_id),'rcm_updated',false));
 RETURN old.revision+1;
END $$;
REVOKE ALL ON FUNCTION public.booking_maintenance_save(uuid,integer,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_maintenance_save(uuid,integer,jsonb,uuid) TO service_role;