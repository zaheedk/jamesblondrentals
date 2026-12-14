CREATE OR REPLACE FUNCTION public.interim_submit(_request_id uuid, _candidates text[], _branch text, _start timestamp with time zone, _end timestamp with time zone, _name text, _email text, _phone text, _age integer, _quote jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE v text; o uuid; dest text; result public.interim_reservations; BEGIN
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
END IF; END LOOP; RAISE EXCEPTION 'Vehicle was just reserved or is unavailable; please search again'; END; $function$;