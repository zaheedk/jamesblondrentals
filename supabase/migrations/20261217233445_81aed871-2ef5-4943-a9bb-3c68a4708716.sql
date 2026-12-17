DROP POLICY "Rate staff view their location watches" ON public.competitor_rate_watches;
DROP POLICY "Rate staff adjust their location watches" ON public.competitor_rate_watches;
DROP POLICY "Rate staff view price checks" ON public.competitor_rate_searches;
DROP POLICY "Rate staff view competitor prices" ON public.competitor_rate_quotes;
CREATE POLICY "Rate staff view their location watches" ON public.competitor_rate_watches FOR SELECT TO authenticated
  USING ((SELECT public.booking_staff_menu((SELECT auth.uid()), 'setup:rate')) AND public.booking_staff_location((SELECT auth.uid()), location_id));
CREATE POLICY "Rate staff adjust their location watches" ON public.competitor_rate_watches FOR UPDATE TO authenticated
  USING ((SELECT public.booking_staff_menu((SELECT auth.uid()), 'setup:rate')) AND public.booking_staff_location((SELECT auth.uid()), location_id))
  WITH CHECK ((SELECT public.booking_staff_menu((SELECT auth.uid()), 'setup:rate')) AND public.booking_staff_location((SELECT auth.uid()), location_id));
CREATE POLICY "Rate staff view price checks" ON public.competitor_rate_searches FOR SELECT TO authenticated
  USING ((SELECT public.booking_staff_menu((SELECT auth.uid()), 'setup:rate')));
CREATE POLICY "Rate staff view competitor prices" ON public.competitor_rate_quotes FOR SELECT TO authenticated
  USING ((SELECT public.booking_staff_menu((SELECT auth.uid()), 'setup:rate')));