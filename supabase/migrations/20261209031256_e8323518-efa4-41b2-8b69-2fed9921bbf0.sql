CREATE OR REPLACE FUNCTION public.booking_apply_windcave_operation(_operation uuid,_reference text,_amount numeric,_success boolean,_failure text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.booking_payment_operations; r public.interim_reservations; total numeric; held boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
 SELECT * INTO o FROM public.booking_payment_operations WHERE id=_operation FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
 IF o.status='succeeded' OR (o.status='failed' AND NOT _success) THEN RETURN to_jsonb(o); END IF;
 IF NOT _success THEN UPDATE public.booking_payment_operations SET status='failed',failure_reason=left(COALESCE(_failure,'Payment was not approved'),300) WHERE id=o.id RETURNING * INTO o; RETURN to_jsonb(o); END IF;
 IF _amount IS DISTINCT FROM o.amount OR COALESCE(_reference,'')='' THEN UPDATE public.booking_payment_operations SET status='review',failure_reason='Provider result did not match the saved payment' WHERE id=o.id RETURNING * INTO o; RETURN to_jsonb(o); END IF;
 UPDATE public.booking_payment_operations SET status='succeeded',provider_reference=_reference,failure_reason=NULL WHERE id=o.id RETURNING * INTO o;
 IF o.interim_id IS NOT NULL AND o.kind='checkout' THEN
  SELECT * INTO r FROM public.interim_reservations WHERE id=o.interim_id FOR UPDATE;
  total=round((COALESCE((r.quote->>'rental')::numeric,0)+COALESCE((r.quote#>>'{selected_insurance,total}')::numeric,0))*(CASE WHEN (SELECT rates_include_gst FROM public.interim_settings WHERE id='main') IS FALSE THEN 1.15 ELSE 1 END),2);
  held=r.status NOT IN ('cancelled','completed') AND r.starts_at>now() AND EXISTS(SELECT 1 FROM public.interim_occupancies WHERE id=r.occupancy_id AND active) AND EXISTS(SELECT 1 FROM public.interim_vehicles WHERE id=r.vehicle_id AND status='clear');
  UPDATE public.interim_reservations SET amount_paid=amount_paid+o.amount,payment_status=CASE WHEN amount_paid+o.amount>=total THEN 'paid' ELSE 'deposit_paid' END,status=CASE WHEN held THEN 'accepted' ELSE status END WHERE id=r.id;
  IF NOT held THEN UPDATE public.booking_payment_operations SET failure_reason='Payment received after allocation changed; staff review required' WHERE id=o.id RETURNING * INTO o; END IF;
 END IF;
 RETURN to_jsonb(o);
END $$;
REVOKE ALL ON FUNCTION public.booking_apply_windcave_operation(uuid,text,numeric,boolean,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_apply_windcave_operation(uuid,text,numeric,boolean,text) TO service_role;