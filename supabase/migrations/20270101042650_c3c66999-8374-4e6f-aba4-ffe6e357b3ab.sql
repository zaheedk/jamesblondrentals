DROP POLICY "Administrators read all costs and staff their own" ON public.booking_vehicle_costs;
CREATE POLICY "Staff read vehicle costs" ON public.booking_vehicle_costs FOR SELECT TO authenticated
  USING ((SELECT public.booking_staff_active((SELECT auth.uid()))));
DROP POLICY "Staff read vehicle invoices" ON storage.objects;
CREATE POLICY "Staff read vehicle invoices" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'vehicle-invoices' AND (SELECT public.booking_staff_active((SELECT auth.uid()))));