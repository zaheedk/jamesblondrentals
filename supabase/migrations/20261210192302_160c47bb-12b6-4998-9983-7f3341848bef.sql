CREATE TABLE public.booking_staff_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 first_name text NOT NULL DEFAULT '', last_name text NOT NULL DEFAULT '', username text NOT NULL DEFAULT '', title text NOT NULL DEFAULT '', email text NOT NULL,
 phone text NOT NULL DEFAULT '', location_id uuid REFERENCES public.branches(id), staff_role text NOT NULL DEFAULT 'standard', access_level text NOT NULL DEFAULT 'location_operator',
 permissions jsonb NOT NULL DEFAULT '{}', menus jsonb NOT NULL DEFAULT '{}', notes text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true, deleted boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_staff_access TO authenticated;
GRANT ALL ON public.booking_staff_access TO service_role;
ALTER TABLE public.booking_staff_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff_access_self_read ON public.booking_staff_access FOR SELECT TO authenticated USING (user_id=(select auth.uid()));
CREATE TABLE public.booking_staff_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL, changed_by uuid NOT NULL, action text NOT NULL, detail jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_staff_history TO authenticated;
GRANT ALL ON public.booking_staff_history TO service_role;
ALTER TABLE public.booking_staff_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff_history_admin_read ON public.booking_staff_history FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()),'admin')));
CREATE TRIGGER staff_access_updated BEFORE UPDATE ON public.booking_staff_access FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (_user_id=auth.uid() OR auth.role()='service_role') AND CASE
 WHEN _role IN ('admin','moderator') AND EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=_user_id)
 THEN EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=_user_id AND active AND NOT deleted AND staff_role='company_admin' AND _role='admin')
 ELSE EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) END;
$$;
CREATE OR REPLACE FUNCTION public.booking_staff_permission(_user uuid,_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (_user=auth.uid() OR auth.role()='service_role') AND CASE WHEN EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=_user)
 THEN EXISTS(SELECT 1 FROM public.booking_staff_access s WHERE s.user_id=_user AND s.active AND NOT s.deleted AND (s.staff_role='company_admin' OR (s.staff_role='standard' AND coalesce(s.permissions->_key,'false'::jsonb)='true'::jsonb)))
 ELSE public.has_role(_user,'admin') OR public.has_role(_user,'moderator') END;
$$;
CREATE OR REPLACE FUNCTION public.booking_staff_menu(_user uuid,_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (_user=auth.uid() OR auth.role()='service_role') AND CASE WHEN EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=_user)
 THEN EXISTS(SELECT 1 FROM public.booking_staff_access s WHERE s.user_id=_user AND s.active AND NOT s.deleted AND (s.staff_role='company_admin' OR (s.staff_role='standard' AND coalesce(s.menus->_key,'false'::jsonb)='true'::jsonb)))
 ELSE public.has_role(_user,'admin') OR public.has_role(_user,'moderator') END;
$$;
CREATE OR REPLACE FUNCTION public.booking_staff_location(_user uuid,_location uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (_user=auth.uid() OR auth.role()='service_role') AND CASE WHEN EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=_user)
 THEN EXISTS(SELECT 1 FROM public.booking_staff_access s WHERE s.user_id=_user AND s.active AND NOT s.deleted AND (s.staff_role='company_admin' OR (s.staff_role='standard' AND (s.access_level IN ('head_office_manager','head_office_operator') OR s.location_id=_location))))
 ELSE public.has_role(_user,'admin') OR public.has_role(_user,'moderator') END;
$$;
CREATE OR REPLACE FUNCTION public.booking_staff_booking(_user uuid,_booking uuid,_permission text DEFAULT 'view_bookings') RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.booking_staff_menu(_user,'reservations') AND public.booking_staff_permission(_user,_permission) AND EXISTS(SELECT 1 FROM public.booking_reservations r WHERE r.id=_booking AND public.booking_staff_location(_user,r.pickup_location_id));
$$;
REVOKE ALL ON FUNCTION public.booking_staff_permission(uuid,text),public.booking_staff_menu(uuid,text),public.booking_staff_location(uuid,uuid),public.booking_staff_booking(uuid,uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.booking_staff_permission(uuid,text),public.booking_staff_menu(uuid,text),public.booking_staff_location(uuid,uuid),public.booking_staff_booking(uuid,uuid,text) TO authenticated,service_role;
ALTER POLICY reservations_staff_read ON public.booking_reservations USING (public.booking_staff_permission((select auth.uid()),'view_bookings') AND public.booking_staff_menu((select auth.uid()),'reservations') AND public.booking_staff_location((select auth.uid()),pickup_location_id));
ALTER POLICY "Office staff read RCM financials" ON public.booking_rcm_financials USING (EXISTS(SELECT 1 FROM public.booking_reservations r WHERE r.reservation_no=booking_rcm_financials.reservation_no AND public.booking_staff_booking((select auth.uid()),r.id,'view_financials')));
ALTER POLICY reservation_history_staff_read ON public.booking_reservation_history USING (public.booking_staff_booking((select auth.uid()),reservation_id,'view_bookings') AND public.booking_staff_permission((select auth.uid()),'view_financials'));
ALTER POLICY booking_agreements_staff_read ON public.booking_agreements USING (public.booking_staff_booking((select auth.uid()),reservation_id,'documents') AND public.booking_staff_permission((select auth.uid()),'view_financials'));
ALTER POLICY "Office staff view desk payment history" ON public.booking_payment_operations USING (public.booking_staff_booking((select auth.uid()),reservation_id,'view_financials'));
ALTER POLICY "Office staff view masked booking cards" ON public.booking_payment_methods USING (public.booking_staff_permission((select auth.uid()),'view_cards') AND EXISTS(SELECT 1 FROM public.booking_reservations r WHERE public.booking_staff_booking((select auth.uid()),r.id,'view_financials') AND (r.id=booking_payment_methods.reservation_id OR (booking_payment_methods.customer_id IS NOT NULL AND r.customer_id=booking_payment_methods.customer_id))));
CREATE POLICY managed_staff_location_config_read ON public.booking_location_settings FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=(select auth.uid())) AND public.booking_staff_permission((select auth.uid()),'new_bookings'));
CREATE POLICY managed_staff_category_config_read ON public.booking_category_settings FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=(select auth.uid())) AND public.booking_staff_permission((select auth.uid()),'new_bookings'));
CREATE POLICY managed_staff_category_types_read ON public.booking_category_types FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=(select auth.uid())) AND public.booking_staff_permission((select auth.uid()),'new_bookings'));
CREATE POLICY managed_staff_fleet_read ON public.fleet_vehicle_details FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=(select auth.uid())) AND public.booking_staff_permission((select auth.uid()),'new_bookings'));
CREATE POLICY managed_staff_setup_read ON public.booking_system_setup FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=(select auth.uid())) AND public.booking_staff_permission((select auth.uid()),'new_bookings'));
CREATE POLICY managed_staff_company_read ON public.booking_company_settings FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=(select auth.uid())) AND public.booking_staff_permission((select auth.uid()),'documents'));
CREATE POLICY managed_staff_agencies_read ON public.booking_agencies FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=(select auth.uid())) AND public.booking_staff_permission((select auth.uid()),'new_bookings'));
CREATE POLICY managed_staff_parameters_read ON public.booking_system_parameters FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.booking_staff_access WHERE user_id=(select auth.uid())) AND public.booking_staff_permission((select auth.uid()),'view_bookings'));
CREATE OR REPLACE FUNCTION public.booking_staff_save(_actor uuid,_user uuid,_revision integer,_data jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old public.booking_staff_access; nextrow public.booking_staff_access; k text;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT public.has_role(_actor,'admin') THEN RAISE EXCEPTION 'Company administrator required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('booking-staff-management'));
 IF _user IS NULL OR jsonb_typeof(_data) IS DISTINCT FROM 'object' OR pg_column_size(_data)>16000 THEN RAISE EXCEPTION 'Invalid staff details'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_data) key WHERE key NOT IN ('first_name','last_name','username','title','email','phone','location_id','staff_role','access_level','permissions','menus','notes','active','deleted')) THEN RAISE EXCEPTION 'Unsupported staff field'; END IF;
 SELECT * INTO old FROM public.booking_staff_access WHERE user_id=_user FOR UPDATE;
 IF coalesce(old.revision,0)<>_revision THEN RAISE EXCEPTION 'Staff access changed; reopen before saving'; END IF;
 nextrow=jsonb_populate_record(NULL::public.booking_staff_access,_data);
 IF nextrow.staff_role NOT IN ('company_admin','standard') OR nextrow.access_level NOT IN ('head_office_manager','head_office_operator','location_manager','location_operator') OR nextrow.active IS NULL OR nextrow.deleted IS NULL THEN RAISE EXCEPTION 'Choose a valid staff role and access level'; END IF;
 IF nextrow.access_level IN ('location_manager','location_operator') AND nextrow.location_id IS NULL AND nextrow.staff_role<>'company_admin' THEN RAISE EXCEPTION 'Choose the assigned location'; END IF;
 IF length(trim(coalesce(nextrow.first_name,''))) NOT BETWEEN 1 AND 80 OR length(trim(coalesce(nextrow.last_name,''))) NOT BETWEEN 1 AND 80 OR length(nextrow.username)>80 OR length(nextrow.title)>120 OR length(nextrow.phone)>30 OR length(nextrow.notes)>4000 OR nextrow.email IS NULL OR length(nextrow.email)>254 OR nextrow.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR jsonb_typeof(nextrow.permissions) IS DISTINCT FROM 'object' OR jsonb_typeof(nextrow.menus) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Check staff details'; END IF;
 FOR k IN SELECT jsonb_object_keys(nextrow.permissions) LOOP
 IF k NOT IN ('view_bookings','new_bookings','edit_bookings','change_rates','change_fees','view_financials','view_cards','charge_cards','refund_payments','documents','booking_sheet','view_sales') OR jsonb_typeof(nextrow.permissions->k)<>'boolean' THEN RAISE EXCEPTION 'Invalid permission'; END IF;
 END LOOP;
 FOR k IN SELECT jsonb_object_keys(nextrow.menus) LOOP
 IF k NOT IN ('overview','reservations','daily-activity','reports','vehicles','vehicle-status','compliance','system-setup','system-parameters','company','locations','category-types','categories','agencies','extras','staff') OR jsonb_typeof(nextrow.menus->k)<>'boolean' THEN RAISE EXCEPTION 'Invalid menu access'; END IF;
 END LOOP;
 IF _actor=_user AND (NOT nextrow.active OR nextrow.deleted OR nextrow.staff_role<>'company_admin') THEN RAISE EXCEPTION 'You cannot remove your own administrator access'; END IF;
 IF (nextrow.permissions->>'charge_cards'='true' OR nextrow.permissions->>'refund_payments'='true') AND (coalesce(nextrow.permissions->>'view_cards','false')<>'true' OR coalesce(nextrow.permissions->>'view_financials','false')<>'true') AND nextrow.staff_role<>'company_admin' THEN RAISE EXCEPTION 'Payments require card and financial access'; END IF;
 INSERT INTO public.booking_staff_access(user_id,first_name,last_name,username,title,email,phone,location_id,staff_role,access_level,permissions,menus,notes,active,deleted,revision)
 VALUES(_user,trim(nextrow.first_name),trim(nextrow.last_name),coalesce(nextrow.username,''),coalesce(nextrow.title,''),lower(trim(nextrow.email)),coalesce(nextrow.phone,''),nextrow.location_id,nextrow.staff_role,nextrow.access_level,nextrow.permissions,nextrow.menus,coalesce(nextrow.notes,''),nextrow.active,nextrow.deleted,_revision+1)
 ON CONFLICT(user_id) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,username=excluded.username,title=excluded.title,email=excluded.email,phone=excluded.phone,location_id=excluded.location_id,staff_role=excluded.staff_role,access_level=excluded.access_level,permissions=excluded.permissions,menus=excluded.menus,notes=excluded.notes,active=excluded.active,deleted=excluded.deleted,revision=excluded.revision;
 INSERT INTO public.booking_staff_history(staff_id,changed_by,action,detail) VALUES(_user,_actor,'access_saved',jsonb_build_object('before',to_jsonb(old),'after',(SELECT to_jsonb(s) FROM public.booking_staff_access s WHERE user_id=_user)));
 RETURN _revision+1;
END $$;
REVOKE ALL ON FUNCTION public.booking_staff_save(uuid,uuid,integer,jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_staff_save(uuid,uuid,integer,jsonb) TO service_role;
-- Extend existing atomic operations without duplicating their allocation or payment logic.
DO $$ DECLARE def text; original text; BEGIN
 SELECT pg_get_functiondef('public.booking_reservation_save(uuid,jsonb)'::regprocedure) INTO def;
 original=def;
 def=replace(def,'NOT (public.has_role(auth.uid(),''admin'') OR public.has_role(auth.uid(),''moderator''))','NOT (public.booking_staff_permission(auth.uid(),''new_bookings'') AND public.booking_staff_menu(auth.uid(),''reservations''))');
 def=replace(def,'r=jsonb_populate_record(NULL::public.booking_reservations,_data);','IF _id IS NOT NULL AND NOT public.booking_staff_booking(auth.uid(),_id,''edit_bookings'') THEN RAISE EXCEPTION ''Booking access denied'' USING ERRCODE=''42501''; END IF; r=jsonb_populate_record(NULL::public.booking_reservations,_data);');
 def=replace(def,'IF FOUND THEN\n   IF old.customer_last_name','IF FOUND THEN\n   IF old.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION ''Request belongs to another staff member'' USING ERRCODE=''42501''; END IF;\n   IF old.customer_last_name');
 IF def=original THEN RAISE EXCEPTION 'Draft save guard did not match'; END IF; EXECUTE def;
 SELECT pg_get_functiondef('public.booking_reservation_save_pricing(uuid,integer,jsonb)'::regprocedure) INTO def;
 def=replace(def,'NOT (public.has_role(auth.uid(),''admin'') OR public.has_role(auth.uid(),''moderator''))','NOT public.booking_staff_booking(auth.uid(),_id,''change_fees'')'); EXECUTE def;
 SELECT pg_get_functiondef('public.booking_maintenance_save(uuid,integer,jsonb,uuid)'::regprocedure) INTO def;
 def=replace(def,'NOT (public.has_role(_staff,''admin'') OR public.has_role(_staff,''moderator''))','NOT public.booking_staff_booking(_staff,_id,''edit_bookings'')');
 def=replace(def,'r=jsonb_populate_record(old,_data);','r=jsonb_populate_record(old,_data); IF NOT public.booking_staff_location(_staff,r.pickup_location_id) THEN RAISE EXCEPTION ''Pickup location is outside your access'' USING ERRCODE=''42501''; END IF; IF old.form_data->''pricing_selection'' IS DISTINCT FROM r.form_data->''pricing_selection'' AND NOT public.booking_staff_permission(_staff,''change_fees'') THEN RAISE EXCEPTION ''Fee changes are not permitted'' USING ERRCODE=''42501''; END IF; IF old.form_data#>''{pricing_selection,discount_id}'' IS DISTINCT FROM r.form_data#>''{pricing_selection,discount_id}'' AND NOT public.booking_staff_permission(_staff,''change_rates'') THEN RAISE EXCEPTION ''Rate changes are not permitted'' USING ERRCODE=''42501''; END IF;'); EXECUTE def;
 SELECT pg_get_functiondef('public.booking_agreement_save(uuid,integer,jsonb,text,text,uuid)'::regprocedure) INTO def;
 def=replace(def,'NOT (public.has_role(_staff,''admin'') OR public.has_role(_staff,''moderator''))','NOT (public.booking_staff_booking(_staff,_id,''documents'') AND public.booking_staff_permission(_staff,''view_financials''))'); EXECUTE def;
 SELECT pg_get_functiondef('public.booking_claim_payment_operation(uuid,uuid,uuid,uuid,text,uuid,uuid,numeric,text,text,uuid)'::regprocedure) INTO def;
 def=replace(def,'scope=COALESCE(_reservation,_booking,_interim)::text;','IF _kind IN (''charge'',''refund'') AND NOT public.booking_staff_booking(_staff,_reservation,CASE WHEN _kind=''charge'' THEN ''charge_cards'' ELSE ''refund_payments'' END) THEN RAISE EXCEPTION ''Payment access denied'' USING ERRCODE=''42501''; END IF; scope=COALESCE(_reservation,_booking,_interim)::text;'); EXECUTE def;
END $$;