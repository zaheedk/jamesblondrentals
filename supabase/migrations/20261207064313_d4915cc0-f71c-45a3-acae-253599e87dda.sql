CREATE SEQUENCE public.booking_reservation_seq START 100001;
CREATE TABLE public.booking_reservations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reservation_no text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'reservation',
 pickup_location_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
 return_location_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
 pickup_at timestamptz NOT NULL,
 return_at timestamptz NOT NULL,
 category_id uuid NOT NULL REFERENCES public.vehicle_categories(id) ON DELETE RESTRICT,
 vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE RESTRICT,
 customer_first_name text NOT NULL DEFAULT '',
 customer_last_name text NOT NULL DEFAULT '',
 customer_email text NOT NULL DEFAULT '',
 customer_phone text NOT NULL DEFAULT '',
 driver_age integer,
 agent_name text NOT NULL DEFAULT '',
 agent_reference text NOT NULL DEFAULT '',
 flight_number text NOT NULL DEFAULT '',
 source text NOT NULL DEFAULT 'office',
 notes text NOT NULL DEFAULT '',
 cancel_reason text NOT NULL DEFAULT '',
 created_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.booking_reservation_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reservation_id uuid NOT NULL REFERENCES public.booking_reservations(id) ON DELETE CASCADE,
 changed_by uuid,
 action text NOT NULL,
 detail jsonb NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_reservations, public.booking_reservation_history TO authenticated;
GRANT ALL ON public.booking_reservations, public.booking_reservation_history TO service_role;
REVOKE ALL ON public.booking_reservations, public.booking_reservation_history FROM anon;
ALTER TABLE public.booking_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_reservation_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY reservations_staff_read ON public.booking_reservations FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator')));
CREATE POLICY reservation_history_staff_read ON public.booking_reservation_history FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator')));
CREATE INDEX booking_res_pickup_loc_idx ON public.booking_reservations(pickup_location_id);
CREATE INDEX booking_res_return_loc_idx ON public.booking_reservations(return_location_id);
CREATE INDEX booking_res_category_idx ON public.booking_reservations(category_id);
CREATE INDEX booking_res_vehicle_idx ON public.booking_reservations(vehicle_id, pickup_at, return_at);
CREATE INDEX booking_res_pickup_idx ON public.booking_reservations(pickup_at);
CREATE INDEX booking_res_hist_idx ON public.booking_reservation_history(reservation_id, created_at);
CREATE TRIGGER booking_reservations_updated BEFORE UPDATE ON public.booking_reservations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.booking_reservation_save(_id uuid, _data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.booking_reservations; old public.booking_reservations; saved uuid; prefix text; turn numeric; vcat text;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('booking-reservation-allocation'));
 r=jsonb_populate_record(NULL::public.booking_reservations,_data);
 IF r.status NOT IN ('quotation','reservation','on_hire','returned','cancelled') THEN RAISE EXCEPTION 'Invalid status'; END IF;
 IF r.pickup_at IS NULL OR r.return_at IS NULL OR r.return_at<=r.pickup_at OR r.return_at>r.pickup_at+interval '366 days' THEN RAISE EXCEPTION 'Enter a valid pickup and return time'; END IF;
 IF r.pickup_location_id IS NULL OR r.return_location_id IS NULL OR r.category_id IS NULL THEN RAISE EXCEPTION 'Choose locations and a vehicle category'; END IF;
 IF length(trim(COALESCE(r.customer_last_name,'')))<1 OR length(r.customer_last_name)>80 OR length(COALESCE(r.customer_first_name,''))>80 THEN RAISE EXCEPTION 'Enter the customer surname'; END IF;
 IF COALESCE(r.customer_email,'')<>'' AND (length(r.customer_email)>254 OR r.customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN RAISE EXCEPTION 'Enter a valid customer email'; END IF;
 IF length(COALESCE(r.customer_phone,''))>30 OR length(COALESCE(r.agent_name,''))>120 OR length(COALESCE(r.agent_reference,''))>60 OR length(COALESCE(r.flight_number,''))>20 OR length(COALESCE(r.notes,''))>4000 OR length(COALESCE(r.cancel_reason,''))>500 OR (r.driver_age IS NOT NULL AND (r.driver_age<16 OR r.driver_age>100)) THEN RAISE EXCEPTION 'Check the reservation details'; END IF;
 IF r.status='cancelled' AND length(trim(COALESCE(r.cancel_reason,'')))<1 THEN RAISE EXCEPTION 'Enter a cancellation reason'; END IF;
 IF r.status='on_hire' AND r.vehicle_id IS NULL THEN RAISE EXCEPTION 'Allocate a vehicle before putting it on hire'; END IF;
 IF r.vehicle_id IS NOT NULL THEN
  SELECT category INTO vcat FROM public.vehicles WHERE id=r.vehicle_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Vehicle not found or inactive'; END IF;
  IF r.status IN ('reservation','on_hire') THEN
   SELECT COALESCE(turnaround_hours,0) INTO turn FROM public.booking_location_settings WHERE location_id=r.pickup_location_id; turn=COALESCE(turn,0);
   IF EXISTS(SELECT 1 FROM public.booking_reservations o WHERE o.vehicle_id=r.vehicle_id AND o.id IS DISTINCT FROM _id AND o.status IN ('reservation','on_hire') AND o.pickup_at < r.return_at + make_interval(secs=>turn*3600) AND o.return_at > r.pickup_at - make_interval(secs=>turn*3600)) THEN RAISE EXCEPTION 'This vehicle already has an overlapping reservation'; END IF;
  END IF;
 END IF;
 IF _id IS NULL THEN
  SELECT NULLIF(reservation_prefix,'') INTO prefix FROM public.booking_location_settings WHERE location_id=r.pickup_location_id;
  INSERT INTO public.booking_reservations(reservation_no,status,pickup_location_id,return_location_id,pickup_at,return_at,category_id,vehicle_id,customer_first_name,customer_last_name,customer_email,customer_phone,driver_age,agent_name,agent_reference,flight_number,source,notes,cancel_reason,created_by)
  VALUES(COALESCE(prefix,'')||nextval('public.booking_reservation_seq')::text,r.status,r.pickup_location_id,r.return_location_id,r.pickup_at,r.return_at,r.category_id,r.vehicle_id,trim(COALESCE(r.customer_first_name,'')),trim(r.customer_last_name),lower(trim(COALESCE(r.customer_email,''))),trim(COALESCE(r.customer_phone,'')),r.driver_age,COALESCE(r.agent_name,''),COALESCE(r.agent_reference,''),upper(COALESCE(r.flight_number,'')),'office',COALESCE(r.notes,''),COALESCE(r.cancel_reason,''),auth.uid()) RETURNING id INTO saved;
  INSERT INTO public.booking_reservation_history(reservation_id,changed_by,action,detail) VALUES(saved,auth.uid(),'created',jsonb_build_object('status',r.status));
 ELSE
  SELECT * INTO old FROM public.booking_reservations WHERE id=_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not found'; END IF;
  UPDATE public.booking_reservations SET status=r.status,pickup_location_id=r.pickup_location_id,return_location_id=r.return_location_id,pickup_at=r.pickup_at,return_at=r.return_at,category_id=r.category_id,vehicle_id=r.vehicle_id,customer_first_name=trim(COALESCE(r.customer_first_name,'')),customer_last_name=trim(r.customer_last_name),customer_email=lower(trim(COALESCE(r.customer_email,''))),customer_phone=trim(COALESCE(r.customer_phone,'')),driver_age=r.driver_age,agent_name=COALESCE(r.agent_name,''),agent_reference=COALESCE(r.agent_reference,''),flight_number=upper(COALESCE(r.flight_number,'')),notes=COALESCE(r.notes,''),cancel_reason=COALESCE(r.cancel_reason,'') WHERE id=_id RETURNING id INTO saved;
  INSERT INTO public.booking_reservation_history(reservation_id,changed_by,action,detail) VALUES(saved,auth.uid(),CASE WHEN old.vehicle_id IS DISTINCT FROM r.vehicle_id THEN 'allocation' WHEN old.status IS DISTINCT FROM r.status THEN 'status' ELSE 'updated' END,jsonb_build_object('from_status',old.status,'to_status',r.status,'from_vehicle',old.vehicle_id,'to_vehicle',r.vehicle_id));
 END IF;
 RETURN saved;
END; $$;
REVOKE ALL ON FUNCTION public.booking_reservation_save(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_reservation_save(uuid,jsonb) TO authenticated;