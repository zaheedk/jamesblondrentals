REVOKE ALL ON FUNCTION public.booking_defect_guard() FROM PUBLIC, anon, authenticated;

DROP POLICY "Staff read the defect log" ON public.booking_defects;
DROP POLICY "Staff log defects" ON public.booking_defects;
DROP POLICY "Administrators manage defects" ON public.booking_defects;
DROP POLICY "Reporters amend their open defects" ON public.booking_defects;

CREATE POLICY "Staff read the defect log" ON public.booking_defects
  FOR SELECT TO authenticated USING ((SELECT public.booking_staff_active((SELECT auth.uid()))));
CREATE POLICY "Staff log defects" ON public.booking_defects
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND reported_by = (SELECT auth.uid()));
CREATE POLICY "Administrators manage and reporters amend open defects" ON public.booking_defects
  FOR UPDATE TO authenticated
  USING ((SELECT public.booking_staff_company_admin((SELECT auth.uid()))) OR ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND reported_by = (SELECT auth.uid()) AND status = 'open'))
  WITH CHECK ((SELECT public.booking_staff_company_admin((SELECT auth.uid()))) OR ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND reported_by = (SELECT auth.uid())));