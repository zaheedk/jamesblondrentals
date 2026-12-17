CREATE OR REPLACE FUNCTION public.booking_sync_live_desk() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p uuid; d uuid; c uuid; v uuid; dest text; n text; days integer; rental numeric; ins numeric; extras numeric; one_way numeric; bond numeric; total numeric; paid numeric; fees jsonb; payments jsonb; rid uuid;
BEGIN
 dest=coalesce(nullif(NEW.quote->>'dropoff_branch',''),NEW.branch);
 SELECT id INTO p FROM public.branches WHERE code=NEW.branch;
 SELECT id INTO d FROM public.branches WHERE code=dest;
 SELECT id INTO v FROM public.vehicles WHERE upper(rego)=upper(NEW.vehicle_id) LIMIT 1;
 SELECT id INTO c FROM public.vehicle_categories WHERE regexp_replace(lower(NEW.quote->>'category'),'[^a-z0-9]','','g')=regexp_replace(lower(NEW.quote->>'category'),'[^a-z0-9]','','g') ORDER BY id LIMIT 1;
 IF c IS NULL THEN SELECT cat.id INTO c FROM public.vehicle_categories cat JOIN public.vehicles veh ON veh.id=v WHERE cat.code=veh.category OR cat.name=veh.category LIMIT 1; END IF;
 IF p IS NULL OR d IS NULL OR c IS NULL OR NEW.booking_number IS NULL THEN RETURN NEW; END IF;
 UPDATE public.booking_reservations SET interim_id=NEW.id WHERE request_id=NEW.request_id AND interim_id IS NULL AND source='agent_api';
 SELECT reservation_no INTO n FROM public.booking_reservations WHERE interim_id=NEW.id;
 n=coalesce(n,'JB-'||NEW.booking_number);
 INSERT INTO public.booking_reservations(reservation_no,status,pickup_location_id,return_location_id,pickup_at,return_at,category_id,vehicle_id,customer_first_name,customer_last_name,customer_email,customer_phone,driver_age,source,notes,flight_number,interim_id,created_at,request_id)
 VALUES(n,CASE WHEN NEW.status='cancelled' THEN 'cancelled' WHEN NEW.status='completed' THEN 'returned' ELSE 'reservation' END,p,d,NEW.starts_at,NEW.ends_at,c,v,CASE WHEN strpos(trim(NEW.customer_name),' ')>0 THEN split_part(trim(NEW.customer_name),' ',1) ELSE '' END,CASE WHEN strpos(trim(NEW.customer_name),' ')>0 THEN substr(trim(NEW.customer_name),strpos(trim(NEW.customer_name),' ')+1) ELSE trim(NEW.customer_name) END,NEW.customer_email,NEW.customer_phone,NEW.driver_age,'jb-live',NEW.staff_note,coalesce(NEW.quote->>'flight_number',''),NEW.id,NEW.created_at,NULL)
 ON CONFLICT (interim_id) WHERE interim_id IS NOT NULL DO UPDATE SET status=excluded.status,pickup_at=excluded.pickup_at,return_at=excluded.return_at,vehicle_id=CASE WHEN upper(coalesce(booking_reservations.form_data->>'rcm_unallocated',''))=upper(NEW.vehicle_id) THEN NULL ELSE excluded.vehicle_id END,updated_at=now() RETURNING id INTO rid;
 days=greatest(1,coalesce((NEW.quote->>'days')::integer,1));
 rental=coalesce((NEW.quote->>'rental')::numeric,0);
 ins=coalesce((NEW.quote#>>'{selected_insurance,total}')::numeric,0);
 extras=coalesce((NEW.quote->>'extras_total')::numeric,0)+coalesce((NEW.quote->>'after_hours_total')::numeric,0);
 one_way=coalesce((NEW.quote->>'one_way_fee')::numeric,0);
 bond=coalesce((NEW.quote->>'bond')::numeric,0);
 total=rental+ins+extras+one_way+bond;
 paid=coalesce(NEW.amount_paid,0);
 fees='[]'::jsonb;
 IF ins<>0 THEN fees=fees||jsonb_build_array(jsonb_build_object('name',coalesce(NEW.quote#>>'{selected_insurance,name}','Insurance'),'amount',ins)); END IF;
 SELECT fees||coalesce(jsonb_agg(jsonb_build_object('name',e->>'name','amount',coalesce((e->>'total')::numeric,0))),'[]'::jsonb) INTO fees FROM jsonb_array_elements(coalesce(NEW.quote->'selected_extras','[]'::jsonb)) e;
 IF coalesce((NEW.quote->>'after_hours_total')::numeric,0)<>0 THEN fees=fees||jsonb_build_array(jsonb_build_object('name','After hours','amount',(NEW.quote->>'after_hours_total')::numeric)); END IF;
 IF one_way<>0 THEN fees=fees||jsonb_build_array(jsonb_build_object('name','One Way Fee','amount',one_way)); END IF;
 IF bond<>0 THEN fees=fees||jsonb_build_array(jsonb_build_object('name','Security Bond','amount',bond)); END IF;
 payments=CASE WHEN paid<>0 THEN jsonb_build_array(jsonb_build_object('date',NEW.updated_at::text,'type',CASE WHEN NEW.quote->>'source'='broker_api' THEN 'Collected by agent' ELSE 'Verified website payment' END,'reference',NEW.booking_number,'amount',paid,'merchant_fee',0)) ELSE '[]'::jsonb END;
 UPDATE public.booking_rcm_financials SET status=NEW.status,updated_at=now() WHERE reservation_no=n AND source_file LIKE 'RCM live bookinginfo%';
 IF FOUND THEN RETURN NEW; END IF;
 INSERT INTO public.booking_rcm_financials(reservation_no,status,booking_total,total_rates,payments,source_file,days,daily_rates,extra_fees,insurance_total,extras_total,sales_tax)
 VALUES(n,NEW.status,total,rental,payments,'James Blond live booking',days,rental/days,fees,ins,extras+one_way,round((total-bond)*3/23,2))
 ON CONFLICT (reservation_no) DO UPDATE SET status=excluded.status,booking_total=excluded.booking_total,total_rates=excluded.total_rates,payments=excluded.payments,days=excluded.days,daily_rates=excluded.daily_rates,extra_fees=excluded.extra_fees,insurance_total=excluded.insurance_total,extras_total=excluded.extras_total,sales_tax=excluded.sales_tax,updated_at=now();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.booking_sync_live_desk() FROM public,anon,authenticated;