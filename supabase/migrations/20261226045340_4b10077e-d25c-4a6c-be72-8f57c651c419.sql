CREATE OR REPLACE FUNCTION public.booking_staff_active(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT (_user = auth.uid() OR auth.role() = 'service_role') AND CASE
    WHEN EXISTS (SELECT 1 FROM public.booking_staff_access WHERE user_id = _user)
    THEN EXISTS (SELECT 1 FROM public.booking_staff_access s WHERE s.user_id = _user AND s.active AND NOT s.deleted)
    ELSE public.has_role(_user, 'admin') OR public.has_role(_user, 'moderator') END;
$$;

CREATE OR REPLACE FUNCTION public.booking_staff_company_admin(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT (_user = auth.uid() OR auth.role() = 'service_role') AND CASE
    WHEN EXISTS (SELECT 1 FROM public.booking_staff_access WHERE user_id = _user)
    THEN EXISTS (SELECT 1 FROM public.booking_staff_access s WHERE s.user_id = _user AND s.active AND NOT s.deleted AND s.staff_role = 'company_admin')
    ELSE public.has_role(_user, 'admin') END;
$$;

REVOKE ALL ON FUNCTION public.booking_staff_active(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.booking_staff_company_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_staff_active(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.booking_staff_company_admin(uuid) TO authenticated, service_role;

CREATE TABLE public.booking_defects (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  defect_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 150),
  area text NOT NULL DEFAULT '' CHECK (char_length(area) <= 60),
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  booking_reference text NOT NULL DEFAULT '' CHECK (char_length(booking_reference) <= 40),
  steps text NOT NULL CHECK (char_length(btrim(steps)) BETWEEN 1 AND 4000),
  expected text NOT NULL DEFAULT '' CHECK (char_length(expected) <= 2000),
  actual text NOT NULL CHECK (char_length(btrim(actual)) BETWEEN 1 AND 4000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'fixed', 'closed', 'not_a_defect')),
  resolution text NOT NULL DEFAULT '' CHECK (char_length(resolution) <= 4000),
  reported_by uuid NOT NULL DEFAULT auth.uid(),
  reporter_name text NOT NULL DEFAULT '',
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX booking_defects_status_idx ON public.booking_defects (status);
CREATE INDEX booking_defects_created_idx ON public.booking_defects (created_at DESC);
CREATE INDEX booking_defects_reported_by_idx ON public.booking_defects (reported_by);

GRANT SELECT, INSERT, UPDATE ON public.booking_defects TO authenticated;
GRANT ALL ON public.booking_defects TO service_role;

ALTER TABLE public.booking_defects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read the defect log" ON public.booking_defects
  FOR SELECT TO authenticated USING (public.booking_staff_active(auth.uid()));
CREATE POLICY "Staff log defects" ON public.booking_defects
  FOR INSERT TO authenticated WITH CHECK (public.booking_staff_active(auth.uid()) AND reported_by = auth.uid());
CREATE POLICY "Administrators manage defects" ON public.booking_defects
  FOR UPDATE TO authenticated USING (public.booking_staff_company_admin(auth.uid())) WITH CHECK (public.booking_staff_company_admin(auth.uid()));
CREATE POLICY "Reporters amend their open defects" ON public.booking_defects
  FOR UPDATE TO authenticated
  USING (public.booking_staff_active(auth.uid()) AND reported_by = auth.uid() AND status = 'open')
  WITH CHECK (public.booking_staff_active(auth.uid()) AND reported_by = auth.uid());

CREATE OR REPLACE FUNCTION public.booking_defect_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _name text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF _uid IS NOT NULL THEN
      NEW.reported_by := _uid;
      NEW.status := 'open';
      NEW.resolution := '';
      NEW.resolved_at := NULL;
      SELECT NULLIF(btrim(s.first_name || ' ' || s.last_name), '') INTO _name FROM public.booking_staff_access s WHERE s.user_id = _uid;
      NEW.reporter_name := COALESCE(_name, public.get_user_email(_uid), '');
    END IF;
    RETURN NEW;
  END IF;
  NEW.reported_by := OLD.reported_by;
  NEW.reporter_name := OLD.reporter_name;
  NEW.created_at := OLD.created_at;
  IF _uid IS NOT NULL AND NOT public.booking_staff_company_admin(_uid) THEN
    NEW.status := OLD.status;
    NEW.resolution := OLD.resolution;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.resolved_at := CASE WHEN NEW.status IN ('fixed', 'closed', 'not_a_defect') THEN now() ELSE NULL END;
  ELSE
    NEW.resolved_at := OLD.resolved_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER booking_defect_guard BEFORE INSERT OR UPDATE ON public.booking_defects
  FOR EACH ROW EXECUTE FUNCTION public.booking_defect_guard();