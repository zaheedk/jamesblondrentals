ALTER POLICY "Staff can view vehicles" ON public.vehicles TO authenticated USING (
  public.has_role((select auth.uid()),'admin') OR public.has_role((select auth.uid()),'moderator') OR (
    EXISTS (SELECT 1 FROM public.booking_staff_access s WHERE s.user_id=(select auth.uid()) AND s.active AND NOT s.deleted)
    AND public.booking_staff_menu((select auth.uid()),'reservations')
    AND (public.booking_staff_permission((select auth.uid()),'new_bookings') OR public.booking_staff_permission((select auth.uid()),'view_bookings'))
  )
);
ALTER POLICY managed_staff_fleet_read ON public.fleet_vehicle_details USING (
  EXISTS (SELECT 1 FROM public.booking_staff_access s WHERE s.user_id=(select auth.uid()) AND s.active AND NOT s.deleted)
  AND public.booking_staff_menu((select auth.uid()),'reservations')
  AND (public.booking_staff_permission((select auth.uid()),'new_bookings') OR public.booking_staff_permission((select auth.uid()),'view_bookings'))
);
SELECT set_config('request.jwt.claims','{"sub":"ac21bb39-6965-4c58-8cc5-48bc72c44e53","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE n integer; BEGIN
 IF NOT public.booking_staff_permission(auth.uid(),'view_bookings') OR NOT public.booking_staff_menu(auth.uid(),'reservations') THEN RAISE EXCEPTION 'Abizer booking access did not resolve'; END IF;
 SELECT count(*) INTO n FROM public.vehicles; IF n<>193 THEN RAISE EXCEPTION 'Abizer must see 193 fleet vehicles, got %',n; END IF;
 SELECT count(*) INTO n FROM public.booking_reservations; IF n<>372 THEN RAISE EXCEPTION 'Abizer head-office access must see 372 bookings, got %',n; END IF;
 SELECT count(*) INTO n FROM public.booking_reservations WHERE (pickup_at AT TIME ZONE 'Pacific/Auckland')::date='2026-12-11'; IF n<>21 THEN RAISE EXCEPTION 'Abizer must see 21 pickups, got %',n; END IF;
 SELECT count(*) INTO n FROM public.booking_reservations WHERE (return_at AT TIME ZONE 'Pacific/Auckland')::date='2026-12-11'; IF n<>13 THEN RAISE EXCEPTION 'Abizer must see 13 returns, got %',n; END IF;
END $$;
RESET ROLE;