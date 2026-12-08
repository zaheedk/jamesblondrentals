CREATE TABLE public.booking_dashboard_revenue_snapshots (
 id text PRIMARY KEY,
 snapshot_date date NOT NULL,
 data jsonb NOT NULL,
 source_files jsonb NOT NULL,
 methodology text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_dashboard_revenue_snapshots TO authenticated;
GRANT ALL ON public.booking_dashboard_revenue_snapshots TO service_role;
REVOKE ALL ON public.booking_dashboard_revenue_snapshots FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.booking_dashboard_revenue_snapshots FROM authenticated;
ALTER TABLE public.booking_dashboard_revenue_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Office staff read revenue snapshots" ON public.booking_dashboard_revenue_snapshots FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));
CREATE TRIGGER booking_dashboard_revenue_updated BEFORE UPDATE ON public.booking_dashboard_revenue_snapshots FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();