CREATE OR REPLACE FUNCTION public.interim_submit(_request_id uuid, _candidates text[], _branch text, _start timestamp with time zone, _end timestamp with time zone, _name text, _email text, _phone text, _age integer, _quote jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE v text; o uuid; dest text; result public.interim_reservations; pass integer; c record; released text;
BEGIN
PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
SELECT * INTO result FROM public.interim_reservations WHERE request_id=_request_id;
IF FOUND THEN IF result.customer_email<>_email OR result.starts_at<>_start OR result.ends_at<>_end OR result.branch<>_branch THEN RAISE EXCEPTION 'Request identifier does not match'; END IF; RETURN jsonb_build_object('reference',result.reference,'status',result.status,'quote',result.quote); END IF;
IF NOT EXISTS(SELECT 1 FROM public.interim_settings WHERE id='main' AND enabled) THEN RAISE EXCEPTION 'Temporary reservations are paused'; END IF;
IF _start<=now() OR _end<=_start OR _end>'2027-01-31 23:59:59+13' OR cardinality(_candidates)>187 THEN RAISE EXCEPTION 'Invalid hire dates'; END IF;
dest=coalesce(nullif(_quote->>'dropoff_branch',''),_branch);
IF NOT EXISTS(SELECT 1 FROM public.branches WHERE code=dest) THEN RAISE EXCEPTION 'Invalid return branch'; END IF;
FOREACH v IN ARRAY _candidates LOOP
IF EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=v AND status='clear') AND NOT EXISTS(SELECT 1 FROM public.interim_occupancies WHERE vehicle_id=v AND active AND starts_at<_end+interval '2 hours' AND ends_at>_start-interval '2 hours') AND _branch=COALESCE((SELECT dropoff_branch FROM public.interim_occupancies WHERE vehicle_id=v AND active AND ends_at<=_start-interval '2 hours' ORDER BY ends_at DESC LIMIT 1),(SELECT branch FROM public.interim_vehicles WHERE id=v)) AND NOT EXISTS(SELECT 1 FROM public.interim_occupancies WHERE vehicle_id=v AND active AND starts_at>=_end AND pickup_branch<>dest AND starts_at=(SELECT min(starts_at) FROM public.interim_occupancies WHERE vehicle_id=v AND active AND starts_at>=_end)) THEN
INSERT INTO public.interim_occupancies(vehicle_id,starts_at,ends_at,pickup_branch,dropoff_branch,kind) VALUES(v,_start,_end,_branch,dest,'temporary') RETURNING id INTO o;
INSERT INTO public.interim_reservations(request_id,vehicle_id,occupancy_id,branch,starts_at,ends_at,customer_name,customer_email,customer_phone,driver_age,quote) VALUES(_request_id,v,o,_branch,_start,_end,_name,_email,_phone,_age,_quote) RETURNING * INTO result;
RETURN jsonb_build_object('reference',result.reference,'status',result.status,'quote',result.quote);
END IF; END LOOP;
-- Owner rule (17 Dec 2026): RCM alone decides availability. With a fresh server-recorded RCM confirmation the booking
-- always proceeds: pass 1 uses a vehicle held only by unpaid requests, pass 2 unallocates real future bookings,
-- pass 3 books regardless (blocked vehicle, checkout in progress or hire under way are left in place and noted).
IF _quote->>'rcm_override'='true' AND _quote#>>'{rcm_check,result}'='available' THEN
 FOR pass IN 1..3 LOOP
  FOREACH v IN ARRAY _candidates LOOP
   CONTINUE WHEN NOT EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=v AND (pass=3 OR status='clear'));
   CONTINUE WHEN pass<3 AND EXISTS(SELECT 1 FROM public.interim_occupancies oc JOIN public.interim_reservations r ON r.occupancy_id=oc.id WHERE oc.vehicle_id=v AND oc.active AND oc.starts_at<_end+interval '2 hours' AND oc.ends_at>_start-interval '2 hours' AND coalesce(r.amount_paid,0)=0 AND r.status='pending_review' AND (r.created_at>now()-interval '15 minutes' OR EXISTS(SELECT 1 FROM public.interim_payment_attempts a WHERE a.reservation_id=r.id AND a.status IN ('creating','ready','pending','manual_review','succeeded'))));
   CONTINUE WHEN pass<3 AND EXISTS(SELECT 1 FROM public.interim_occupancies oc WHERE oc.vehicle_id=v AND oc.active AND oc.starts_at<_end+interval '2 hours' AND oc.ends_at>_start-interval '2 hours' AND oc.starts_at<=now() AND NOT EXISTS(SELECT 1 FROM public.interim_reservations r WHERE r.occupancy_id=oc.id AND coalesce(r.amount_paid,0)=0 AND r.status='pending_review'));
   CONTINUE WHEN pass=1 AND EXISTS(SELECT 1 FROM public.interim_occupancies oc WHERE oc.vehicle_id=v AND oc.active AND oc.starts_at<_end+interval '2 hours' AND oc.ends_at>_start-interval '2 hours' AND NOT EXISTS(SELECT 1 FROM public.interim_reservations r WHERE r.occupancy_id=oc.id AND coalesce(r.amount_paid,0)=0 AND r.status='pending_review'));
   released='';
   IF EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=v AND status<>'clear') THEN released=' vehicle is marked blocked in our records;'; END IF;
   FOR c IN SELECT oc.id, oc.booking_reference, r.id AS rid, r.booking_number, r.id IS NOT NULL AND coalesce(r.amount_paid,0)=0 AND r.status='pending_review' AS unpaid,
     r.id IS NOT NULL AND (r.created_at>now()-interval '15 minutes' OR EXISTS(SELECT 1 FROM public.interim_payment_attempts a WHERE a.reservation_id=r.id AND a.status IN ('creating','ready','pending','manual_review','succeeded'))) AS paying,
     oc.starts_at<=now() AS started
     FROM public.interim_occupancies oc LEFT JOIN public.interim_reservations r ON r.occupancy_id=oc.id WHERE oc.vehicle_id=v AND oc.active AND oc.starts_at<_end+interval '2 hours' AND oc.ends_at>_start-interval '2 hours' LOOP
    IF (c.unpaid AND c.paying) OR (NOT c.unpaid AND c.started) THEN
     released=released||' overlaps '||coalesce(c.booking_number::text,c.booking_reference,'hold')||' (left in place);';
     CONTINUE;
    END IF;
    UPDATE public.interim_occupancies SET active=false,staff_note=left(coalesce(nullif(staff_note,'')||' | ','')||'Released: RCM confirmed availability for a new booking',2000) WHERE id=c.id;
    IF c.unpaid THEN
     UPDATE public.interim_reservations SET status='cancelled',staff_note=left(coalesce(nullif(staff_note,'')||' | ','')||'Unpaid request cancelled: RCM confirmed availability for a new booking',2000) WHERE id=c.rid;
     released=released||' cancelled unpaid '||coalesce(c.booking_number::text,'request')||';';
    ELSIF c.rid IS NOT NULL THEN
     UPDATE public.booking_reservations SET vehicle_id=NULL,form_data=coalesce(form_data,'{}'::jsonb)||jsonb_build_object('rcm_unallocated',v,'rcm_override_at',now()) WHERE interim_id=c.rid;
     released=released||' unallocated '||coalesce(c.booking_number::text,'booking')||';';
    ELSE
     UPDATE public.booking_reservations SET vehicle_id=NULL,form_data=coalesce(form_data,'{}'::jsonb)||jsonb_build_object('rcm_unallocated',v,'rcm_override_at',now()) WHERE reservation_no=c.booking_reference AND interim_id IS NULL;
     released=released||' unallocated '||coalesce(c.booking_reference,'hold')||';';
    END IF;
   END LOOP;
   INSERT INTO public.interim_occupancies(vehicle_id,starts_at,ends_at,pickup_branch,dropoff_branch,kind) VALUES(v,_start,_end,_branch,dest,'temporary') RETURNING id INTO o;
   INSERT INTO public.interim_reservations(request_id,vehicle_id,occupancy_id,branch,starts_at,ends_at,customer_name,customer_email,customer_phone,driver_age,quote,staff_note) VALUES(_request_id,v,o,_branch,_start,_end,_name,_email,_phone,_age,_quote,left('Booked on RCM availability over our records:'||released,2000)) RETURNING * INTO result;
   RETURN jsonb_build_object('reference',result.reference,'status',result.status,'quote',result.quote);
  END LOOP;
 END LOOP;
END IF;
RAISE EXCEPTION 'Vehicle was just reserved or is unavailable; please search again'; END; $function$;

CREATE OR REPLACE FUNCTION public.interim_apply_payment(_attempt uuid, _intent text, _order text, _amount numeric, _currency text, _status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p public.interim_payment_attempts; r public.interim_reservations; next_status text; held boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 SELECT * INTO p FROM public.interim_payment_attempts WHERE id=_attempt FOR UPDATE;
 IF NOT FOUND OR p.intent_id IS DISTINCT FROM _intent OR p.merchant_order_id IS DISTINCT FROM _order OR p.amount IS DISTINCT FROM _amount OR p.currency IS DISTINCT FROM _currency THEN RAISE EXCEPTION 'Payment does not match the saved booking'; END IF;
 SELECT * INTO r FROM public.interim_reservations WHERE id=p.reservation_id FOR UPDATE;
 IF p.status='succeeded' THEN RETURN jsonb_build_object('confirmed',r.status='accepted','payment_status',r.payment_status,'amount_paid',r.amount_paid); END IF;
 next_status=CASE WHEN _status='SUCCEEDED' THEN 'succeeded' WHEN _status='CANCELLED' THEN 'cancelled' WHEN _status IN ('FAILED','EXPIRED') THEN 'failed' ELSE 'pending' END;
 IF p.status='manual_review' AND _status<>'SUCCEEDED' THEN RETURN jsonb_build_object('confirmed',false,'payment_status',r.payment_status,'amount_paid',r.amount_paid); END IF;
 UPDATE public.interim_payment_attempts SET status=next_status,provider_status=_status WHERE id=p.id;
 IF _status='SUCCEEDED' THEN
  -- A vehicle block in our records no longer withholds confirmation: RCM decides availability (owner rule, 17 Dec 2026).
  held=r.status NOT IN ('cancelled','completed') AND r.starts_at>now() AND EXISTS(SELECT 1 FROM public.interim_occupancies WHERE id=r.occupancy_id AND active);
  UPDATE public.interim_reservations SET amount_paid=p.amount,payment_status=CASE WHEN p.amount>=p.total THEN 'paid' ELSE 'deposit_paid' END,status=CASE WHEN held THEN 'accepted' ELSE status END WHERE id=r.id RETURNING * INTO r;
  IF NOT held THEN UPDATE public.interim_payment_attempts SET error='Payment received after allocation changed; staff review required' WHERE id=p.id; END IF;
 END IF;
 RETURN jsonb_build_object('confirmed',_status='SUCCEEDED' AND r.status='accepted','payment_status',r.payment_status,'amount_paid',r.amount_paid);
END; $function$;

CREATE OR REPLACE FUNCTION public.interim_claim_payment(_request_id uuid, _reference text, _type text, _method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.interim_reservations; p public.interim_payment_attempts; gst boolean; total numeric; charge numeric; new_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 SELECT * INTO r FROM public.interim_reservations WHERE request_id=_request_id AND reference=_reference FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
 -- A vehicle block in our records no longer stops payment: RCM decides availability (owner rule, 17 Dec 2026).
 IF r.status IN ('cancelled','completed') OR r.starts_at<=now() OR NOT EXISTS(SELECT 1 FROM public.interim_occupancies WHERE id=r.occupancy_id AND active) THEN RAISE EXCEPTION 'This booking needs staff review before payment'; END IF;
 IF _type NOT IN ('deposit','full') OR _method NOT IN ('card','klarna') THEN RAISE EXCEPTION 'Invalid payment choice'; END IF;
 SELECT * INTO p FROM public.interim_payment_attempts WHERE reservation_id=r.id AND status IN ('creating','ready','pending','manual_review','succeeded') ORDER BY created_at DESC LIMIT 1;
 IF FOUND THEN RETURN jsonb_build_object('attempt',to_jsonb(p),'created',false); END IF;
 IF r.amount_paid>0 THEN RAISE EXCEPTION 'Payment already received; contact staff for any remaining balance'; END IF;
 SELECT rates_include_gst INTO gst FROM public.interim_settings WHERE id='main' AND enabled;
 IF gst IS NULL THEN RAISE EXCEPTION 'Final price needs staff approval before online payment'; END IF;
 total=round(((r.quote->>'rental')::numeric+(r.quote->'selected_insurance'->>'total')::numeric
   +coalesce((r.quote->>'extras_total')::numeric,0)+coalesce((r.quote->>'after_hours_total')::numeric,0))*(CASE WHEN gst THEN 1 ELSE 1.15 END),2);
 IF total IS NULL OR total<=0 OR total>20000 THEN RAISE EXCEPTION 'Final price needs staff review'; END IF;
 charge=CASE WHEN _type='deposit' THEN least(50,total) ELSE total END;
 new_id=gen_random_uuid();
 INSERT INTO public.interim_payment_attempts(id,reservation_id,payment_type,payment_method,amount,total,merchant_order_id) VALUES(new_id,r.id,_type,_method,charge,total,'jb-'||new_id::text) RETURNING * INTO p;
 RETURN jsonb_build_object('attempt',to_jsonb(p),'created',true);
END; $function$;