ALTER TABLE public.agent_brokers ADD COLUMN jb_test_enabled boolean NOT NULL DEFAULT false;
UPDATE public.agent_brokers SET jb_test_enabled=true WHERE upper(rcm_credential_ref)='ZUZUCHE' AND active;
CREATE TABLE public.booking_broker_contracts(method text PRIMARY KEY,response jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.booking_broker_contracts TO service_role;
ALTER TABLE public.booking_broker_contracts ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER booking_broker_contracts_touch BEFORE UPDATE ON public.booking_broker_contracts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
INSERT INTO public.booking_broker_contracts(method,response) SELECT method,response FROM public.agent_api_samples WHERE method IN ('step1','step2','step3');
CREATE TABLE public.booking_broker_reservations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),broker_id uuid NOT NULL REFERENCES public.agent_brokers(id),agent_reference text NOT NULL,request_hash text NOT NULL,interim_id uuid NOT NULL UNIQUE REFERENCES public.interim_reservations(id),reservation_id uuid NOT NULL UNIQUE REFERENCES public.booking_reservations(id),payload jsonb NOT NULL,quote jsonb NOT NULL,agent_collected_amount numeric(12,2) NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(broker_id,agent_reference));
GRANT SELECT ON public.booking_broker_reservations TO authenticated;
GRANT ALL ON public.booking_broker_reservations TO service_role;
ALTER TABLE public.booking_broker_reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_broker_reservations_staff_read ON public.booking_broker_reservations FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'moderator')));
CREATE TRIGGER booking_broker_reservations_touch BEFORE UPDATE ON public.booking_broker_reservations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.broker_booking_save(_broker uuid,_reference text,_hash text,_payload jsonb,_quote jsonb,_candidates text[],_branch text,_start timestamptz,_end timestamptz,_name text,_email text,_phone text,_age integer,_collected numeric) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE prior public.booking_broker_reservations; live public.interim_reservations; broker public.agent_brokers; desk uuid; location uuid; category uuid; req uuid; total numeric; first_name text; last_name text;
BEGIN
PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
SELECT * INTO broker FROM public.agent_brokers WHERE id=_broker AND active AND jb_test_enabled;
IF NOT FOUND OR upper(broker.rcm_credential_ref)<>'ZUZUCHE' THEN RAISE EXCEPTION 'Broker test is not enabled'; END IF;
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
UPDATE public.interim_reservations SET status='accepted',amount_paid=_collected,payment_status=CASE WHEN _collected=total THEN 'paid' WHEN _collected>0 THEN 'deposit_paid' ELSE 'unpaid' END,staff_note='Broker test - '||broker.name||' - order '||_reference WHERE id=live.id;
first_name=coalesce(_payload->'customer'->>'firstname','');last_name=coalesce(_payload->'customer'->>'lastname','');
INSERT INTO public.booking_reservations(reservation_no,status,pickup_location_id,return_location_id,pickup_at,return_at,category_id,customer_first_name,customer_last_name,customer_email,customer_phone,driver_age,agent_name,agent_reference,source,request_id,pricing_status,form_data)
VALUES(_branch||'-'||live.booking_number,'reservation',location,location,_start,_end,category,first_name,last_name,_email,_phone,_age,broker.name,_reference,'agent_api',req,'broker_actual',jsonb_build_object('broker_quote',_quote,'broker_collected_amount',_collected,'broker_test',true)) RETURNING id INTO desk;
INSERT INTO public.booking_broker_reservations(broker_id,agent_reference,request_hash,interim_id,reservation_id,payload,quote,agent_collected_amount) VALUES(_broker,_reference,_hash,live.id,desk,_payload,_quote,_collected) RETURNING * INTO prior;
RETURN to_jsonb(prior)||jsonb_build_object('booking_number',live.booking_number,'status','accepted');
END $$;
REVOKE ALL ON FUNCTION public.broker_booking_save(uuid,text,text,jsonb,jsonb,text[],text,timestamptz,timestamptz,text,text,text,integer,numeric) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.broker_booking_save(uuid,text,text,jsonb,jsonb,text[],text,timestamptz,timestamptz,text,text,text,integer,numeric) TO service_role;
CREATE OR REPLACE FUNCTION public.broker_booking_cancel(_broker uuid,_booking uuid,_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b public.booking_broker_reservations; r public.interim_reservations; BEGIN
PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
SELECT * INTO b FROM public.booking_broker_reservations WHERE id=_booking AND broker_id=_broker;
IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
SELECT * INTO r FROM public.interim_reservations WHERE id=b.interim_id;
IF r.status='completed' THEN RAISE EXCEPTION 'Completed booking cannot be cancelled'; END IF;
IF r.status<>'cancelled' THEN PERFORM public.interim_staff_update(r.id,'cancelled',left(_reason,500)); UPDATE public.booking_reservations SET status='cancelled',cancel_reason=left(_reason,500),revision=revision+1 WHERE id=b.reservation_id; END IF;
RETURN to_jsonb(b)||jsonb_build_object('booking_number',r.booking_number,'status','cancelled'); END $$;
REVOKE ALL ON FUNCTION public.broker_booking_cancel(uuid,uuid,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.broker_booking_cancel(uuid,uuid,text) TO service_role;