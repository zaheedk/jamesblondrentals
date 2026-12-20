-- Releases the holds that conflict with a reservation booked on RCM availability, only once that reservation is paid and accepted.
CREATE OR REPLACE FUNCTION public.interim_release_conflicts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c record; released text:='';
BEGIN
 IF NEW.quote->>'rcm_override' IS DISTINCT FROM 'true' OR NEW.quote#>>'{rcm_check,result}' IS DISTINCT FROM 'available' OR NEW.starts_at<=now() THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 IF NOT EXISTS(SELECT 1 FROM public.interim_occupancies WHERE id=NEW.occupancy_id AND active) THEN RETURN NULL; END IF;
 FOR c IN SELECT oc.id, oc.booking_reference, r.id AS rid, r.booking_number, r.id IS NOT NULL AND coalesce(r.amount_paid,0)=0 AND r.status='pending_review' AS unpaid,
   r.id IS NOT NULL AND (r.created_at>now()-interval '15 minutes' OR EXISTS(SELECT 1 FROM public.interim_payment_attempts a WHERE a.reservation_id=r.id AND a.status IN ('creating','ready','pending','manual_review','succeeded'))) AS paying,
   oc.starts_at<=now() AS started
   FROM public.interim_occupancies oc LEFT JOIN public.interim_reservations r ON r.occupancy_id=oc.id
   WHERE oc.vehicle_id=NEW.vehicle_id AND oc.active AND oc.id<>NEW.occupancy_id AND oc.starts_at<NEW.ends_at+interval '2 hours' AND oc.ends_at>NEW.starts_at-interval '2 hours' LOOP
  IF (c.unpaid AND c.paying) OR (NOT c.unpaid AND c.started) THEN
   released=released||' overlaps '||coalesce(c.booking_number::text,c.booking_reference,'hold')||' (left in place);';
   CONTINUE;
  END IF;
  UPDATE public.interim_occupancies SET active=false,staff_note=left(coalesce(nullif(staff_note,'')||' | ','')||'Released: RCM confirmed availability for a paid booking',2000) WHERE id=c.id;
  IF c.unpaid THEN
   UPDATE public.interim_reservations SET status='cancelled',staff_note=left(coalesce(nullif(staff_note,'')||' | ','')||'Unpaid request cancelled: RCM confirmed availability for a paid booking',2000) WHERE id=c.rid;
   released=released||' cancelled unpaid '||coalesce(c.booking_number::text,'request')||';';
  ELSIF c.rid IS NOT NULL THEN
   UPDATE public.booking_reservations SET vehicle_id=NULL,form_data=coalesce(form_data,'{}'::jsonb)||jsonb_build_object('rcm_unallocated',NEW.vehicle_id,'rcm_override_at',now()) WHERE interim_id=c.rid;
   released=released||' unallocated '||coalesce(c.booking_number::text,'booking')||';';
  ELSE
   UPDATE public.booking_reservations SET vehicle_id=NULL,form_data=coalesce(form_data,'{}'::jsonb)||jsonb_build_object('rcm_unallocated',NEW.vehicle_id,'rcm_override_at',now()) WHERE reservation_no=c.booking_reference AND interim_id IS NULL;
   released=released||' unallocated '||coalesce(c.booking_reference,'hold')||';';
  END IF;
 END LOOP;
 IF released<>'' THEN
  UPDATE public.interim_reservations SET staff_note=left(coalesce(nullif(staff_note,'')||' | ','')||'After payment:'||released,2000) WHERE id=NEW.id;
 END IF;
 RETURN NULL;
END; $function$;

REVOKE ALL ON FUNCTION public.interim_release_conflicts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.interim_release_conflicts() TO service_role;

DROP TRIGGER IF EXISTS interim_release_conflicts_on_payment ON public.interim_reservations;
CREATE TRIGGER interim_release_conflicts_on_payment AFTER UPDATE OF amount_paid, status ON public.interim_reservations
FOR EACH ROW WHEN (NEW.amount_paid>0 AND NEW.status='accepted' AND (coalesce(OLD.amount_paid,0)=0 OR OLD.status<>'accepted'))
EXECUTE FUNCTION public.interim_release_conflicts();

-- An unpaid reservation no longer changes anyone else's booking: it is saved over the existing hold with a note,
-- and the trigger above releases the conflicts once its payment is verified.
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
-- always proceeds. The vehicle is chosen in the same order as before (pass 1: held only by unpaid requests, pass 2: real
-- future bookings, pass 3: anything), but nothing is released here: conflicts give way only after verified payment.
IF _quote->>'rcm_override'='true' AND _quote#>>'{rcm_check,result}'='available' THEN
 FOR pass IN 1..3 LOOP
  FOREACH v IN ARRAY _candidates LOOP
   CONTINUE WHEN NOT EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=v AND (pass=3 OR status='clear'));
   CONTINUE WHEN pass<3 AND EXISTS(SELECT 1 FROM public.interim_occupancies oc JOIN public.interim_reservations r ON r.occupancy_id=oc.id WHERE oc.vehicle_id=v AND oc.active AND oc.starts_at<_end+interval '2 hours' AND oc.ends_at>_start-interval '2 hours' AND coalesce(r.amount_paid,0)=0 AND r.status='pending_review' AND (r.created_at>now()-interval '15 minutes' OR EXISTS(SELECT 1 FROM public.interim_payment_attempts a WHERE a.reservation_id=r.id AND a.status IN ('creating','ready','pending','manual_review','succeeded'))));
   CONTINUE WHEN pass<3 AND EXISTS(SELECT 1 FROM public.interim_occupancies oc WHERE oc.vehicle_id=v AND oc.active AND oc.starts_at<_end+interval '2 hours' AND oc.ends_at>_start-interval '2 hours' AND oc.starts_at<=now() AND NOT EXISTS(SELECT 1 FROM public.interim_reservations r WHERE r.occupancy_id=oc.id AND coalesce(r.amount_paid,0)=0 AND r.status='pending_review'));
   CONTINUE WHEN pass=1 AND EXISTS(SELECT 1 FROM public.interim_occupancies oc WHERE oc.vehicle_id=v AND oc.active AND oc.starts_at<_end+interval '2 hours' AND oc.ends_at>_start-interval '2 hours' AND NOT EXISTS(SELECT 1 FROM public.interim_reservations r WHERE r.occupancy_id=oc.id AND coalesce(r.amount_paid,0)=0 AND r.status='pending_review'));
   released='';
   IF EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=v AND status<>'clear') THEN released=' vehicle is marked blocked in our records;'; END IF;
   FOR c IN SELECT oc.booking_reference, r.booking_number
     FROM public.interim_occupancies oc LEFT JOIN public.interim_reservations r ON r.occupancy_id=oc.id WHERE oc.vehicle_id=v AND oc.active AND oc.starts_at<_end+interval '2 hours' AND oc.ends_at>_start-interval '2 hours' LOOP
    released=released||' overlaps '||coalesce(c.booking_number::text,c.booking_reference,'hold')||';';
   END LOOP;
   INSERT INTO public.interim_occupancies(vehicle_id,starts_at,ends_at,pickup_branch,dropoff_branch,kind) VALUES(v,_start,_end,_branch,dest,'temporary') RETURNING id INTO o;
   INSERT INTO public.interim_reservations(request_id,vehicle_id,occupancy_id,branch,starts_at,ends_at,customer_name,customer_email,customer_phone,driver_age,quote,staff_note) VALUES(_request_id,v,o,_branch,_start,_end,_name,_email,_phone,_age,_quote,left('Booked on RCM availability over our records:'||released||' nothing is released until payment is verified',2000)) RETURNING * INTO result;
   RETURN jsonb_build_object('reference',result.reference,'status',result.status,'quote',result.quote);
  END LOOP;
 END LOOP;
END IF;
RAISE EXCEPTION 'Vehicle was just reserved or is unavailable; please search again'; END; $function$;

REVOKE ALL ON FUNCTION public.interim_submit(uuid,text[],text,timestamp with time zone,timestamp with time zone,text,text,text,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.interim_submit(uuid,text[],text,timestamp with time zone,timestamp with time zone,text,text,text,integer,jsonb) TO service_role;