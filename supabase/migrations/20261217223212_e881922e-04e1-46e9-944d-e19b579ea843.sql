CREATE TABLE public.competitor_rate_watches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.vehicle_categories(id) ON DELETE CASCADE,
  market_code text NOT NULL CHECK (market_code ~ '^[A-Z]{3}$'),
  car_group text NOT NULL DEFAULT '' CHECK (car_group ~ '^[a-z]{0,20}$'),
  class_match text[] NOT NULL CHECK (cardinality(class_match) BETWEEN 1 AND 10),
  strategy text NOT NULL DEFAULT 'below_median' CHECK (strategy IN ('below_median','match_median','below_lowest')),
  offset_percent numeric NOT NULL DEFAULT 5 CHECK (offset_percent BETWEEN 0 AND 50),
  floor_rate numeric NOT NULL DEFAULT 45 CHECK (floor_rate BETWEEN 1 AND 100000),
  ceiling_rate numeric CHECK (ceiling_rate IS NULL OR ceiling_rate BETWEEN 1 AND 100000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (location_id, category_id),
  CHECK (ceiling_rate IS NULL OR ceiling_rate >= floor_rate)
);
CREATE INDEX competitor_rate_watches_category_idx ON public.competitor_rate_watches (category_id);
GRANT SELECT ON public.competitor_rate_watches TO authenticated;
GRANT UPDATE (strategy, offset_percent, floor_rate, ceiling_rate, active) ON public.competitor_rate_watches TO authenticated;
GRANT ALL ON public.competitor_rate_watches TO service_role;
ALTER TABLE public.competitor_rate_watches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Rate staff view their location watches" ON public.competitor_rate_watches FOR SELECT TO authenticated
  USING (public.booking_staff_menu(auth.uid(), 'setup:rate') AND public.booking_staff_location(auth.uid(), location_id));
CREATE POLICY "Rate staff adjust their location watches" ON public.competitor_rate_watches FOR UPDATE TO authenticated
  USING (public.booking_staff_menu(auth.uid(), 'setup:rate') AND public.booking_staff_location(auth.uid(), location_id))
  WITH CHECK (public.booking_staff_menu(auth.uid(), 'setup:rate') AND public.booking_staff_location(auth.uid(), location_id));
CREATE TRIGGER competitor_rate_watches_updated BEFORE UPDATE ON public.competitor_rate_watches FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.competitor_rate_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  market_code text NOT NULL,
  car_group text NOT NULL DEFAULT '',
  pickup_date date NOT NULL,
  days integer NOT NULL CHECK (days BETWEEN 1 AND 90),
  collected_on date NOT NULL,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','done','failed')),
  quotes_found integer NOT NULL DEFAULT 0,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (market_code, car_group, pickup_date, days, collected_on)
);
CREATE INDEX competitor_rate_searches_day_idx ON public.competitor_rate_searches (market_code, collected_on);
GRANT SELECT ON public.competitor_rate_searches TO authenticated;
GRANT ALL ON public.competitor_rate_searches TO service_role;
ALTER TABLE public.competitor_rate_searches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Rate staff view price checks" ON public.competitor_rate_searches FOR SELECT TO authenticated
  USING (public.booking_staff_menu(auth.uid(), 'setup:rate'));

CREATE TABLE public.competitor_rate_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  search_id uuid NOT NULL REFERENCES public.competitor_rate_searches(id) ON DELETE CASCADE,
  market_code text NOT NULL,
  collected_on date NOT NULL,
  pickup_date date NOT NULL,
  days integer NOT NULL,
  vehicle_class text NOT NULL,
  vehicle text NOT NULL DEFAULT '',
  supplier text NOT NULL DEFAULT '',
  total numeric NOT NULL CHECK (total > 0),
  daily_rate numeric NOT NULL CHECK (daily_rate > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX competitor_rate_quotes_search_idx ON public.competitor_rate_quotes (search_id);
CREATE INDEX competitor_rate_quotes_day_idx ON public.competitor_rate_quotes (market_code, collected_on);
GRANT SELECT ON public.competitor_rate_quotes TO authenticated;
GRANT ALL ON public.competitor_rate_quotes TO service_role;
ALTER TABLE public.competitor_rate_quotes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Rate staff view competitor prices" ON public.competitor_rate_quotes FOR SELECT TO authenticated
  USING (public.booking_staff_menu(auth.uid(), 'setup:rate'));

INSERT INTO public.competitor_rate_watches (location_id, category_id, market_code, car_group, class_match) VALUES
  ('a990ea84-7017-4f0f-9ade-dc6021cc9b43', 'd94b42f1-874c-4120-b1bb-f3f7d4716674', 'CHC', 'suvs', ARRAY['Compact SUV']),
  ('1fcaa8cc-4ebe-4074-b43d-c64651188bd7', 'd94b42f1-874c-4120-b1bb-f3f7d4716674', 'CHC', 'suvs', ARRAY['Compact SUV']);

SELECT cron.schedule('competitor-rates-daily', '0,5,10,15,20 17 * * *', $job$
SELECT net.http_post(
  url := 'https://jlwvqbrtdzwrcwelyylv.supabase.co/functions/v1/competitor-rates',
  headers := jsonb_build_object('Content-Type','application/json',
    'x-cron-token', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='quote_reminder_cron_token')),
  body := '{"action":"collect"}'::jsonb,
  timeout_milliseconds := 150000);
$job$);