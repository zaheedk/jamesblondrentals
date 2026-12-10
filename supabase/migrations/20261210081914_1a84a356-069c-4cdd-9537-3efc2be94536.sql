CREATE OR REPLACE FUNCTION public.broker_booking_save(_broker uuid,_reference text,_hash text,_payload jsonb,_quote jsonb,_candidates text[],_branch text,_start timestamptz,_end timestamptz,_name text,_email text,_phone text,_age integer,_collected numeric) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE prior public.booking_broker_reservations; live public.interim_reservations; broker public.agent_brokers; desk uuid; location uuid; category uuid; req uuid; total numeric; first_name text; last_name text;
BEGIN
PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
SELECT * INTO broker FROM public.agent_brokers WHERE id=_broker AND active AND api_backend='jb';
IF NOT FOUND THEN RAISE EXCEPTION 'Own-system booking is not enabled'; END IF;
IF length(_reference) NOT BETWEEN 1 AND 100 OR _hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid broker reference'; END IF;
SELECT * INTO prior FROM public.booking_broker_reservations WHERE broker_id=_broker AND agent_reference=_reference;
IF FOUND THEN IF prior.request_hash<>_hash THEN RAISE EXCEPTION 'Broker reference already exists with different booking details'; END IF; SELECT * INTO live FROM public.interim_reservations WHERE id=prior.interim_id; RETURN to_jsonb(prior)||jsonb_build_object('booking_number',live.booking_number,'status',live.status); END IF;
total=(_quote->>'estimated_total')::numeric;
IF total IS NULL OR total<=0 OR _collected IS NULL OR _collected<0 OR _collected>total OR _email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' OR length(_name) NOT BETWEEN 2 AND 120 OR length(_phone) NOT BETWEEN 8 AND 25 THEN RAISE EXCEPTION 'Invalid booking details'; END IF;
SELECT id INTO location FROM public.branches WHERE code=_branch;
SELECT id INTO category FROM public.vehicle_categories WHERE name=_quote->>'category';
IF location IS NULL OR category IS NULL THEN RAISE EXCEPTION 'Location or category is not configured'; END IF;
req=gen_random_uuid();
PERFORM public.interim_submit(req,_candidates,_branch,_start,_end,_name,_email,_phone,_age,_quote);
SELECT * INTO live FROM public.interim_reservations WHERE request_id=req;
UPDATE public.interim_reservations SET status='accepted',amount_paid=_collected,payment_status=CASE WHEN _collected=total THEN 'paid' WHEN _collected>0 THEN 'deposit_paid' ELSE 'unpaid' END,staff_note='Broker booking - '||broker.name||' - order '||_reference WHERE id=live.id;
first_name=coalesce(_payload->'customer'->>'firstname','');last_name=coalesce(_payload->'customer'->>'lastname','');
INSERT INTO public.booking_reservations(reservation_no,status,pickup_location_id,return_location_id,pickup_at,return_at,category_id,customer_first_name,customer_last_name,customer_email,customer_phone,driver_age,agent_name,agent_reference,source,request_id,pricing_status,form_data)
VALUES(_branch||'-'||live.booking_number,'reservation',location,location,_start,_end,category,first_name,last_name,_email,_phone,_age,broker.name,_reference,'agent_api',req,'broker_actual',jsonb_build_object('broker_quote',_quote,'broker_collected_amount',_collected)) RETURNING id INTO desk;
INSERT INTO public.booking_broker_reservations(broker_id,agent_reference,request_hash,interim_id,reservation_id,payload,quote,agent_collected_amount) VALUES(_broker,_reference,_hash,live.id,desk,_payload,_quote,_collected) RETURNING * INTO prior;
RETURN to_jsonb(prior)||jsonb_build_object('booking_number',live.booking_number,'status','accepted');
END $$;
REVOKE ALL ON FUNCTION public.broker_booking_save(uuid,text,text,jsonb,jsonb,text[],text,timestamptz,timestamptz,text,text,text,integer,numeric) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.broker_booking_save(uuid,text,text,jsonb,jsonb,text[],text,timestamptz,timestamptz,text,text,text,integer,numeric) TO service_role;