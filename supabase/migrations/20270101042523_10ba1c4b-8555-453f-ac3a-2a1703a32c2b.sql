CREATE TABLE public.booking_vehicle_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  rego text NOT NULL,
  invoice_date date NOT NULL,
  amount numeric(12,2) NOT NULL,
  supplier text NOT NULL,
  summary text NOT NULL,
  invoice_number text NOT NULL DEFAULT '',
  file_path text NOT NULL DEFAULT '',
  file_name text NOT NULL DEFAULT '',
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_vehicle_costs_amount CHECK (amount <> 0 AND abs(amount) <= 10000000),
  CONSTRAINT booking_vehicle_costs_lengths CHECK (char_length(rego) BETWEEN 2 AND 12 AND char_length(supplier) BETWEEN 1 AND 150 AND char_length(summary) BETWEEN 1 AND 4000 AND char_length(invoice_number) <= 60 AND char_length(file_path) <= 500 AND char_length(file_name) <= 255)
);
CREATE INDEX booking_vehicle_costs_vehicle_idx ON public.booking_vehicle_costs (vehicle_id);
CREATE INDEX booking_vehicle_costs_rego_date_idx ON public.booking_vehicle_costs (rego, invoice_date DESC);
CREATE INDEX booking_vehicle_costs_created_by_idx ON public.booking_vehicle_costs (created_by);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.booking_vehicle_costs TO authenticated;
GRANT ALL ON public.booking_vehicle_costs TO service_role;
ALTER TABLE public.booking_vehicle_costs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Administrators read all costs and staff their own" ON public.booking_vehicle_costs FOR SELECT TO authenticated
  USING ((SELECT public.booking_staff_company_admin((SELECT auth.uid()))) OR ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND created_by = (SELECT auth.uid())));
CREATE POLICY "Staff record vehicle costs" ON public.booking_vehicle_costs FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND created_by = (SELECT auth.uid()));
CREATE POLICY "Administrators and recorders correct costs" ON public.booking_vehicle_costs FOR UPDATE TO authenticated
  USING ((SELECT public.booking_staff_company_admin((SELECT auth.uid()))) OR ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND created_by = (SELECT auth.uid())))
  WITH CHECK ((SELECT public.booking_staff_company_admin((SELECT auth.uid()))) OR ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND created_by = (SELECT auth.uid())));
CREATE POLICY "Administrators delete costs" ON public.booking_vehicle_costs FOR DELETE TO authenticated
  USING ((SELECT public.booking_staff_company_admin((SELECT auth.uid()))));

CREATE OR REPLACE FUNCTION public.booking_vehicle_cost_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _name text;
BEGIN
  NEW.rego := upper(regexp_replace(NEW.rego, '\s+', '', 'g'));
  NEW.supplier := btrim(NEW.supplier);
  NEW.summary := btrim(NEW.summary);
  NEW.invoice_number := btrim(NEW.invoice_number);
  SELECT v.id INTO NEW.vehicle_id FROM public.vehicles v WHERE upper(regexp_replace(v.rego, '\s+', '', 'g')) = NEW.rego ORDER BY v.active DESC, v.created_at DESC LIMIT 1;
  IF TG_OP = 'INSERT' THEN
    IF _uid IS NOT NULL THEN
      NEW.created_by := _uid;
      SELECT NULLIF(btrim(s.first_name || ' ' || s.last_name), '') INTO _name FROM public.booking_staff_access s WHERE s.user_id = _uid;
      NEW.created_by_name := COALESCE(_name, public.get_user_email(_uid), '');
      IF NEW.file_path <> '' AND NEW.file_path NOT LIKE _uid::text || '/%' THEN RAISE EXCEPTION 'The invoice file must be one you uploaded'; END IF;
    END IF;
    RETURN NEW;
  END IF;
  NEW.created_by := OLD.created_by;
  NEW.created_by_name := OLD.created_by_name;
  NEW.created_at := OLD.created_at;
  IF _uid IS NOT NULL AND NEW.file_path IS DISTINCT FROM OLD.file_path AND NEW.file_path <> '' AND NEW.file_path NOT LIKE _uid::text || '/%' THEN RAISE EXCEPTION 'The invoice file must be one you uploaded'; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.booking_vehicle_cost_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER booking_vehicle_cost_guard BEFORE INSERT OR UPDATE ON public.booking_vehicle_costs FOR EACH ROW EXECUTE FUNCTION public.booking_vehicle_cost_guard();

CREATE POLICY "Staff upload vehicle invoices" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'vehicle-invoices' AND (SELECT public.booking_staff_active((SELECT auth.uid()))) AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Staff read vehicle invoices" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'vehicle-invoices' AND ((SELECT public.booking_staff_company_admin((SELECT auth.uid()))) OR ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)));
CREATE POLICY "Staff remove vehicle invoices" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'vehicle-invoices' AND ((SELECT public.booking_staff_company_admin((SELECT auth.uid()))) OR ((SELECT public.booking_staff_active((SELECT auth.uid()))) AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)));