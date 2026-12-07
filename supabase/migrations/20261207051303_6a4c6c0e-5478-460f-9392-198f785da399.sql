REVOKE ALL ON TABLE public.fleet_vehicle_details, public.fleet_extra_items FROM anon;
REVOKE ALL ON FUNCTION public.fleet_save_vehicle(uuid,jsonb,jsonb) FROM PUBLIC, anon;
