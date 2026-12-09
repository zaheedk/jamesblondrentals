ALTER TABLE public.booking_payment_methods ADD COLUMN customer_id uuid REFERENCES public.customers(id);
UPDATE public.booking_payment_methods m SET customer_id=r.customer_id FROM public.booking_reservations r WHERE r.id=m.reservation_id AND r.customer_id IS NOT NULL;
CREATE INDEX booking_payment_methods_customer_idx ON public.booking_payment_methods(customer_id, created_at DESC);
DROP INDEX public.booking_payment_methods_one_active;
CREATE UNIQUE INDEX booking_payment_methods_one_active ON public.booking_payment_methods(reservation_id, provider) WHERE status='active' AND customer_id IS NULL;
CREATE OR REPLACE FUNCTION public.booking_claim_payment_operation(_request uuid,_reservation uuid,_booking uuid,_interim uuid,_kind text,_parent uuid,_card uuid,_amount numeric,_reference text,_reason text,_staff uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old public.booking_payment_operations; original public.booking_payment_operations; saved public.booking_payment_operations; refunded numeric; scope text; res public.booking_reservations;
BEGIN
 IF num_nonnulls(_reservation,_booking,_interim)<>1 OR _kind NOT IN ('charge','refund','checkout') OR _amount IS NULL OR _amount<=0 OR _amount>20000 OR _amount<>round(_amount,2) OR length(_reason)>500 THEN RAISE EXCEPTION 'Invalid payment request'; END IF;
 scope=COALESCE(_reservation,_booking,_interim)::text;
 PERFORM pg_advisory_xact_lock(hashtextextended('windcave-payment-'||scope,0));
 SELECT * INTO old FROM public.booking_payment_operations WHERE request_id=_request;
 IF FOUND THEN
  IF old.reservation_id IS DISTINCT FROM _reservation OR old.booking_id IS DISTINCT FROM _booking OR old.interim_id IS DISTINCT FROM _interim OR old.kind<>_kind OR old.amount<>_amount OR old.parent_id IS DISTINCT FROM _parent OR old.card_id IS DISTINCT FROM _card OR old.created_by IS DISTINCT FROM _staff OR old.reason IS DISTINCT FROM _reason THEN RAISE EXCEPTION 'Payment request does not match the original'; END IF;
  RETURN jsonb_build_object('created',false,'operation',to_jsonb(old));
 END IF;
 IF EXISTS(SELECT 1 FROM public.booking_payment_operations WHERE COALESCE(reservation_id,booking_id,interim_id)::text=scope AND status IN ('creating','ready','processing','review')) THEN RAISE EXCEPTION 'An existing payment needs checking before another can start'; END IF;
 IF _kind='charge' THEN
  SELECT * INTO res FROM public.booking_reservations WHERE id=_reservation;
  IF res.id IS NULL OR _staff IS NULL OR NOT EXISTS(SELECT 1 FROM public.booking_payment_methods m WHERE m.id=_card AND m.provider='windcave' AND m.status='active' AND m.verified_at IS NOT NULL AND m.consent_confirmed_at IS NOT NULL AND (m.reservation_id=_reservation OR (m.customer_id IS NOT NULL AND m.customer_id=res.customer_id))) THEN RAISE EXCEPTION 'Choose a verified Windcave card saved for this customer'; END IF;
  IF res.status='cancelled' THEN RAISE EXCEPTION 'Cancelled bookings cannot be charged'; END IF;
 ELSIF _kind='refund' THEN
  SELECT * INTO original FROM public.booking_payment_operations WHERE id=_parent AND status='succeeded' AND kind IN ('charge','checkout') FOR UPDATE;
  IF NOT FOUND OR original.reservation_id IS DISTINCT FROM _reservation OR original.booking_id IS DISTINCT FROM _booking OR original.interim_id IS DISTINCT FROM _interim OR original.provider_reference IS NULL OR _staff IS NULL OR trim(_reason)='' THEN RAISE EXCEPTION 'Choose the original verified payment and enter a refund reason'; END IF;
  SELECT COALESCE(sum(amount),0) INTO refunded FROM public.booking_payment_operations WHERE parent_id=_parent AND kind='refund' AND status<>'failed';
  IF _amount>original.amount-refunded THEN RAISE EXCEPTION 'Refund exceeds the remaining original payment'; END IF;
 ELSE
  IF _card IS NOT NULL OR _parent IS NOT NULL OR _reservation IS NOT NULL THEN RAISE EXCEPTION 'Invalid checkout scope'; END IF;
 END IF;
 INSERT INTO public.booking_payment_operations(request_id,reservation_id,booking_id,interim_id,kind,parent_id,card_id,amount,merchant_reference,txn_id,reason,created_by)
 VALUES(_request,_reservation,_booking,_interim,_kind,_parent,_card,_amount,left(_reference,64),upper(left(replace(_request::text,'-',''),16)),COALESCE(_reason,''),_staff) RETURNING * INTO saved;
 RETURN jsonb_build_object('created',true,'operation',to_jsonb(saved));
END $$;
REVOKE ALL ON FUNCTION public.booking_claim_payment_operation(uuid,uuid,uuid,uuid,text,uuid,uuid,numeric,text,text,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_claim_payment_operation(uuid,uuid,uuid,uuid,text,uuid,uuid,numeric,text,text,uuid) TO service_role;