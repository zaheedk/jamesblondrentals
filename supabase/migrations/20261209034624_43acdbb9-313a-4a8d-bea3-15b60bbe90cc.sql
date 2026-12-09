CREATE TABLE public.booking_agencies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE, name text NOT NULL, inactive boolean NOT NULL DEFAULT false,
 commission_type text NOT NULL DEFAULT 'percent' CHECK (commission_type IN ('percent','amount')),
 commission_rate numeric NOT NULL DEFAULT 0 CHECK (commission_rate>=0),
 rate_type text NOT NULL DEFAULT '', discount_name text NOT NULL DEFAULT '', discount_rate numeric,
 wholesale boolean NOT NULL DEFAULT false, api_bookings text NOT NULL DEFAULT 'Save as unallocated bookings',
 collects text[] NOT NULL DEFAULT '{}' CHECK (collects <@ ARRAY['rental','insurance','after_hours','extras']),
 api_backend text NOT NULL DEFAULT 'rcm' CHECK (api_backend IN ('rcm','jb')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.booking_agencies TO authenticated;
GRANT ALL ON public.booking_agencies TO service_role;
ALTER TABLE public.booking_agencies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Office staff manage agencies" ON public.booking_agencies FOR ALL TO authenticated
 USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'))
 WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'));
CREATE TRIGGER booking_agencies_updated BEFORE UPDATE ON public.booking_agencies FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
INSERT INTO public.booking_agencies(code,name,commission_type,commission_rate,rate_type,wholesale,collects) VALUES
 ('DC','Discover Cars','percent',0,'',false,'{}'),
 ('ECR','ECR','amount',0,'',true,'{}'),
 ('QEEQ','QEEQ','amount',0,'Full Payment',true,'{rental,insurance}'),
 ('JBA01','Spaceage Travel & Tours','percent',20,'',false,'{}'),
 ('trip','Trip.com','amount',0,'Full Payment',true,'{rental,insurance}'),
 ('Zuzuche','Zuzuche','amount',0,'Full Payment',true,'{rental,insurance}');
DO $do$ DECLARE src text; BEGIN
 src := pg_get_functiondef('public.booking_validate_reservation_json(jsonb,jsonb)'::regprocedure);
 IF position($$k NOT IN ('discount_id','insurance_id','mileage_id','extra_fees')$$ IN src)=0 THEN RAISE EXCEPTION 'validator shape changed'; END IF;
 src := replace(src, $$k NOT IN ('discount_id','insurance_id','mileage_id','extra_fees')) THEN RAISE EXCEPTION 'Unsupported pricing selection'; END IF;$$,
  $$k NOT IN ('discount_id','insurance_id','mileage_id','extra_fees','agent_collects')) THEN RAISE EXCEPTION 'Unsupported pricing selection'; END IF;
  IF p ? 'agent_collects' AND (jsonb_typeof(p->'agent_collects') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM jsonb_array_elements(p->'agent_collects') a WHERE jsonb_typeof(a) IS DISTINCT FROM 'string' OR a#>>'{}' NOT IN ('rental','insurance','after_hours','extras'))) THEN RAISE EXCEPTION 'Check agent-collected charges'; END IF;$$);
 EXECUTE src;
END $do$;