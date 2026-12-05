DROP POLICY "Admins can review documents of booked customers" ON public.customer_documents;
CREATE POLICY "Admins can review documents of booked customers" ON public.customer_documents FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(),'admin') AND user_id <> auth.uid() AND public.customer_has_booking(user_id))
WITH CHECK (public.has_role(auth.uid(),'admin') AND user_id <> auth.uid());