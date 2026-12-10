ALTER TABLE public.booking_reservations ADD COLUMN interim_id uuid REFERENCES public.interim_reservations(id);
CREATE UNIQUE INDEX booking_reservations_interim_id_idx ON public.booking_reservations(interim_id) WHERE interim_id IS NOT NULL;
CREATE TABLE public.booking_agreements (reservation_id uuid PRIMARY KEY REFERENCES public.booking_reservations(id), snapshot jsonb NOT NULL, hirer_signature text NOT NULL, additional_driver_signature text, signed_by_name text NOT NULL, signed_by uuid NOT NULL, signed_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.booking_agreements TO authenticated;
GRANT ALL ON public.booking_agreements TO service_role;
ALTER TABLE public.booking_agreements ENABLE ROW LEVEL SECURITY;
CREATE POLICY booking_agreements_staff_read ON public.booking_agreements FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'moderator')));
CREATE OR REPLACE FUNCTION public.booking_sync_live_desk() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p uuid; d uuid; c uuid; v uuid; dest text; n text; days integer; rental numeric; ins numeric; extras numeric; total numeric; paid numeric; fees jsonb; payments jsonb; rid uuid;
BEGIN
 dest=coalesce(nullif(NEW.quote->>'dropoff_branch',''),NEW.branch);
 SELECT id INTO p FROM public.branches WHERE code=NEW.branch;
 SELECT id INTO d FROM public.branches WHERE code=dest;
 SELECT id INTO v FROM public.vehicles WHERE upper(rego)=upper(NEW.vehicle_id) LIMIT 1;
 SELECT id INTO c FROM public.vehicle_categories WHERE regexp_replace(lower(name),'[^a-z0-9]','','g')=regexp_replace(lower(NEW.quote->>'category'),'[^a-z0-9]','','g') ORDER BY id LIMIT 1;
 IF c IS NULL THEN SELECT cat.id INTO c FROM public.vehicle_categories cat JOIN public.vehicles veh ON veh.id=v WHERE cat.code=veh.category OR cat.name=veh.category LIMIT 1; END IF;
 IF p IS NULL OR d IS NULL OR c IS NULL OR NEW.booking_number IS NULL THEN RETURN NEW; END IF;
 UPDATE public.booking_reservations SET interim_id=NEW.id WHERE request_id=NEW.request_id AND interim_id IS NULL AND source='agent_api';
 SELECT reservation_no INTO n FROM public.booking_reservations WHERE interim_id=NEW.id;
 n=coalesce(n,'JB-'||NEW.booking_number);
 INSERT INTO public.booking_reservations(reservation_no,status,pickup_location_id,return_location_id,pickup_at,return_at,category_id,vehicle_id,customer_first_name,customer_last_name,customer_email,customer_phone,driver_age,source,notes,flight_number,interim_id,created_at,request_id)
 VALUES(n,CASE WHEN NEW.status='cancelled' THEN 'cancelled' WHEN NEW.status='completed' THEN 'returned' ELSE 'reservation' END,p,d,NEW.starts_at,NEW.ends_at,c,v,CASE WHEN strpos(trim(NEW.customer_name),' ')>0 THEN split_part(trim(NEW.customer_name),' ',1) ELSE '' END,CASE WHEN strpos(trim(NEW.customer_name),' ')>0 THEN substr(trim(NEW.customer_name),strpos(trim(NEW.customer_name),' ')+1) ELSE trim(NEW.customer_name) END,NEW.customer_email,NEW.customer_phone,NEW.driver_age,'jb-live',NEW.staff_note,coalesce(NEW.quote->>'flight_number',''),NEW.id,NEW.created_at,NULL)
 ON CONFLICT (interim_id) WHERE interim_id IS NOT NULL DO UPDATE SET status=excluded.status,pickup_at=excluded.pickup_at,return_at=excluded.return_at,vehicle_id=excluded.vehicle_id,updated_at=now() RETURNING id INTO rid;
 days=greatest(1,coalesce((NEW.quote->>'days')::integer,1)); rental=coalesce((NEW.quote->>'rental')::numeric,0); ins=coalesce((NEW.quote#>>'{selected_insurance,total}')::numeric,0); extras=coalesce((NEW.quote->>'extras_total')::numeric,0)+coalesce((NEW.quote->>'after_hours_total')::numeric,0); total=rental+ins+extras; paid=coalesce(NEW.amount_paid,0);
 fees='[]'::jsonb;
 IF ins<>0 THEN fees=fees||jsonb_build_array(jsonb_build_object('name',coalesce(NEW.quote#>>'{selected_insurance,name}','Insurance'),'amount',ins)); END IF;
 SELECT fees||coalesce(jsonb_agg(jsonb_build_object('name',e->>'name','amount',coalesce((e->>'total')::numeric,0))),'[]'::jsonb) INTO fees FROM jsonb_array_elements(coalesce(NEW.quote->'selected_extras','[]'::jsonb)) e;
 IF coalesce((NEW.quote->>'after_hours_total')::numeric,0)<>0 THEN fees=fees||jsonb_build_array(jsonb_build_object('name','After hours','amount',(NEW.quote->>'after_hours_total')::numeric)); END IF;
 payments=CASE WHEN paid<>0 THEN jsonb_build_array(jsonb_build_object('date',NEW.updated_at::text,'type',CASE WHEN NEW.quote->>'source'='broker_api' THEN 'Collected by agent' ELSE 'Verified website payment' END,'reference',NEW.booking_number,'amount',paid,'merchant_fee',0)) ELSE '[]'::jsonb END;
 INSERT INTO public.booking_rcm_financials(reservation_no,status,booking_total,total_rates,payments,source_file,days,daily_rates,extra_fees,insurance_total,extras_total,sales_tax)
 VALUES(n,NEW.status,total,rental,payments,'James Blond live booking',days,rental/days,fees,ins,extras,round(total*3/23,2))
 ON CONFLICT (reservation_no) DO UPDATE SET status=excluded.status,booking_total=excluded.booking_total,total_rates=excluded.total_rates,payments=excluded.payments,days=excluded.days,daily_rates=excluded.daily_rates,extra_fees=excluded.extra_fees,insurance_total=excluded.insurance_total,extras_total=excluded.extras_total,sales_tax=excluded.sales_tax,updated_at=now();
 RETURN NEW;
END $$;
CREATE TRIGGER booking_sync_live_desk AFTER INSERT OR UPDATE ON public.interim_reservations FOR EACH ROW EXECUTE FUNCTION public.booking_sync_live_desk();
UPDATE public.interim_reservations SET updated_at=updated_at WHERE booking_number IS NOT NULL;
CREATE OR REPLACE FUNCTION public.booking_maintenance_save(_id uuid,_revision integer,_data jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old public.booking_reservations; r public.booking_reservations; merged jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 SELECT * INTO old FROM public.booking_reservations WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
 IF old.status IN ('cancelled','returned') THEN RAISE EXCEPTION 'Closed bookings cannot be changed'; END IF;
 IF old.source NOT LIKE 'rcm-import-%' AND old.interim_id IS NULL THEN RAISE EXCEPTION 'Use the booking Submit action'; END IF;
 IF old.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'This booking changed; reopen it before saving'; END IF;
 IF jsonb_typeof(_data) IS DISTINCT FROM 'object' OR pg_column_size(_data)>40000 OR EXISTS(SELECT 1 FROM jsonb_object_keys(_data) k WHERE k NOT IN ('customer_first_name','customer_last_name','customer_email','customer_phone','customer_id','customer_mobile','customer_dob','customer_address','customer_city','customer_state','customer_postcode','customer_country','licence_number','licence_issued_in','licence_expiry','driver_age','flight_number','notes','form_data','additional_drivers')) THEN RAISE EXCEPTION 'Unsupported customer details'; END IF;
 r=jsonb_populate_record(old,_data);
 PERFORM public.booking_validate_reservation_json(r.form_data,r.additional_drivers);
 IF length(trim(r.customer_last_name)) NOT BETWEEN 1 AND 80 OR length(r.customer_first_name)>80 OR length(r.customer_email)>254 OR (r.customer_email<>'' AND r.customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') OR length(r.customer_phone)>30 OR length(r.customer_mobile)>30 OR length(r.customer_address)>200 OR length(r.customer_city)>80 OR length(r.customer_state)>80 OR length(r.customer_postcode)>12 OR length(r.customer_country)>60 OR length(r.licence_number)>40 OR length(r.licence_issued_in)>60 OR length(r.flight_number)>20 OR length(r.notes)>4000 OR (r.driver_age IS NOT NULL AND (r.driver_age<16 OR r.driver_age>100)) OR (r.customer_dob IS NOT NULL AND (r.customer_dob>current_date OR r.customer_dob<'1900-01-01')) THEN RAISE EXCEPTION 'Check customer and driver details'; END IF;
 IF r.customer_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.customers WHERE id=r.customer_id) THEN RAISE EXCEPTION 'Customer not found'; END IF;
 UPDATE public.booking_reservations SET customer_first_name=trim(r.customer_first_name),customer_last_name=trim(r.customer_last_name),customer_email=lower(trim(r.customer_email)),customer_phone=r.customer_phone,customer_id=r.customer_id,customer_mobile=r.customer_mobile,customer_dob=r.customer_dob,customer_address=r.customer_address,customer_city=r.customer_city,customer_state=r.customer_state,customer_postcode=r.customer_postcode,customer_country=r.customer_country,licence_number=r.licence_number,licence_issued_in=r.licence_issued_in,licence_expiry=r.licence_expiry,driver_age=r.driver_age,flight_number=r.flight_number,notes=r.notes,form_data=r.form_data,additional_drivers=r.additional_drivers,revision=revision+1,updated_at=now() WHERE id=_id;
 IF old.interim_id IS NOT NULL THEN UPDATE public.interim_reservations SET customer_name=trim(r.customer_first_name||' '||r.customer_last_name),customer_email=lower(trim(r.customer_email)),customer_phone=coalesce(nullif(r.customer_mobile,''),r.customer_phone),driver_age=r.driver_age,staff_note=r.notes WHERE id=old.interim_id; END IF;
 INSERT INTO public.booking_reservation_history(reservation_id,changed_by,action,detail) VALUES(_id,auth.uid(),'customer_details',jsonb_build_object('before',to_jsonb(old),'after',(SELECT to_jsonb(b) FROM public.booking_reservations b WHERE id=_id)));
 RETURN old.revision+1;
END $$;
REVOKE ALL ON FUNCTION public.booking_maintenance_save(uuid,integer,jsonb) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.booking_maintenance_save(uuid,integer,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.booking_agreement_save(_id uuid,_revision integer,_snapshot jsonb,_hirer text,_additional text) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.booking_reservations; stamp timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM public.booking_reservations WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
 SELECT signed_at INTO stamp FROM public.booking_agreements WHERE reservation_id=_id;
 IF stamp IS NOT NULL THEN RETURN stamp; END IF;
 IF r.status IN ('cancelled','returned') OR r.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Booking changed or closed; reopen the agreement'; END IF;
 IF _snapshot#>>'{bookinginfo,0,reservationref}' IS DISTINCT FROM _id::text OR jsonb_typeof(_snapshot) IS DISTINCT FROM 'object' OR pg_column_size(_snapshot)>200000 OR _hirer IS NULL OR _hirer NOT LIKE 'data:image/png;base64,%' OR length(_hirer)>2000000 OR (_additional IS NOT NULL AND (_additional NOT LIKE 'data:image/png;base64,%' OR length(_additional)>2000000)) THEN RAISE EXCEPTION 'Invalid agreement signature or booking identity'; END IF;
 INSERT INTO public.booking_agreements(reservation_id,snapshot,hirer_signature,additional_driver_signature,signed_by_name,signed_by) VALUES(_id,_snapshot,_hirer,_additional,trim(r.customer_first_name||' '||r.customer_last_name),auth.uid()) RETURNING signed_at INTO stamp;
 INSERT INTO public.booking_reservation_history(reservation_id,changed_by,action,detail) VALUES(_id,auth.uid(),'agreement_signed',jsonb_build_object('signed_at',stamp));
 RETURN stamp;
END $$;
REVOKE ALL ON FUNCTION public.booking_agreement_save(uuid,integer,jsonb,text,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.booking_agreement_save(uuid,integer,jsonb,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.booking_sync_live_desk() FROM public,anon,authenticated;