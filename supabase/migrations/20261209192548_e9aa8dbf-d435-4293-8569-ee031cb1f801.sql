CREATE OR REPLACE FUNCTION public.interim_claim_payment(_request_id uuid,_reference text,_type text,_method text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.interim_reservations; p public.interim_payment_attempts; gst boolean; total numeric; charge numeric; new_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 SELECT * INTO r FROM public.interim_reservations WHERE request_id=_request_id AND reference=_reference FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
 IF r.status IN ('cancelled','completed') OR r.starts_at<=now() OR NOT EXISTS(SELECT 1 FROM public.interim_occupancies WHERE id=r.occupancy_id AND active) OR NOT EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=r.vehicle_id AND status='clear') THEN RAISE EXCEPTION 'This booking needs staff review before payment'; END IF;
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
END; $$;