CREATE TABLE public.interim_rcm_refunds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reservation_id uuid NOT NULL REFERENCES public.interim_reservations(id), payment_id uuid NOT NULL, provider text NOT NULL CHECK(provider IN ('windcave','airwallex')), amount numeric NOT NULL CHECK(amount>0 AND amount=round(amount,2)), currency text NOT NULL DEFAULT 'NZD', status text NOT NULL DEFAULT 'sending' CHECK(status IN ('sending','pending','succeeded','review','failed')), provider_reference text, error text, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(provider,payment_id)
);
GRANT ALL ON public.interim_rcm_refunds TO service_role;
ALTER TABLE public.interim_rcm_refunds ENABLE ROW LEVEL SECURITY;
CREATE INDEX interim_rcm_refunds_reservation ON public.interim_rcm_refunds(reservation_id);
CREATE TRIGGER interim_rcm_refunds_updated BEFORE UPDATE ON public.interim_rcm_refunds FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE FUNCTION public.interim_claim_rcm_refund(_payment uuid,_provider text,_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rid uuid; paid numeric; ref text; r public.interim_reservations; f public.interim_rcm_refunds;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Payment service required' USING ERRCODE='42501'; END IF;
 IF _provider='windcave' THEN SELECT interim_id,amount,provider_reference INTO rid,paid,ref FROM public.booking_payment_operations WHERE id=_payment AND status='succeeded' AND kind='checkout' AND rcm_payment_status='failed';
 ELSIF _provider='airwallex' THEN SELECT reservation_id,amount,intent_id INTO rid,paid,ref FROM public.interim_payment_attempts WHERE id=_payment AND status='succeeded' AND rcm_payment_status='failed';
 ELSE RAISE EXCEPTION 'Invalid provider'; END IF;
 IF rid IS NULL OR paid IS NULL OR coalesce(ref,'')='' THEN RAISE EXCEPTION 'Verified failed-RCM payment required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 SELECT * INTO r FROM public.interim_reservations WHERE id=rid FOR UPDATE;
 IF r.quote->'rcm_after_payment' IS DISTINCT FROM 'true'::jsonb OR coalesce(r.quote#>>'{rcm_booking,reservationref}','')<>'' OR r.quote->'rcm_booking_failure' IS NULL THEN RAISE EXCEPTION 'Booking is not eligible for RCM failure refund'; END IF;
 SELECT * INTO f FROM public.interim_rcm_refunds WHERE provider=_provider AND payment_id=_payment;
 IF FOUND THEN RETURN jsonb_build_object('created',false,'refund',to_jsonb(f)); END IF;
 INSERT INTO public.interim_rcm_refunds(reservation_id,payment_id,provider,amount,reason) VALUES(rid,_payment,_provider,paid,left(_reason,500)) RETURNING * INTO f;
 PERFORM public.interim_staff_update(rid,'cancelled','RCM booking failed; automatic refund requested. '||left(_reason,300));
 RETURN jsonb_build_object('created',true,'refund',to_jsonb(f));
END $$;
REVOKE ALL ON FUNCTION public.interim_claim_rcm_refund(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.interim_claim_rcm_refund(uuid,text,text) TO service_role;
CREATE FUNCTION public.interim_finish_rcm_refund(_refund uuid,_reference text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.interim_rcm_refunds;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Payment service required' USING ERRCODE='42501'; END IF;
 IF coalesce(trim(_reference),'')='' THEN RAISE EXCEPTION 'Verified refund reference required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 SELECT * INTO f FROM public.interim_rcm_refunds WHERE id=_refund FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Refund not found'; END IF;
 IF f.status='succeeded' THEN RETURN; END IF;
 UPDATE public.interim_rcm_refunds SET status='succeeded',provider_reference=_reference,error=NULL WHERE id=f.id;
 UPDATE public.interim_reservations SET amount_paid=greatest(0,amount_paid-f.amount), payment_status=CASE WHEN amount_paid<=f.amount THEN 'unpaid' ELSE payment_status END WHERE id=f.reservation_id;
END $$;
REVOKE ALL ON FUNCTION public.interim_finish_rcm_refund(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.interim_finish_rcm_refund(uuid,text) TO service_role;