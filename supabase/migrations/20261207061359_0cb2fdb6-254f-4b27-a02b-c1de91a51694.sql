ALTER TABLE public.booking_location_settings ADD COLUMN free_phone text NOT NULL DEFAULT '', ADD COLUMN mobile text NOT NULL DEFAULT '';

CREATE TABLE public.booking_company_settings (
 id text PRIMARY KEY DEFAULT 'main',
 company_name text NOT NULL DEFAULT '',
 trading_name text NOT NULL DEFAULT '',
 business_registration text NOT NULL DEFAULT '',
 licence_number text NOT NULL DEFAULT '',
 currency text NOT NULL DEFAULT 'NZD',
 brand_enabled boolean NOT NULL DEFAULT true,
 brand_logo text NOT NULL DEFAULT '',
 banner_image text NOT NULL DEFAULT '',
 address text NOT NULL DEFAULT '',
 suburb text NOT NULL DEFAULT '',
 city text NOT NULL DEFAULT '',
 region text NOT NULL DEFAULT '',
 postcode text NOT NULL DEFAULT '',
 country text NOT NULL DEFAULT 'New Zealand',
 phone text NOT NULL DEFAULT '',
 free_phone text NOT NULL DEFAULT '',
 mobile text NOT NULL DEFAULT '',
 fax text NOT NULL DEFAULT '',
 email text NOT NULL DEFAULT '',
 cc_email text NOT NULL DEFAULT '',
 website text NOT NULL DEFAULT '',
 terms_url text NOT NULL DEFAULT '',
 privacy_url text NOT NULL DEFAULT '',
 map_url text NOT NULL DEFAULT '',
 slogan text NOT NULL DEFAULT '',
 payment_details text NOT NULL DEFAULT '',
 insurance_hires boolean NOT NULL DEFAULT true,
 web_colour text NOT NULL DEFAULT '',
 notes text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.booking_company_settings TO authenticated;
GRANT ALL ON public.booking_company_settings TO service_role;
REVOKE ALL ON public.booking_company_settings FROM anon;
ALTER TABLE public.booking_company_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY company_config_staff ON public.booking_company_settings FOR ALL TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator'))) WITH CHECK (((SELECT public.has_role((SELECT auth.uid()),'admin')) OR (SELECT public.has_role((SELECT auth.uid()),'moderator'))) AND id='main');
CREATE TRIGGER company_config_updated BEFORE UPDATE ON public.booking_company_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.validate_booking_company() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.id<>'main' OR length(trim(NEW.company_name))<1 OR length(NEW.company_name)>120 OR length(NEW.trading_name)>120 OR length(NEW.address)>500 OR length(NEW.email)>254 OR (NEW.email<>'' AND NEW.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') OR length(NEW.cc_email)>254 OR (NEW.cc_email<>'' AND NEW.cc_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') OR NEW.currency !~ '^[A-Z]{3}$' OR length(NEW.payment_details)>2000 OR length(NEW.notes)>4000 OR (NEW.web_colour<>'' AND NEW.web_colour !~ '^#[0-9A-Fa-f]{6}$') THEN RAISE EXCEPTION 'Invalid company settings'; END IF;
 IF (NEW.terms_url<>'' AND NEW.terms_url !~ '^https://') OR (NEW.privacy_url<>'' AND NEW.privacy_url !~ '^https://') OR (NEW.map_url<>'' AND NEW.map_url !~ '^https://') THEN RAISE EXCEPTION 'Company links must use secure HTTPS addresses'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER company_config_valid BEFORE INSERT OR UPDATE ON public.booking_company_settings FOR EACH ROW EXECUTE FUNCTION public.validate_booking_company();