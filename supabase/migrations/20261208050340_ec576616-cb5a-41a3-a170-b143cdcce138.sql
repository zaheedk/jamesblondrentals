CREATE SEQUENCE public.booking_reservation_display_seq START WITH 4000 MINVALUE 4000 MAXVALUE 99999 NO CYCLE;
REVOKE ALL ON SEQUENCE public.booking_reservation_display_seq FROM PUBLIC, anon, authenticated;
GRANT ALL ON SEQUENCE public.booking_reservation_display_seq TO service_role;
CREATE FUNCTION public.booking_format_reservation_number(_prefix text, _number bigint) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
BEGIN
 IF _prefix IS NULL OR trim(_prefix) !~ '^[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'Configure a valid location reservation prefix'; END IF;
 IF _number IS NULL OR _number < 4000 OR _number > 99999 THEN RAISE EXCEPTION 'Reservation number must be between 4000 and 99999'; END IF;
 RETURN upper(trim(_prefix)) || '-' || lpad(_number::text,5,'0');
END; $$;
REVOKE ALL ON FUNCTION public.booking_format_reservation_number(text,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_format_reservation_number(text,bigint) TO service_role;
CREATE FUNCTION public.booking_next_reservation_number(_location uuid) RETURNS text LANGUAGE plpgsql SET search_path=public AS $$
DECLARE p text; result text;
BEGIN
 SELECT COALESCE(NULLIF(trim(s.reservation_prefix),''),b.code) INTO p FROM public.branches b LEFT JOIN public.booking_location_settings s ON s.location_id=b.id WHERE b.id=_location;
 IF p IS NULL OR trim(p) !~ '^[A-Za-z0-9]+$' THEN RAISE EXCEPTION 'Configure a valid location reservation prefix'; END IF;
 LOOP
  result=public.booking_format_reservation_number(p,nextval('public.booking_reservation_display_seq'));
  EXIT WHEN NOT EXISTS(SELECT 1 FROM public.booking_reservations WHERE reservation_no=result);
 END LOOP;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.booking_next_reservation_number(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_next_reservation_number(uuid) TO service_role;
DO $patch$
DECLARE definition text; old_expression text := '''D-''||COALESCE(prefix,'''')||nextval(''public.booking_reservation_seq'')::text';
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('booking-reservation-allocation'));
 definition=pg_get_functiondef('public.booking_reservation_save(uuid,jsonb)'::regprocedure);
 IF strpos(definition,old_expression)=0 THEN RAISE EXCEPTION 'Reservation save numbering expression changed; migration stopped safely'; END IF;
 EXECUTE replace(definition,old_expression,'public.booking_next_reservation_number(r.pickup_location_id)');
END; $patch$;
REVOKE ALL ON FUNCTION public.booking_reservation_save(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_reservation_save(uuid,jsonb) TO authenticated;
COMMENT ON SEQUENCE public.booking_reservation_display_seq IS 'Customer-facing local reservation series, 04000–99999; separate from UUID identity and legacy numbering.';