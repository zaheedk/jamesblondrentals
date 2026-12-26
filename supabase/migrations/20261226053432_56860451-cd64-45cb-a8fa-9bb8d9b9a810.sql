-- DEF-0002: the reservation list was slow because the staff access check ran once per booking row.
-- These helpers answer the location question once per request; the access rules themselves are unchanged.

CREATE OR REPLACE FUNCTION public.booking_staff_all_locations(_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT COALESCE((_user = auth.uid() OR auth.role() = 'service_role') AND CASE
   WHEN EXISTS (SELECT 1 FROM public.booking_staff_access WHERE user_id = _user)
   THEN EXISTS (SELECT 1 FROM public.booking_staff_access s WHERE s.user_id = _user AND s.active AND NOT s.deleted
     AND (s.staff_role = 'company_admin' OR (s.staff_role = 'standard' AND s.access_level IN ('head_office_manager','head_office_operator'))))
   ELSE public.has_role(_user, 'admin') OR public.has_role(_user, 'moderator') END, false);
$function$;

CREATE OR REPLACE FUNCTION public.booking_staff_own_location(_user uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT s.location_id FROM public.booking_staff_access s
 WHERE s.user_id = _user AND (_user = auth.uid() OR auth.role() = 'service_role')
   AND s.active AND NOT s.deleted AND s.staff_role = 'standard';
$function$;

REVOKE ALL ON FUNCTION public.booking_staff_all_locations(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.booking_staff_own_location(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_staff_all_locations(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.booking_staff_own_location(uuid) TO authenticated, service_role;

ALTER POLICY reservations_staff_read ON public.booking_reservations USING (
  (SELECT public.booking_staff_permission((SELECT auth.uid()), 'view_bookings'))
  AND (SELECT public.booking_staff_menu((SELECT auth.uid()), 'reservations'))
  AND ((SELECT public.booking_staff_all_locations((SELECT auth.uid())))
       OR pickup_location_id = (SELECT public.booking_staff_own_location((SELECT auth.uid()))))
);

ALTER POLICY "Office staff read RCM financials" ON public.booking_rcm_financials USING (
  (SELECT public.booking_staff_menu((SELECT auth.uid()), 'reservations'))
  AND (SELECT public.booking_staff_permission((SELECT auth.uid()), 'view_financials'))
  AND EXISTS (
    SELECT 1 FROM public.booking_reservations r
    WHERE r.reservation_no = booking_rcm_financials.reservation_no
      AND ((SELECT public.booking_staff_all_locations((SELECT auth.uid())))
           OR r.pickup_location_id = (SELECT public.booking_staff_own_location((SELECT auth.uid()))))
  )
);