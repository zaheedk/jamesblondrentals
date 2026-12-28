CREATE FUNCTION public.booking_import_rcm_20261228(_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE item jsonb; old public.booking_reservations; nextrow public.booking_reservations; fin public.booking_rcm_financials; added integer:=0; changed integer:=0; financial integer:=0; hold_count integer:=0; saved_id uuid;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Server import only' USING ERRCODE='42501'; END IF;
 IF _payload->>'source'<>'rcm-import-2026-12-28' OR _payload->>'file'<>'Booking_Export_3.xlsx' OR jsonb_typeof(_payload->'new') IS DISTINCT FROM 'array' OR jsonb_typeof(_payload->'changes') IS DISTINCT FROM 'array' OR jsonb_typeof(_payload->'financial') IS DISTINCT FROM 'array' OR jsonb_typeof(_payload->'references') IS DISTINCT FROM 'array' OR jsonb_array_length(_payload->'references')>2000 THEN RAISE EXCEPTION 'Invalid import'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 PERFORM pg_advisory_xact_lock(hashtext('booking-reservation-allocation'));
 FOR item IN SELECT value FROM jsonb_array_elements(_payload->'new') LOOP
  IF EXISTS(SELECT 1 FROM public.booking_reservations WHERE reservation_no=item->>'reservation_no') THEN RAISE EXCEPTION 'New booking already exists: %',item->>'reservation_no'; END IF;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(_payload->'changes') LOOP
  SELECT * INTO old FROM public.booking_reservations WHERE id=(item->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR old.source NOT LIKE 'rcm-import-%' OR old.reservation_no IS DISTINCT FROM item->>'reservation_no' OR old.revision IS DISTINCT FROM (item->>'revision')::integer THEN RAISE EXCEPTION 'Booking changed; compare again: %',item->>'reservation_no'; END IF;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(_payload->'financial') LOOP
  SELECT * INTO fin FROM public.booking_rcm_financials WHERE reservation_no=item#>>'{record,reservation_no}' FOR UPDATE;
  IF (FOUND AND fin.updated_at IS DISTINCT FROM (item->>'previous_updated_at')::timestamptz) OR (NOT FOUND AND item->>'previous_updated_at' IS NOT NULL) THEN RAISE EXCEPTION 'Saved charges changed; compare again'; END IF;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(_payload->'new') LOOP
  nextrow=jsonb_populate_record(NULL::public.booking_reservations,item);
  INSERT INTO public.booking_reservations(reservation_no,status,pickup_location_id,return_location_id,pickup_at,return_at,category_id,vehicle_id,customer_first_name,customer_last_name,customer_email,customer_phone,customer_mobile,customer_dob,customer_address,customer_city,customer_state,customer_postcode,customer_country,licence_number,licence_issued_in,licence_expiry,driver_age,agent_name,agent_reference,notes,form_data,pricing_status,source,created_at)
  VALUES(nextrow.reservation_no,nextrow.status,nextrow.pickup_location_id,nextrow.return_location_id,nextrow.pickup_at,nextrow.return_at,nextrow.category_id,nextrow.vehicle_id,nextrow.customer_first_name,nextrow.customer_last_name,nextrow.customer_email,nextrow.customer_phone,nextrow.customer_mobile,nextrow.customer_dob,nextrow.customer_address,nextrow.customer_city,nextrow.customer_state,nextrow.customer_postcode,nextrow.customer_country,nextrow.licence_number,nextrow.licence_issued_in,nextrow.licence_expiry,nextrow.driver_age,nextrow.agent_name,nextrow.agent_reference,nextrow.notes,nextrow.form_data,'rcm_actual',_payload->>'source',coalesce(nextrow.created_at,now())) RETURNING id INTO saved_id;
  INSERT INTO public.booking_reservation_history(reservation_id,action,detail) VALUES(saved_id,'rcm_import',jsonb_build_object('file',_payload->>'file','rcm_updated',false)); added=added+1;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(_payload->'changes') LOOP
  SELECT * INTO old FROM public.booking_reservations WHERE id=(item->>'id')::uuid;
  nextrow=jsonb_populate_record(old,item->'changes');
  IF item->'changes' ? 'form_data' THEN nextrow.form_data=old.form_data||(item#>'{changes,form_data}'); END IF;
  UPDATE public.booking_reservations SET status=nextrow.status,pickup_location_id=nextrow.pickup_location_id,return_location_id=nextrow.return_location_id,pickup_at=nextrow.pickup_at,return_at=nextrow.return_at,category_id=nextrow.category_id,vehicle_id=nextrow.vehicle_id,customer_first_name=nextrow.customer_first_name,customer_last_name=nextrow.customer_last_name,customer_email=nextrow.customer_email,customer_phone=nextrow.customer_phone,customer_mobile=nextrow.customer_mobile,customer_dob=nextrow.customer_dob,customer_address=nextrow.customer_address,customer_city=nextrow.customer_city,customer_state=nextrow.customer_state,customer_postcode=nextrow.customer_postcode,customer_country=nextrow.customer_country,licence_number=nextrow.licence_number,licence_issued_in=nextrow.licence_issued_in,licence_expiry=nextrow.licence_expiry,driver_age=nextrow.driver_age,agent_name=nextrow.agent_name,agent_reference=nextrow.agent_reference,notes=nextrow.notes,form_data=nextrow.form_data,pricing_status='rcm_actual',source=_payload->>'source',revision=old.revision+1,updated_at=now() WHERE id=old.id;
  INSERT INTO public.booking_reservation_history(reservation_id,action,detail) VALUES(old.id,'rcm_import',jsonb_build_object('file',_payload->>'file','fields',(SELECT jsonb_agg(k) FROM jsonb_object_keys(item->'changes') k),'rcm_updated',false)); changed=changed+1;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(_payload->'financial') LOOP
  IF NOT EXISTS(SELECT 1 FROM public.booking_reservations WHERE reservation_no=item#>>'{record,reservation_no}' AND source LIKE 'rcm-import-%') THEN RAISE EXCEPTION 'Imported reservation missing for charges'; END IF;
  fin=jsonb_populate_record(NULL::public.booking_rcm_financials,item->'record');
  INSERT INTO public.booking_rcm_financials(reservation_no,status,pickup_location,pickup_date,return_date,customer_name,booking_total,total_rates,payments,source_file,days,daily_rates,extra_fees,insurance_total,extras_total,state_tax,sales_tax,agent_commission,agent_collected)
  VALUES(fin.reservation_no,fin.status,fin.pickup_location,fin.pickup_date,fin.return_date,fin.customer_name,fin.booking_total,fin.total_rates,fin.payments,_payload->>'file',fin.days,fin.daily_rates,fin.extra_fees,fin.insurance_total,fin.extras_total,fin.state_tax,fin.sales_tax,fin.agent_commission,fin.agent_collected)
  ON CONFLICT(reservation_no) DO UPDATE SET status=EXCLUDED.status,pickup_location=EXCLUDED.pickup_location,pickup_date=EXCLUDED.pickup_date,return_date=EXCLUDED.return_date,customer_name=EXCLUDED.customer_name,booking_total=EXCLUDED.booking_total,total_rates=EXCLUDED.total_rates,payments=EXCLUDED.payments,source_file=EXCLUDED.source_file,days=EXCLUDED.days,daily_rates=EXCLUDED.daily_rates,extra_fees=EXCLUDED.extra_fees,insurance_total=EXCLUDED.insurance_total,extras_total=EXCLUDED.extras_total,state_tax=EXCLUDED.state_tax,sales_tax=EXCLUDED.sales_tax,agent_commission=EXCLUDED.agent_commission,agent_collected=EXCLUDED.agent_collected;
  financial=financial+1;
 END LOOP;
 UPDATE public.interim_occupancies o SET active=false WHERE o.source_key IN (SELECT 'rcm-'||value FROM jsonb_array_elements_text(_payload->'references')) AND NOT EXISTS(SELECT 1 FROM public.booking_reservations r JOIN public.vehicles v ON v.id=r.vehicle_id JOIN public.interim_vehicles iv ON iv.id=v.rego WHERE 'rcm-'||r.reservation_no=o.source_key AND r.status IN ('reservation','on_hire') AND r.return_at>now());
 INSERT INTO public.interim_occupancies(source_key,vehicle_id,starts_at,ends_at,pickup_branch,dropoff_branch,kind,booking_reference,active)
 SELECT 'rcm-'||r.reservation_no,v.rego,r.pickup_at,r.return_at,p.code,d.code,'imported',r.reservation_no,true FROM public.booking_reservations r JOIN public.vehicles v ON v.id=r.vehicle_id JOIN public.interim_vehicles iv ON iv.id=v.rego JOIN public.branches p ON p.id=r.pickup_location_id JOIN public.branches d ON d.id=r.return_location_id WHERE r.reservation_no IN(SELECT value FROM jsonb_array_elements_text(_payload->'references')) AND r.source LIKE 'rcm-import-%' AND r.status IN ('reservation','on_hire') AND r.return_at>now()
 ON CONFLICT(source_key) DO UPDATE SET vehicle_id=EXCLUDED.vehicle_id,starts_at=EXCLUDED.starts_at,ends_at=EXCLUDED.ends_at,pickup_branch=EXCLUDED.pickup_branch,dropoff_branch=EXCLUDED.dropoff_branch,booking_reference=EXCLUDED.booking_reference,active=true;
 GET DIAGNOSTICS hold_count=ROW_COUNT;
 RETURN jsonb_build_object('added',added,'updated',changed,'financial_updated',financial,'active_holds_synced',hold_count);
END; $$;
REVOKE ALL ON FUNCTION public.booking_import_rcm_20261228(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_import_rcm_20261228(jsonb) TO service_role;