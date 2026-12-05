ALTER FUNCTION public.can_read_booking_file(text) SECURITY INVOKER;
ALTER POLICY "Verified owners and office staff read bookings" ON public.bookings USING((select auth.uid())=user_id OR lower(customer_email)=lower((select public.get_user_email((select auth.uid())))) OR (select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'moderator')));
