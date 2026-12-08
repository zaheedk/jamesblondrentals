CREATE TABLE public.booking_rcm_financials (
 reservation_no text PRIMARY KEY,
 status text NOT NULL,
 pickup_location text,
 pickup_date date,
 return_date date,
 customer_name text NOT NULL DEFAULT '',
 booking_total numeric(12,2),
 total_rates numeric(12,2),
 payments jsonb NOT NULL DEFAULT '[]'::jsonb,
 source_file text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_rcm_financials TO authenticated;
GRANT ALL ON public.booking_rcm_financials TO service_role;
REVOKE ALL ON public.booking_rcm_financials FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.booking_rcm_financials FROM authenticated;
ALTER TABLE public.booking_rcm_financials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Office staff read RCM financials" ON public.booking_rcm_financials FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));
CREATE INDEX booking_rcm_financials_pickup_idx ON public.booking_rcm_financials (pickup_date);
CREATE TRIGGER booking_rcm_financials_updated BEFORE UPDATE ON public.booking_rcm_financials FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();