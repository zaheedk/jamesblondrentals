-- Execute via the authorised Supabase data test tool. Rollback preserves real records.
BEGIN;
DO $$ DECLARE staff uuid; old public.booking_reservations; live public.booking_reservations; target uuid; result integer; original_finance jsonb; rejected boolean;
BEGIN
 SELECT user_id INTO staff FROM public.user_roles WHERE role='admin' LIMIT 1;
 IF staff IS NULL THEN RAISE EXCEPTION 'No staff test identity available'; END IF;
 PERFORM set_config('request.jwt.claim.role','service_role',true);
 SELECT * INTO old FROM public.booking_reservations WHERE source LIKE 'rcm-import-%' AND status='returned' AND vehicle_id IS NOT NULL LIMIT 1;
 SELECT id INTO target FROM public.vehicles WHERE id<>old.vehicle_id AND lower(trim(category)) IN (SELECT lower(trim(code)) FROM public.vehicle_categories WHERE id=old.category_id UNION SELECT lower(trim(name)) FROM public.vehicle_categories WHERE id=old.category_id) LIMIT 1;
 IF old.id IS NULL OR target IS NULL THEN RAISE EXCEPTION 'Test booking or vehicle unavailable'; END IF;
 SELECT to_jsonb(f) INTO original_finance FROM public.booking_rcm_financials f WHERE reservation_no=old.reservation_no;
 result=public.booking_maintenance_save(old.id,old.revision,jsonb_build_object('vehicle_id',target,'pickup_at',old.pickup_at+interval '1 hour','return_at',old.return_at+interval '1 hour','pickup_location_id',old.return_location_id,'return_location_id',old.pickup_location_id),staff);
 IF NOT EXISTS(SELECT 1 FROM public.booking_reservations WHERE id=old.id AND vehicle_id=target AND pickup_at=old.pickup_at+interval '1 hour' AND return_at=old.return_at+interval '1 hour' AND pickup_location_id=old.return_location_id AND return_location_id=old.pickup_location_id AND customer_last_name=old.customer_last_name AND form_data=old.form_data AND additional_drivers=old.additional_drivers AND revision=old.revision+1) THEN RAISE EXCEPTION 'Imported booking edit/readback failed'; END IF;
 IF original_finance IS DISTINCT FROM (SELECT to_jsonb(f) FROM public.booking_rcm_financials f WHERE reservation_no=old.reservation_no) THEN RAISE EXCEPTION 'Original finance changed'; END IF;
 rejected=false; BEGIN PERFORM public.booking_maintenance_save(old.id,old.revision,'{}',staff); EXCEPTION WHEN OTHERS THEN rejected=SQLERRM LIKE '%changed%'; END; IF NOT rejected THEN RAISE EXCEPTION 'Stale revision was not rejected'; END IF;
 SELECT * INTO live FROM public.booking_reservations WHERE interim_id IS NOT NULL AND status='reservation' LIMIT 1;
 result=public.booking_maintenance_save(live.id,live.revision,jsonb_build_object('status','returned','pickup_at',live.pickup_at+interval '1 hour','return_at',live.return_at+interval '1 hour'),staff);
 IF NOT EXISTS(SELECT 1 FROM public.interim_reservations r JOIN public.interim_occupancies o ON o.id=r.occupancy_id WHERE r.id=live.interim_id AND r.starts_at=live.pickup_at+interval '1 hour' AND r.ends_at=live.return_at+interval '1 hour' AND NOT o.active AND o.starts_at=r.starts_at AND o.ends_at=r.ends_at) THEN RAISE EXCEPTION 'Live occupancy synchronisation failed'; END IF;
 rejected=false; BEGIN PERFORM public.booking_maintenance_save(live.id,result,jsonb_build_object('amount_paid',999),staff); EXCEPTION WHEN OTHERS THEN rejected=SQLERRM LIKE '%Unsupported%'; END; IF NOT rejected THEN RAISE EXCEPTION 'Payment-state injection not rejected'; END IF;
 PERFORM set_config('request.jwt.claim.role','anon',true);
 rejected=false; BEGIN PERFORM public.booking_maintenance_save(old.id,result,'{}',staff); EXCEPTION WHEN insufficient_privilege THEN rejected=true; END; IF NOT rejected THEN RAISE EXCEPTION 'Anonymous maintenance not rejected'; END IF;
END $$;
ROLLBACK;
