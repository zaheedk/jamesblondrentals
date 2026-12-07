CREATE TABLE public.fleet_vehicle_details (
 vehicle_id uuid PRIMARY KEY REFERENCES public.vehicles(id) ON DELETE CASCADE,
 fleet_number text NOT NULL DEFAULT '', vin text NOT NULL DEFAULT '', engine_number text NOT NULL DEFAULT '', key_number text NOT NULL DEFAULT '', owning_branch text NOT NULL DEFAULT '',
 transmission text NOT NULL DEFAULT '', fuel_type text NOT NULL DEFAULT '', tank_capacity numeric, colour text NOT NULL DEFAULT '', odometer integer,
 inspection_due date, registration_due date, ruc_due_km integer, service_due_km integer, on_fleet_date date, off_fleet_date date, notes text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.fleet_vehicle_details TO authenticated;
GRANT ALL ON public.fleet_vehicle_details TO service_role;
ALTER TABLE public.fleet_vehicle_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY fleet_details_read ON public.fleet_vehicle_details FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(),'admin')) OR (SELECT public.has_role(auth.uid(),'moderator')));
CREATE POLICY fleet_details_insert ON public.fleet_vehicle_details FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_role(auth.uid(),'admin')) OR (SELECT public.has_role(auth.uid(),'moderator')));
CREATE POLICY fleet_details_update ON public.fleet_vehicle_details FOR UPDATE TO authenticated USING ((SELECT public.has_role(auth.uid(),'admin')) OR (SELECT public.has_role(auth.uid(),'moderator'))) WITH CHECK ((SELECT public.has_role(auth.uid(),'admin')) OR (SELECT public.has_role(auth.uid(),'moderator')));
CREATE TRIGGER fleet_details_updated BEFORE UPDATE ON public.fleet_vehicle_details FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.fleet_extra_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, serial_number text NOT NULL DEFAULT '', branch text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'available', notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.fleet_extra_items TO authenticated;
GRANT ALL ON public.fleet_extra_items TO service_role;
ALTER TABLE public.fleet_extra_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY fleet_extras_read ON public.fleet_extra_items FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(),'admin')) OR (SELECT public.has_role(auth.uid(),'moderator')));
CREATE POLICY fleet_extras_insert ON public.fleet_extra_items FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_role(auth.uid(),'admin')) OR (SELECT public.has_role(auth.uid(),'moderator')));
CREATE POLICY fleet_extras_update ON public.fleet_extra_items FOR UPDATE TO authenticated USING ((SELECT public.has_role(auth.uid(),'admin')) OR (SELECT public.has_role(auth.uid(),'moderator'))) WITH CHECK ((SELECT public.has_role(auth.uid(),'admin')) OR (SELECT public.has_role(auth.uid(),'moderator')));
CREATE TRIGGER fleet_extras_updated BEFORE UPDATE ON public.fleet_extra_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.validate_fleet_record() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_TABLE_NAME='fleet_extra_items' THEN
  NEW.name=trim(NEW.name);
  IF length(NEW.name)<1 OR length(NEW.name)>120 OR length(NEW.serial_number)>80 OR length(NEW.branch)>60 OR length(NEW.notes)>4000 OR NEW.status NOT IN ('available','on_hire','maintenance','retired') THEN RAISE EXCEPTION 'Invalid extra item details'; END IF;
 ELSE
  IF length(NEW.vin)>40 OR length(NEW.fleet_number)>40 OR length(NEW.engine_number)>80 OR length(NEW.key_number)>80 OR length(NEW.owning_branch)>60 OR length(NEW.colour)>60 OR length(NEW.notes)>4000 OR NEW.transmission NOT IN ('','Automatic','Manual','Other') OR NEW.fuel_type NOT IN ('','Petrol','Diesel','Hybrid','Electric','Other') OR NEW.odometer<0 OR NEW.ruc_due_km<0 OR NEW.service_due_km<0 OR NEW.tank_capacity<0 OR NEW.tank_capacity>2000 OR (NEW.off_fleet_date IS NOT NULL AND NEW.on_fleet_date IS NOT NULL AND NEW.off_fleet_date<NEW.on_fleet_date) THEN RAISE EXCEPTION 'Invalid vehicle details'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER fleet_details_validate BEFORE INSERT OR UPDATE ON public.fleet_vehicle_details FOR EACH ROW EXECUTE FUNCTION public.validate_fleet_record();
CREATE TRIGGER fleet_extras_validate BEFORE INSERT OR UPDATE ON public.fleet_extra_items FOR EACH ROW EXECUTE FUNCTION public.validate_fleet_record();
CREATE OR REPLACE FUNCTION public.fleet_save_vehicle(_id uuid, _vehicle jsonb, _details jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE saved_id uuid; d public.fleet_vehicle_details; v public.vehicles;
BEGIN
 IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
 v=jsonb_populate_record(NULL::public.vehicles,_vehicle);
 IF v.rego IS NULL OR length(trim(v.rego))<1 OR length(trim(v.rego))>12 OR length(COALESCE(v.make,''))>60 OR length(COALESCE(v.model,''))>60 OR length(COALESCE(v.category,''))>60 OR length(COALESCE(v.branch,''))>60 OR (v.year IS NOT NULL AND (v.year<1950 OR v.year>2100)) THEN RAISE EXCEPTION 'Invalid vehicle register details'; END IF;
 IF _id IS NULL THEN
 INSERT INTO public.vehicles(rego,make,model,year,category,branch,active) VALUES(upper(trim(v.rego)),v.make,v.model,v.year,v.category,v.branch,COALESCE(v.active,true)) RETURNING id INTO saved_id;
 ELSE
 UPDATE public.vehicles SET rego=upper(trim(v.rego)),make=v.make,model=v.model,year=v.year,category=v.category,branch=v.branch,active=COALESCE(v.active,true) WHERE id=_id RETURNING id INTO saved_id;
 IF saved_id IS NULL THEN RAISE EXCEPTION 'Vehicle not found'; END IF;
 END IF;
 d=jsonb_populate_record(NULL::public.fleet_vehicle_details,_details);
 INSERT INTO public.fleet_vehicle_details(vehicle_id,fleet_number,vin,engine_number,key_number,owning_branch,transmission,fuel_type,tank_capacity,colour,odometer,inspection_due,registration_due,ruc_due_km,service_due_km,on_fleet_date,off_fleet_date,notes)
 VALUES(saved_id,COALESCE(d.fleet_number,''),COALESCE(d.vin,''),COALESCE(d.engine_number,''),COALESCE(d.key_number,''),COALESCE(d.owning_branch,''),COALESCE(d.transmission,''),COALESCE(d.fuel_type,''),d.tank_capacity,COALESCE(d.colour,''),d.odometer,d.inspection_due,d.registration_due,d.ruc_due_km,d.service_due_km,d.on_fleet_date,d.off_fleet_date,COALESCE(d.notes,''))
 ON CONFLICT(vehicle_id) DO UPDATE SET fleet_number=EXCLUDED.fleet_number,vin=EXCLUDED.vin,engine_number=EXCLUDED.engine_number,key_number=EXCLUDED.key_number,owning_branch=EXCLUDED.owning_branch,transmission=EXCLUDED.transmission,fuel_type=EXCLUDED.fuel_type,tank_capacity=EXCLUDED.tank_capacity,colour=EXCLUDED.colour,odometer=EXCLUDED.odometer,inspection_due=EXCLUDED.inspection_due,registration_due=EXCLUDED.registration_due,ruc_due_km=EXCLUDED.ruc_due_km,service_due_km=EXCLUDED.service_due_km,on_fleet_date=EXCLUDED.on_fleet_date,off_fleet_date=EXCLUDED.off_fleet_date,notes=EXCLUDED.notes;
 RETURN saved_id;
END; $$;
REVOKE ALL ON FUNCTION public.fleet_save_vehicle(uuid,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fleet_save_vehicle(uuid,jsonb,jsonb) TO authenticated;
CREATE INDEX fleet_extra_items_branch_idx ON public.fleet_extra_items(branch);
