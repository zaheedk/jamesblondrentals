-- Administrator check also respects staff deactivation (never wider than before).
CREATE OR REPLACE FUNCTION public.is_admin_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles r
    WHERE r.user_id = auth.uid()
      AND r.role = 'admin'
  ) AND coalesce(public.has_role(auth.uid(), 'admin'), false);
$function$;

-- Broker booking links hold customer details and are used by the server only.
REVOKE ALL ON public.broker_rcm_bookings FROM anon, authenticated;
GRANT ALL ON public.broker_rcm_bookings TO service_role;
CREATE POLICY "Server manages broker booking links" ON public.broker_rcm_bookings
  FOR ALL TO service_role USING (true) WITH CHECK (true);