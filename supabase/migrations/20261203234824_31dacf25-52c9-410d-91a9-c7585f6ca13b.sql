CREATE OR REPLACE FUNCTION public.interim_rcm_booking_save(_request_id uuid, _vehicle text, _reference text, _pickup_branch text, _dropoff_branch text, _start timestamp with time zone, _end timestamp with time zone, _note text, _customer_name text, _customer_email text, _customer_phone text, _id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  o public.interim_occupancies;
  duplicate public.interim_occupancies;
  existing public.interim_occupancies;
  _skip_customer boolean := false;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
  _reference := trim(_reference);
  _note := left(COALESCE(_note, ''), 2000);
  _customer_name := trim(COALESCE(_customer_name, ''));
  _customer_email := lower(trim(COALESCE(_customer_email, '')));
  _customer_phone := trim(COALESCE(_customer_phone, ''));

  IF _request_id IS NULL THEN
    RAISE EXCEPTION 'Request identifier is required';
  END IF;
  IF _reference !~ '^[A-Za-z0-9][A-Za-z0-9/_-]{0,59}$' THEN
    RAISE EXCEPTION 'Enter a valid RCM booking reference';
  END IF;
  IF _start IS NULL OR _end IS NULL OR _end <= _start OR _end > _start + interval '366 days' THEN
    RAISE EXCEPTION 'Enter a valid pickup and return date';
  END IF;
  IF _pickup_branch NOT IN ('AKL','AAP','WLG','WLGAP','CHC','CAP','HML')
    OR _dropoff_branch NOT IN ('AKL','AAP','WLG','WLGAP','CHC','CAP','HML') THEN
    RAISE EXCEPTION 'Choose a supported pickup and return branch';
  END IF;
  IF _id IS NOT NULL THEN
    SELECT * INTO existing FROM public.interim_occupancies WHERE id = _id;
    _skip_customer := FOUND AND existing.customer_name = '' AND existing.customer_email = ''
      AND _customer_name = '' AND _customer_email = '' AND _customer_phone = '';
  END IF;
  IF NOT _skip_customer AND (length(_customer_name) < 2 OR length(_customer_name) > 120) THEN
    RAISE EXCEPTION 'Enter the customer name';
  END IF;
  IF NOT _skip_customer AND (length(_customer_email) > 254 OR _customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN
    RAISE EXCEPTION 'Enter a valid customer email';
  END IF;
  IF NOT _skip_customer AND _customer_phone !~ '^\+?[0-9 ()-]{8,25}$' THEN
    RAISE EXCEPTION 'Enter a valid customer phone number';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.interim_vehicles WHERE id = _vehicle) THEN
    RAISE EXCEPTION 'Vehicle not found';
  END IF;

  IF _id IS NULL THEN
    SELECT * INTO o FROM public.interim_occupancies
      WHERE source_key = 'rcm-manual:' || _request_id::text;
    IF FOUND THEN
      IF o.vehicle_id <> _vehicle OR o.booking_reference <> _reference
        OR o.pickup_branch <> _pickup_branch OR o.dropoff_branch <> _dropoff_branch
        OR o.starts_at <> _start OR o.ends_at <> _end
        OR o.customer_name <> _customer_name OR o.customer_email <> _customer_email
        OR o.customer_phone <> _customer_phone THEN
        RAISE EXCEPTION 'Request identifier does not match the saved RCM booking';
      END IF;
      RETURN to_jsonb(o);
    END IF;

    SELECT * INTO duplicate FROM public.interim_occupancies
      WHERE kind = 'rcm_manual' AND active AND vehicle_id = _vehicle
        AND booking_reference = _reference;
    IF FOUND THEN
      IF duplicate.pickup_branch = _pickup_branch AND duplicate.dropoff_branch = _dropoff_branch
        AND duplicate.starts_at = _start AND duplicate.ends_at = _end
        AND duplicate.customer_name = _customer_name AND duplicate.customer_email = _customer_email
        AND duplicate.customer_phone = _customer_phone THEN
        RETURN to_jsonb(duplicate);
      END IF;
      RAISE EXCEPTION 'This RCM reference is already recorded for the vehicle';
    END IF;
  ELSE
    SELECT * INTO o FROM public.interim_occupancies
      WHERE id = _id AND kind IN ('rcm_manual','imported') AND active FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Staff-entered RCM booking not found';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.interim_occupancies other
    WHERE other.vehicle_id = _vehicle AND other.active
      AND other.id IS DISTINCT FROM _id
      AND other.starts_at < _end + interval '2 hours'
      AND other.ends_at > _start - interval '2 hours'
  ) THEN
    RAISE EXCEPTION 'This vehicle already has a booking or turnaround hold overlapping these dates';
  END IF;

  IF _id IS NULL THEN
    INSERT INTO public.interim_occupancies (
      source_key, vehicle_id, starts_at, ends_at, pickup_branch, dropoff_branch,
      kind, active, booking_reference, staff_note, customer_name, customer_email, customer_phone
    ) VALUES (
      'rcm-manual:' || _request_id::text, _vehicle, _start, _end,
      _pickup_branch, _dropoff_branch, 'rcm_manual', true, _reference, _note,
      _customer_name, _customer_email, _customer_phone
    ) RETURNING * INTO o;
  ELSE
    UPDATE public.interim_occupancies SET
      kind = 'rcm_manual',
      vehicle_id = _vehicle,
      starts_at = _start,
      ends_at = _end,
      pickup_branch = _pickup_branch,
      dropoff_branch = _dropoff_branch,
      booking_reference = _reference,
      staff_note = _note,
      customer_name = _customer_name,
      customer_email = _customer_email,
      customer_phone = _customer_phone
    WHERE id = _id
    RETURNING * INTO o;
  END IF;

  RETURN to_jsonb(o);
END;
$function$;
CREATE OR REPLACE FUNCTION public.interim_rcm_booking_cancel(_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('interim-allocation'));
  UPDATE public.interim_occupancies SET active = false
    WHERE id = _id AND kind IN ('rcm_manual','imported') AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active RCM booking not found'; END IF;
END;
$function$;