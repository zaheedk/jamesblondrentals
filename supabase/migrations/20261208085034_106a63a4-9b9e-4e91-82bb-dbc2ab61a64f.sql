CREATE OR REPLACE FUNCTION public.booking_sync_vehicle_odometer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE km integer;
BEGIN
  IF NEW.vehicle_id IS NULL OR NEW.status IN ('quotation','cancelled') OR jsonb_typeof(NEW.form_data->'kms_in') IS DISTINCT FROM 'number' THEN RETURN NEW; END IF;
  km := (NEW.form_data->>'kms_in')::numeric::integer;
  IF TG_OP='UPDATE' AND OLD.vehicle_id IS NOT DISTINCT FROM NEW.vehicle_id AND OLD.form_data->'kms_in' IS NOT DISTINCT FROM NEW.form_data->'kms_in' THEN RETURN NEW; END IF;
  INSERT INTO public.fleet_vehicle_details(vehicle_id, odometer) VALUES (NEW.vehicle_id, km)
  ON CONFLICT (vehicle_id) DO UPDATE SET odometer = GREATEST(COALESCE(public.fleet_vehicle_details.odometer,0), EXCLUDED.odometer), updated_at = now();
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.booking_sync_vehicle_odometer() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER booking_reservations_sync_odometer AFTER INSERT OR UPDATE OF form_data, vehicle_id ON public.booking_reservations FOR EACH ROW EXECUTE FUNCTION public.booking_sync_vehicle_odometer();