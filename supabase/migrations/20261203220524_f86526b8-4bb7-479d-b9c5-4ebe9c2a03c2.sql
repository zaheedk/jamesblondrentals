ALTER TABLE public.interim_settings ADD COLUMN rates_include_gst boolean;
ALTER TABLE public.interim_reservations DROP CONSTRAINT interim_reservations_payment_status_check;
ALTER TABLE public.interim_reservations ADD CONSTRAINT interim_reservations_payment_status_check CHECK (payment_status IN ('unpaid','deposit_paid','paid'));
ALTER TABLE public.interim_reservations ADD COLUMN amount_paid numeric(12,2) NOT NULL DEFAULT 0;
CREATE TABLE public.interim_payment_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservation_id uuid NOT NULL REFERENCES public.interim_reservations(id),
 payment_type text NOT NULL CHECK(payment_type IN ('deposit','full')), payment_method text NOT NULL CHECK(payment_method IN ('card','klarna')),
 amount numeric(12,2) NOT NULL CHECK(amount>0), total numeric(12,2) NOT NULL CHECK(total>0), currency text NOT NULL DEFAULT 'NZD' CHECK(currency='NZD'),
 status text NOT NULL DEFAULT 'creating' CHECK(status IN ('creating','ready','pending','succeeded','cancelled','failed','manual_review')),
 intent_id text UNIQUE, client_secret text, merchant_order_id text NOT NULL UNIQUE, provider_status text, error text,
 notification_status text NOT NULL DEFAULT 'pending', notification_id text, notification_first_at timestamptz, notification_attempted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT (id,reservation_id,payment_type,payment_method,amount,total,currency,status,intent_id,merchant_order_id,provider_status,error,notification_status,notification_id,created_at,updated_at) ON public.interim_payment_attempts TO authenticated;
GRANT ALL ON public.interim_payment_attempts TO service_role;
ALTER TABLE public.interim_payment_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY interim_payments_admin ON public.interim_payment_attempts FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE UNIQUE INDEX interim_one_active_payment ON public.interim_payment_attempts(reservation_id) WHERE status IN ('creating','ready','pending','manual_review','succeeded');
CREATE TRIGGER interim_payments_touch BEFORE UPDATE ON public.interim_payment_attempts FOR EACH ROW EXECUTE FUNCTION public.interim_touch_updated();
CREATE TABLE public.interim_payment_events (id text PRIMARY KEY, intent_id text NOT NULL, handled_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.interim_payment_events TO service_role;
ALTER TABLE public.interim_payment_events ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER interim_payment_events_touch BEFORE UPDATE ON public.interim_payment_events FOR EACH ROW EXECUTE FUNCTION public.interim_touch_updated();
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
 total=round(((r.quote->>'rental')::numeric+(r.quote->'selected_insurance'->>'total')::numeric)*(CASE WHEN gst THEN 1 ELSE 1.15 END),2);
 IF total IS NULL OR total<=0 OR total>20000 THEN RAISE EXCEPTION 'Final price needs staff review'; END IF;
 charge=CASE WHEN _type='deposit' THEN least(50,total) ELSE total END;
 new_id=gen_random_uuid();
 INSERT INTO public.interim_payment_attempts(id,reservation_id,payment_type,payment_method,amount,total,merchant_order_id) VALUES(new_id,r.id,_type,_method,charge,total,'jb-'||new_id::text) RETURNING * INTO p;
 RETURN jsonb_build_object('attempt',to_jsonb(p),'created',true);
END; $$;
REVOKE ALL ON FUNCTION public.interim_claim_payment(uuid,text,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.interim_claim_payment(uuid,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.interim_apply_payment(_attempt uuid,_intent text,_order text,_amount numeric,_currency text,_status text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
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
  held=r.status NOT IN ('cancelled','completed') AND r.starts_at>now() AND EXISTS(SELECT 1 FROM public.interim_occupancies WHERE id=r.occupancy_id AND active) AND EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=r.vehicle_id AND status='clear');
  UPDATE public.interim_reservations SET amount_paid=p.amount,payment_status=CASE WHEN p.amount>=p.total THEN 'paid' ELSE 'deposit_paid' END,status=CASE WHEN held THEN 'accepted' ELSE status END WHERE id=r.id RETURNING * INTO r;
  IF NOT held THEN UPDATE public.interim_payment_attempts SET error='Payment received after allocation changed; staff review required' WHERE id=p.id; END IF;
 END IF;
 RETURN jsonb_build_object('confirmed',_status='SUCCEEDED' AND r.status='accepted','payment_status',r.payment_status,'amount_paid',r.amount_paid);
END; $$;
REVOKE ALL ON FUNCTION public.interim_apply_payment(uuid,text,text,numeric,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.interim_apply_payment(uuid,text,text,numeric,text,text) TO service_role;