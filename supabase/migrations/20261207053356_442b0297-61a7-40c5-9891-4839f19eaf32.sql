CREATE TABLE public.booking_location_settings (
 location_id uuid PRIMARY KEY REFERENCES public.branches(id) ON DELETE RESTRICT,
 address text NOT NULL DEFAULT '', city text NOT NULL DEFAULT '', region text NOT NULL DEFAULT '', postcode text NOT NULL DEFAULT '', country text NOT NULL DEFAULT 'NZ', email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', company_name text NOT NULL DEFAULT '', reservation_prefix text NOT NULL DEFAULT '', business_registration text NOT NULL DEFAULT '', licence_number text NOT NULL DEFAULT '', airport_code text NOT NULL DEFAULT '', map_url text NOT NULL DEFAULT '', payment_details text NOT NULL DEFAULT '', timezone text NOT NULL DEFAULT 'Pacific/Auckland', currency text NOT NULL DEFAULT 'NZD', currency_symbol text NOT NULL DEFAULT '$',
 master_location_id uuid REFERENCES public.branches(id) ON DELETE RESTRICT, availability_location_id uuid REFERENCES public.branches(id) ON DELETE RESTRICT,
 allow_pickup boolean NOT NULL DEFAULT true, allow_dropoff boolean NOT NULL DEFAULT true, flight_required boolean NOT NULL DEFAULT false, minimum_age integer, notice_hours integer NOT NULL DEFAULT 0, quote_valid_days integer NOT NULL DEFAULT 0, same_day_cutoff time, turnaround_hours numeric, after_hours_pickup boolean NOT NULL DEFAULT false, unattended_return boolean NOT NULL DEFAULT false, after_hours_fee numeric, unattended_return_fee numeric,
 weekly_hours jsonb NOT NULL DEFAULT '[]', date_exceptions jsonb NOT NULL DEFAULT '[]', notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.booking_location_settings TO authenticated; GRANT ALL ON public.booking_location_settings TO service_role; REVOKE ALL ON public.booking_location_settings FROM anon;
ALTER TABLE public.booking_location_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY location_config_staff ON public.booking_location_settings FOR ALL TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator'))) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator')));
CREATE TRIGGER location_config_updated BEFORE UPDATE ON public.booking_location_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.booking_category_types (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, rate_basis text NOT NULL DEFAULT '24_hour', sort_order text NOT NULL DEFAULT '', plate_type text NOT NULL DEFAULT '', toll_vehicle_description text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.booking_category_types TO authenticated; GRANT ALL ON public.booking_category_types TO service_role; REVOKE ALL ON public.booking_category_types FROM anon;
ALTER TABLE public.booking_category_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY category_types_staff ON public.booking_category_types FOR ALL TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator'))) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator')));
CREATE TRIGGER category_types_updated BEFORE UPDATE ON public.booking_category_types FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.booking_category_settings (
 category_id uuid PRIMARY KEY REFERENCES public.vehicle_categories(id) ON DELETE RESTRICT, type_id uuid NOT NULL REFERENCES public.booking_category_types(id) ON DELETE RESTRICT, renting boolean NOT NULL DEFAULT true, friendly_description text NOT NULL DEFAULT '', sort_order text NOT NULL DEFAULT '', minimum_age integer, adults integer, children integer, large_cases integer, small_cases integer, image_reference text NOT NULL DEFAULT '', emission_rate numeric, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.booking_category_settings TO authenticated; GRANT ALL ON public.booking_category_settings TO service_role; REVOKE ALL ON public.booking_category_settings FROM anon;
ALTER TABLE public.booking_category_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY category_config_staff ON public.booking_category_settings FOR ALL TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator'))) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator')));
CREATE TRIGGER category_config_updated BEFORE UPDATE ON public.booking_category_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.validate_booking_config() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE h jsonb; days integer[] := '{}'; day integer; a time; b time;
BEGIN
 IF TG_TABLE_NAME='booking_category_types' THEN
  NEW.name=trim(NEW.name); IF length(NEW.name)<1 OR length(NEW.name)>80 OR NEW.rate_basis NOT IN ('24_hour','calendar_day','per_night') OR length(NEW.sort_order)>20 OR length(NEW.plate_type)>80 OR length(NEW.toll_vehicle_description)>120 THEN RAISE EXCEPTION 'Invalid category type'; END IF;
 ELSIF TG_TABLE_NAME='booking_category_settings' THEN
  IF length(NEW.friendly_description)>4000 OR length(NEW.image_reference)>500 OR length(NEW.sort_order)>20 OR NEW.minimum_age<16 OR NEW.minimum_age>100 OR NEW.adults<0 OR NEW.children<0 OR NEW.large_cases<0 OR NEW.small_cases<0 OR NEW.emission_rate<0 THEN RAISE EXCEPTION 'Invalid category settings'; END IF;
 ELSE
  IF length(NEW.address)>500 OR length(NEW.email)>254 OR (NEW.email<>'' AND NEW.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') OR length(NEW.notes)>4000 OR length(NEW.map_url)>1000 OR (NEW.map_url<>'' AND NEW.map_url !~ '^https://') OR length(NEW.payment_details)>2000 OR length(NEW.reservation_prefix)>3 OR NEW.minimum_age<16 OR NEW.minimum_age>100 OR NEW.notice_hours<0 OR NEW.quote_valid_days<0 OR NEW.turnaround_hours<0 OR NEW.after_hours_fee<0 OR NEW.unattended_return_fee<0 OR NEW.master_location_id=NEW.location_id OR NEW.availability_location_id=NEW.location_id OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=NEW.timezone) OR NEW.currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'Invalid location settings'; END IF;
  IF NEW.unattended_return AND NEW.airport_code='' THEN RAISE EXCEPTION 'After-hours returns are only available at airport locations'; END IF;
  IF jsonb_typeof(NEW.weekly_hours)<>'array' OR jsonb_array_length(NEW.weekly_hours)>7 OR jsonb_typeof(NEW.date_exceptions)<>'array' OR jsonb_array_length(NEW.date_exceptions)>200 THEN RAISE EXCEPTION 'Invalid location hours'; END IF;
  FOR h IN SELECT value FROM jsonb_array_elements(NEW.weekly_hours) LOOP
   day=(h->>'day')::integer;
   IF day IS NULL OR day<0 OR day>6 OR day=ANY(days) THEN RAISE EXCEPTION 'Invalid or repeated weekday'; END IF; days=array_append(days,day);
   IF NOT COALESCE((h->>'closed')::boolean,false) THEN
    a=(h->>'open')::time; b=(h->>'close')::time;
    IF a IS NULL OR b IS NULL OR b<=a THEN RAISE EXCEPTION 'Enter valid opening and closing times'; END IF;
   END IF;
  END LOOP;
  FOR h IN SELECT value FROM jsonb_array_elements(NEW.date_exceptions) LOOP
   IF h->>'start' IS NULL OR h->>'end' IS NULL OR (h->>'end')::date<(h->>'start')::date THEN RAISE EXCEPTION 'Invalid exception dates'; END IF;
   IF NOT COALESCE((h->>'closed')::boolean,false) THEN
    a=(h->>'open')::time; b=(h->>'close')::time;
    IF a IS NULL OR b IS NULL OR b<=a THEN RAISE EXCEPTION 'Enter valid exception opening hours'; END IF;
   END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER location_config_valid BEFORE INSERT OR UPDATE ON public.booking_location_settings FOR EACH ROW EXECUTE FUNCTION public.validate_booking_config();
CREATE TRIGGER category_config_valid BEFORE INSERT OR UPDATE ON public.booking_category_settings FOR EACH ROW EXECUTE FUNCTION public.validate_booking_config();
CREATE TRIGGER category_type_valid BEFORE INSERT OR UPDATE ON public.booking_category_types FOR EACH ROW EXECUTE FUNCTION public.validate_booking_config();
CREATE OR REPLACE FUNCTION public.booking_save_directory(_kind text,_id uuid,_code text,_name text,_settings jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE saved uuid; l public.booking_location_settings; c public.booking_category_settings;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 IF _kind NOT IN ('location','category') OR length(trim(_code))<1 OR length(trim(_code))>20 OR length(trim(_name))<1 OR length(trim(_name))>80 THEN RAISE EXCEPTION 'Invalid directory entry'; END IF;
 IF _kind='location' THEN
  IF _id IS NULL THEN INSERT INTO public.branches(code,name) VALUES(upper(trim(_code)),trim(_name)) RETURNING id INTO saved; ELSE UPDATE public.branches SET code=upper(trim(_code)),name=trim(_name) WHERE id=_id RETURNING id INTO saved; END IF;
  IF saved IS NULL THEN RAISE EXCEPTION 'Location not found'; END IF;
  l=jsonb_populate_record(NULL::public.booking_location_settings,_settings);
  DELETE FROM public.booking_location_settings WHERE location_id=saved;
  INSERT INTO public.booking_location_settings SELECT (jsonb_populate_record(NULL::public.booking_location_settings,to_jsonb(l)||jsonb_build_object('location_id',saved,'created_at',now(),'updated_at',now()))).*;
 ELSE
  IF _id IS NULL THEN INSERT INTO public.vehicle_categories(code,name) VALUES(upper(trim(_code)),trim(_name)) RETURNING id INTO saved; ELSE UPDATE public.vehicle_categories SET code=upper(trim(_code)),name=trim(_name) WHERE id=_id RETURNING id INTO saved; END IF;
  IF saved IS NULL THEN RAISE EXCEPTION 'Category not found'; END IF;
  c=jsonb_populate_record(NULL::public.booking_category_settings,_settings);
  DELETE FROM public.booking_category_settings WHERE category_id=saved;
  INSERT INTO public.booking_category_settings SELECT (jsonb_populate_record(NULL::public.booking_category_settings,to_jsonb(c)||jsonb_build_object('category_id',saved,'created_at',now(),'updated_at',now()))).*;
 END IF;
 RETURN saved;
END; $$;
REVOKE ALL ON FUNCTION public.booking_save_directory(text,uuid,text,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.booking_save_directory(text,uuid,text,text,jsonb) TO authenticated;
GRANT DELETE ON public.booking_location_settings,public.booking_category_settings TO authenticated;
CREATE INDEX category_config_type_idx ON public.booking_category_settings(type_id);
CREATE INDEX location_config_master_idx ON public.booking_location_settings(master_location_id);
CREATE INDEX location_config_availability_idx ON public.booking_location_settings(availability_location_id);