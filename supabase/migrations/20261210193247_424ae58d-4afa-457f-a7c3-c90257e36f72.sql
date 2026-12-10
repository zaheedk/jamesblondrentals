ALTER FUNCTION public.booking_staff_permission(uuid,text) SECURITY INVOKER;
ALTER FUNCTION public.booking_staff_menu(uuid,text) SECURITY INVOKER;
ALTER FUNCTION public.booking_staff_location(uuid,uuid) SECURITY INVOKER;
DO $$ DECLARE def text; BEGIN
 SELECT pg_get_functiondef('public.booking_reservation_save(uuid,jsonb)'::regprocedure) INTO def;
 def=replace(def,'IF FOUND THEN
   IF old.customer_last_name','IF FOUND THEN
   IF old.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION ''Request belongs to another staff member'' USING ERRCODE=''42501''; END IF;
   IF old.customer_last_name'); EXECUTE def;
END $$;