CREATE INDEX booking_staff_access_location_idx ON public.booking_staff_access(location_id);
CREATE OR REPLACE FUNCTION public.booking_staff_write_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE actor uuid;
BEGIN
 IF auth.role()='service_role' THEN RETURN NEW; END IF;
 actor=auth.uid();
 IF TG_OP='INSERT' THEN
  IF NOT (public.booking_staff_permission(actor,'new_bookings') AND public.booking_staff_menu(actor,'reservations')) THEN RAISE EXCEPTION 'New booking access denied' USING ERRCODE='42501'; END IF;
 ELSE
  IF NOT public.booking_staff_booking(actor,OLD.id,'edit_bookings') OR NOT public.booking_staff_location(actor,NEW.pickup_location_id) THEN RAISE EXCEPTION 'Booking is outside your location access' USING ERRCODE='42501'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND OLD.form_data->'pricing_selection' IS DISTINCT FROM NEW.form_data->'pricing_selection' AND NOT public.booking_staff_permission(actor,'change_fees') THEN RAISE EXCEPTION 'Fee changes are not permitted' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND OLD.form_data#>'{pricing_selection,discount_id}' IS DISTINCT FROM NEW.form_data#>'{pricing_selection,discount_id}' AND NOT public.booking_staff_permission(actor,'change_rates') THEN RAISE EXCEPTION 'Rate changes are not permitted' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.booking_staff_write_guard() FROM public,anon,authenticated;
CREATE TRIGGER booking_staff_write_guard BEFORE INSERT OR UPDATE ON public.booking_reservations FOR EACH ROW EXECUTE FUNCTION public.booking_staff_write_guard();
CREATE OR REPLACE FUNCTION public.booking_staff_created_read(_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('id',r.id,'revision',r.revision,'form_data',r.form_data,'additional_drivers',r.additional_drivers) FROM public.booking_reservations r
 WHERE r.id=_id AND r.created_by=auth.uid() AND r.created_at>now()-interval '5 minutes' AND public.booking_staff_permission(auth.uid(),'new_bookings') AND public.booking_staff_menu(auth.uid(),'reservations');
$$;
REVOKE ALL ON FUNCTION public.booking_staff_created_read(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.booking_staff_created_read(uuid) TO authenticated;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.booking_customer_search(text)'::regprocedure) INTO def;
 def=replace(def,'NOT (public.has_role(auth.uid(),''admin'') OR public.has_role(auth.uid(),''moderator''))','NOT (public.booking_staff_permission(auth.uid(),''view_bookings'') AND public.booking_staff_menu(auth.uid(),''reservations''))');
 def=replace(def,'WHERE lower(c.last_name)', 'WHERE (public.has_role(auth.uid(),''admin'') OR public.has_role(auth.uid(),''moderator'') OR EXISTS(SELECT 1 FROM public.booking_reservations r WHERE (r.customer_id=c.id OR lower(r.customer_email)=lower(c.email)) AND public.booking_staff_booking(auth.uid(),r.id,''view_bookings''))) AND (lower(c.last_name)');
 def=replace(def,'ORDER BY c.last_name',') ORDER BY c.last_name');
 EXECUTE def;
END $$;