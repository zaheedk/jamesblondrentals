ALTER TABLE public.competitor_rate_searches ADD COLUMN source text NOT NULL DEFAULT 'rentalcars' CHECK (source ~ '^[a-z]{2,20}$');
ALTER TABLE public.competitor_rate_quotes ADD COLUMN source text NOT NULL DEFAULT 'rentalcars' CHECK (source ~ '^[a-z]{2,20}$');
DO $$ DECLARE c text; BEGIN
  SELECT conname INTO c FROM pg_constraint WHERE conrelid = 'public.competitor_rate_searches'::regclass AND contype = 'u';
  IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE public.competitor_rate_searches DROP CONSTRAINT %I', c); END IF;
END $$;
ALTER TABLE public.competitor_rate_searches ADD CONSTRAINT competitor_rate_searches_claim_key UNIQUE (source, market_code, car_group, pickup_date, days, collected_on);
ALTER TABLE public.competitor_rate_searches DROP CONSTRAINT competitor_rate_searches_status_check;
ALTER TABLE public.competitor_rate_searches ADD CONSTRAINT competitor_rate_searches_status_check CHECK (status IN ('running','done','failed','limited'));
CREATE INDEX competitor_rate_searches_recent_idx ON public.competitor_rate_searches (source, created_at);