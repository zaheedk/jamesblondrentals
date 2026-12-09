CREATE TABLE public.booking_system_parameters (
  id text PRIMARY KEY DEFAULT 'main' CHECK (id = 'main'),
  params jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(params) = 'object' AND pg_column_size(params) < 65536),
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.booking_system_parameters TO authenticated;
GRANT ALL ON public.booking_system_parameters TO service_role;
ALTER TABLE public.booking_system_parameters ENABLE ROW LEVEL SECURITY;
CREATE POLICY system_parameters_staff ON public.booking_system_parameters FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR (SELECT public.has_role((SELECT auth.uid()), 'moderator')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR (SELECT public.has_role((SELECT auth.uid()), 'moderator')));
CREATE TRIGGER booking_system_parameters_updated BEFORE UPDATE ON public.booking_system_parameters FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX booking_card_links_payment_method_idx ON public.booking_payment_methods(card_link_id);