-- These helpers only read the caller's own staff record, which the caller may already read, so they do not need elevated rights.
ALTER FUNCTION public.booking_staff_all_locations(uuid) SECURITY INVOKER;
ALTER FUNCTION public.booking_staff_own_location(uuid) SECURITY INVOKER;