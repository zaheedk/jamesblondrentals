REVOKE ALL ON TABLE public.booking_system_setup,public.booking_system_setup_history FROM anon,authenticated;
GRANT SELECT ON TABLE public.booking_system_setup,public.booking_system_setup_history TO authenticated;
GRANT ALL ON TABLE public.booking_system_setup,public.booking_system_setup_history TO service_role;