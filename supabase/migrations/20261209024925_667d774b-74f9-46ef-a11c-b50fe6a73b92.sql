CREATE TABLE public.booking_payment_operations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_id uuid NOT NULL UNIQUE,
 reservation_id uuid REFERENCES public.booking_reservations(id), booking_id uuid REFERENCES public.bookings(id), interim_id uuid REFERENCES public.interim_reservations(id),
 kind text NOT NULL CHECK(kind IN ('charge','refund','checkout')), parent_id uuid REFERENCES public.booking_payment_operations(id), card_id uuid REFERENCES public.booking_payment_methods(id),
 amount numeric(12,2) NOT NULL CHECK(amount>0 AND amount<=20000), currency text NOT NULL DEFAULT 'NZD' CHECK(currency='NZD'),
 status text NOT NULL DEFAULT 'creating' CHECK(status IN ('creating','ready','processing','succeeded','failed','review')),
 merchant_reference text NOT NULL, txn_id text NOT NULL UNIQUE, provider_reference text, reason text NOT NULL DEFAULT '', failure_reason text,
 created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(reservation_id,booking_id,interim_id)=1)
);
GRANT SELECT ON public.booking_payment_operations TO authenticated;
GRANT ALL ON public.booking_payment_operations TO service_role;
ALTER TABLE public.booking_payment_operations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Office staff view desk payment history" ON public.booking_payment_operations FOR SELECT TO authenticated USING (reservation_id IS NOT NULL AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')));
CREATE INDEX booking_payment_operations_reservation ON public.booking_payment_operations(reservation_id);
CREATE INDEX booking_payment_operations_booking ON public.booking_payment_operations(booking_id);
CREATE INDEX booking_payment_operations_interim ON public.booking_payment_operations(interim_id);
CREATE INDEX booking_payment_operations_parent ON public.booking_payment_operations(parent_id);
CREATE INDEX booking_payment_operations_card ON public.booking_payment_operations(card_id);
CREATE TRIGGER booking_payment_operations_updated BEFORE UPDATE ON public.booking_payment_operations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.booking_payment_operation_secrets (
 operation_id uuid PRIMARY KEY REFERENCES public.booking_payment_operations(id), hosted_url text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.booking_payment_operation_secrets TO service_role;
ALTER TABLE public.booking_payment_operation_secrets ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER booking_payment_operation_secrets_updated BEFORE UPDATE ON public.booking_payment_operation_secrets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.booking_claim_payment_operation(_request uuid,_reservation uuid,_booking uuid,_interim uuid,_kind text,_parent uuid,_card uuid,_amount numeric,_reference text,_reason text,_staff uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old public.booking_payment_operations; original public.booking_payment_operations; saved public.booking_payment_operations; refunded numeric; scope text;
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
  IF _reservation IS NULL OR _staff IS NULL OR NOT EXISTS(SELECT 1 FROM public.booking_payment_methods WHERE id=_card AND reservation_id=_reservation AND provider='windcave' AND status='active' AND verified_at IS NOT NULL AND consent_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Choose a verified Windcave card on this booking'; END IF;
  IF EXISTS(SELECT 1 FROM public.booking_reservations WHERE id=_reservation AND status='cancelled') THEN RAISE EXCEPTION 'Cancelled bookings cannot be charged'; END IF;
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