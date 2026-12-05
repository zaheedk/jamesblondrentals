REVOKE EXECUTE ON FUNCTION public.update_booking_payment_status_by_reference(text[],text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_booking_payment_status_by_reference(text[],text,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_user_email(_user_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT email FROM auth.users WHERE id=_user_id AND id=auth.uid() AND email_confirmed_at IS NOT NULL;
$$;
REVOKE EXECUTE ON FUNCTION public.get_user_email(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_user_email(uuid) TO authenticated,service_role;

DROP POLICY IF EXISTS "Guests or owners can insert bookings" ON public.bookings;
CREATE POLICY "Administrators insert verified bookings" ON public.bookings FOR INSERT TO authenticated WITH CHECK(public.is_admin_user());
DROP POLICY IF EXISTS "Owners or admins can update bookings" ON public.bookings;
CREATE POLICY "Administrators update bookings" ON public.bookings FOR UPDATE TO authenticated USING(public.is_admin_user()) WITH CHECK(public.is_admin_user());
DROP POLICY IF EXISTS "Users can view their own bookings or admins can view all" ON public.bookings;
CREATE POLICY "Verified owners and office staff read bookings" ON public.bookings FOR SELECT TO authenticated USING(auth.uid()=user_id OR lower(customer_email)=lower(public.get_user_email(auth.uid())) OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'));

CREATE OR REPLACE FUNCTION public.can_read_booking_file(_name text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND (
 public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator') OR
 EXISTS(SELECT 1 FROM public.bookings b WHERE split_part(_name,'/',1) IN (b.booking_reference,b.reservation_reference) AND (b.user_id=auth.uid() OR lower(b.customer_email)=lower(public.get_user_email(auth.uid()))))
 );
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_booking_file(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_read_booking_file(text) TO authenticated,service_role;
DROP POLICY IF EXISTS "Anyone can view vehicle photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read signed agreements" ON storage.objects;
CREATE POLICY "Verified booking file readers" ON storage.objects FOR SELECT TO authenticated USING(bucket_id IN ('vehicle-photos','signed-agreements') AND public.can_read_booking_file(name));

DROP POLICY IF EXISTS "Users can update own customer documents" ON storage.objects;
CREATE POLICY "Owners update unapproved document files" ON storage.objects FOR UPDATE TO authenticated USING(bucket_id='customer-documents' AND (storage.foldername(name))[1]=auth.uid()::text AND NOT EXISTS(SELECT 1 FROM public.customer_documents d WHERE d.file_path=name AND d.user_id=auth.uid() AND d.status<>'pending')) WITH CHECK(bucket_id='customer-documents' AND (storage.foldername(name))[1]=auth.uid()::text AND NOT EXISTS(SELECT 1 FROM public.customer_documents d WHERE d.file_path=name AND d.user_id=auth.uid() AND d.status<>'pending'));
DROP POLICY IF EXISTS "Users can delete own customer documents" ON storage.objects;
CREATE POLICY "Owners delete unapproved document files" ON storage.objects FOR DELETE TO authenticated USING(bucket_id='customer-documents' AND (storage.foldername(name))[1]=auth.uid()::text AND NOT EXISTS(SELECT 1 FROM public.customer_documents d WHERE d.file_path=name AND d.user_id=auth.uid() AND d.status<>'pending'));
