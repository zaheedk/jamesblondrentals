CREATE OR REPLACE FUNCTION public.booking_staff_write_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor uuid; initial_save boolean:=false;
BEGIN
 IF auth.role()='service_role' THEN RETURN NEW; END IF;
 actor=auth.uid();
 IF TG_OP='UPDATE' THEN initial_save=OLD.created_by=actor AND OLD.created_at=transaction_timestamp() AND OLD.revision=1; END IF;
 IF TG_OP='INSERT' OR initial_save THEN
  IF NOT (public.booking_staff_permission(actor,'new_bookings') AND public.booking_staff_menu(actor,'reservations')) THEN RAISE EXCEPTION 'New booking access denied' USING ERRCODE='42501'; END IF;
 ELSE
  IF NOT public.booking_staff_booking(actor,OLD.id,'edit_bookings') OR NOT public.booking_staff_location(actor,NEW.pickup_location_id) THEN RAISE EXCEPTION 'Booking is outside your location access' USING ERRCODE='42501'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND NOT initial_save AND OLD.form_data->'pricing_selection' IS DISTINCT FROM NEW.form_data->'pricing_selection' AND NOT public.booking_staff_permission(actor,'change_fees') THEN RAISE EXCEPTION 'Fee changes are not permitted' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND NOT initial_save AND OLD.form_data#>'{pricing_selection,discount_id}' IS DISTINCT FROM NEW.form_data#>'{pricing_selection,discount_id}' AND NOT public.booking_staff_permission(actor,'change_rates') THEN RAISE EXCEPTION 'Rate changes are not permitted' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.booking_staff_write_guard() FROM public,anon,authenticated;