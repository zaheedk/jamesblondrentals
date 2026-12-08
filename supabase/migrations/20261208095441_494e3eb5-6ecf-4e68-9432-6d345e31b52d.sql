CREATE OR REPLACE FUNCTION public.booking_reservation_save_pricing(_id uuid, _revision integer, _selection jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old public.booking_reservations; nextform jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501'; END IF;
  IF _selection IS NULL OR jsonb_typeof(_selection) <> 'object' THEN RAISE EXCEPTION 'Choose the fees to save'; END IF;
  SELECT * INTO old FROM public.booking_reservations WHERE id=_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not found'; END IF;
  IF old.source NOT LIKE 'rcm-import-%' THEN RAISE EXCEPTION 'Use the booking Submit button for this booking'; END IF;
  IF old.status = 'cancelled' THEN RAISE EXCEPTION 'Cancelled bookings cannot be changed'; END IF;
  IF old.revision <> _revision THEN RAISE EXCEPTION 'This booking changed since you opened it; refresh and try again'; END IF;
  nextform := jsonb_set(COALESCE(old.form_data,'{}'::jsonb), '{pricing_selection}', _selection, true);
  PERFORM public.booking_validate_reservation_json(nextform, old.additional_drivers);
  UPDATE public.booking_reservations SET form_data = nextform, revision = revision + 1, updated_at = now() WHERE id = _id;
  INSERT INTO public.booking_reservation_history(reservation_id, changed_by, action, detail)
  VALUES (_id, auth.uid(), 'pricing_selection', jsonb_build_object('before', old.form_data->'pricing_selection', 'after', _selection));
  RETURN old.revision + 1;
END $$;
REVOKE EXECUTE ON FUNCTION public.booking_reservation_save_pricing(uuid, integer, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_reservation_save_pricing(uuid, integer, jsonb) TO authenticated, service_role;