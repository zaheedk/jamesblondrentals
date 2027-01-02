CREATE TABLE public.booking_vehicle_invoice_imports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope text NOT NULL UNIQUE DEFAULT 'accounts-paid-2023-11-2026-12', status text NOT NULL DEFAULT 'ready', message_offset integer NOT NULL DEFAULT 0, listed boolean NOT NULL DEFAULT false, calls integer NOT NULL DEFAULT 0, call_limit integer NOT NULL DEFAULT 5000, pause_reason text NOT NULL DEFAULT '', lease uuid, lease_until timestamptz, created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.booking_vehicle_invoice_imports TO authenticated;
GRANT ALL ON public.booking_vehicle_invoice_imports TO service_role;
ALTER TABLE public.booking_vehicle_invoice_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators manage invoice imports" ON public.booking_vehicle_invoice_imports FOR ALL TO authenticated USING (public.booking_staff_company_admin(auth.uid())) WITH CHECK (public.booking_staff_company_admin(auth.uid()));
CREATE TABLE public.booking_vehicle_invoice_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), import_id uuid NOT NULL REFERENCES public.booking_vehicle_invoice_imports(id), source_key text NOT NULL UNIQUE, message_id text NOT NULL, attachment_id text NOT NULL, file_name text NOT NULL, received_at timestamptz NOT NULL, subject text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'queued', attempts integer NOT NULL DEFAULT 0, content_hash text NOT NULL DEFAULT '', reading jsonb, reason text NOT NULL DEFAULT '', cost_id uuid REFERENCES public.booking_vehicle_costs(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.booking_vehicle_invoice_items TO authenticated;
GRANT ALL ON public.booking_vehicle_invoice_items TO service_role;
ALTER TABLE public.booking_vehicle_invoice_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators manage imported invoice items" ON public.booking_vehicle_invoice_items FOR ALL TO authenticated USING (public.booking_staff_company_admin(auth.uid())) WITH CHECK (public.booking_staff_company_admin(auth.uid()));
CREATE INDEX vehicle_invoice_items_queue ON public.booking_vehicle_invoice_items(import_id,status,created_at);
CREATE INDEX vehicle_invoice_items_hash ON public.booking_vehicle_invoice_items(content_hash) WHERE content_hash <> '';
CREATE INDEX vehicle_invoice_items_cost ON public.booking_vehicle_invoice_items(cost_id);
CREATE TRIGGER vehicle_invoice_imports_updated BEFORE UPDATE ON public.booking_vehicle_invoice_imports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER vehicle_invoice_items_updated BEFORE UPDATE ON public.booking_vehicle_invoice_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.booking_invoice_import_claim(_id uuid,_lease uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.booking_staff_company_admin(auth.uid()) THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 UPDATE public.booking_vehicle_invoice_imports SET lease=_lease, lease_until=now()+interval '10 minutes' WHERE id=_id AND status IN ('ready','running') AND (lease_until IS NULL OR lease_until<now());
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.booking_invoice_import_claim(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.booking_invoice_import_claim(uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.booking_invoice_import_attempt(_id uuid,_item uuid,_lease uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.booking_staff_company_admin(auth.uid()) THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 UPDATE public.booking_vehicle_invoice_imports SET calls=calls+1 WHERE id=_id AND lease=_lease AND lease_until>now() AND status IN ('ready','running') AND calls<call_limit;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.booking_vehicle_invoice_items SET attempts=attempts+1,status='processing' WHERE id=_item AND import_id=_id AND attempts=0 AND status='queued';
 IF NOT FOUND THEN RAISE EXCEPTION 'Invoice already attempted'; END IF;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.booking_invoice_import_attempt(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.booking_invoice_import_attempt(uuid,uuid,uuid) TO authenticated;