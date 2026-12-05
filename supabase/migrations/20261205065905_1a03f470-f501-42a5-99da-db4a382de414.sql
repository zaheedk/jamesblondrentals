CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (_user_id=auth.uid() OR auth.role()='service_role') AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role);
$$;
CREATE OR REPLACE FUNCTION public.customer_has_booking(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (auth.uid()=_user_id OR public.has_role(auth.uid(),'admin') OR auth.role()='service_role') AND EXISTS(SELECT 1 FROM public.bookings WHERE user_id=_user_id);
$$;
REVOKE EXECUTE ON FUNCTION public.customer_has_booking(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.customer_has_booking(uuid) TO authenticated,service_role;

ALTER POLICY "Users can update their own pending documents" ON public.customer_documents USING((select auth.uid())=user_id AND status IN ('pending','rejected')) WITH CHECK((select auth.uid())=user_id AND status='pending');
ALTER POLICY "Users can delete their own pending documents" ON public.customer_documents USING((select auth.uid())=user_id AND status IN ('pending','rejected'));
ALTER POLICY "Owners update unapproved document files" ON storage.objects USING(bucket_id='customer-documents' AND (storage.foldername(name))[1]=(select auth.uid())::text AND NOT EXISTS(SELECT 1 FROM public.customer_documents d WHERE d.file_path=name AND d.user_id=(select auth.uid()) AND d.status='approved')) WITH CHECK(bucket_id='customer-documents' AND (storage.foldername(name))[1]=(select auth.uid())::text AND NOT EXISTS(SELECT 1 FROM public.customer_documents d WHERE d.file_path=name AND d.user_id=(select auth.uid()) AND d.status='approved'));
ALTER POLICY "Owners delete unapproved document files" ON storage.objects USING(bucket_id='customer-documents' AND (storage.foldername(name))[1]=(select auth.uid())::text AND NOT EXISTS(SELECT 1 FROM public.customer_documents d WHERE d.file_path=name AND d.user_id=(select auth.uid()) AND d.status='approved'));
CREATE OR REPLACE FUNCTION public.validate_customer_document_access() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF auth.role()='authenticated' AND NOT public.has_role(auth.uid(),'admin') THEN
  IF NEW.user_id IS DISTINCT FROM auth.uid() OR split_part(NEW.file_path,'/',1) IS DISTINCT FROM auth.uid()::text OR NEW.status<>'pending' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.review_notes IS NOT NULL THEN
   RAISE EXCEPTION 'Document requires authorised review';
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.validate_customer_document_access() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_customer_document_access BEFORE INSERT OR UPDATE ON public.customer_documents FOR EACH ROW EXECUTE FUNCTION public.validate_customer_document_access();
