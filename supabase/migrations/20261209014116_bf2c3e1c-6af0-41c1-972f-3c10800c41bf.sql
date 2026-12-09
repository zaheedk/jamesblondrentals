CREATE TABLE public.booking_payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES public.booking_reservations(id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_customer_id text,
  provider_session_id text,
  provider_consent_id text,
  provider_reference text,
  status text NOT NULL DEFAULT 'pending',
  card_brand text,
  card_last4 text,
  card_expiry_month integer,
  card_expiry_year integer,
  failure_reason text,
  consent_confirmed_at timestamptz NOT NULL,
  verified_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_payment_methods_provider CHECK (provider IN ('windcave','airwallex')),
  CONSTRAINT booking_payment_methods_status CHECK (status IN ('pending','active','failed','cancelled','replaced')),
  CONSTRAINT booking_payment_methods_card_last4 CHECK (card_last4 IS NULL OR card_last4 ~ '^[0-9]{4}$'),
  CONSTRAINT booking_payment_methods_expiry_month CHECK (card_expiry_month IS NULL OR card_expiry_month BETWEEN 1 AND 12),
  CONSTRAINT booking_payment_methods_expiry_year CHECK (card_expiry_year IS NULL OR card_expiry_year BETWEEN 2000 AND 2200),
  CONSTRAINT booking_payment_methods_active_verified CHECK (status <> 'active' OR (verified_at IS NOT NULL AND provider_consent_id IS NOT NULL))
);
GRANT ALL ON public.booking_payment_methods TO service_role;
ALTER TABLE public.booking_payment_methods ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX booking_payment_methods_session_unique ON public.booking_payment_methods(provider, provider_session_id) WHERE provider_session_id IS NOT NULL;
CREATE UNIQUE INDEX booking_payment_methods_consent_unique ON public.booking_payment_methods(provider, provider_consent_id) WHERE provider_consent_id IS NOT NULL;
CREATE UNIQUE INDEX booking_payment_methods_one_active ON public.booking_payment_methods(reservation_id, provider) WHERE status = 'active';
CREATE INDEX booking_payment_methods_reservation_idx ON public.booking_payment_methods(reservation_id, created_at DESC);
CREATE TRIGGER update_booking_payment_methods_updated_at BEFORE UPDATE ON public.booking_payment_methods FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.booking_payment_methods_list(_reservation uuid)
RETURNS TABLE(id uuid, provider text, status text, card_brand text, card_last4 text, card_expiry_month integer, card_expiry_year integer, failure_reason text, created_at timestamptz, verified_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator')) THEN
    RAISE EXCEPTION 'Staff access required' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.booking_reservations r WHERE r.id=_reservation) THEN
    RAISE EXCEPTION 'Reservation not found';
  END IF;
  RETURN QUERY
    SELECT p.id,p.provider,p.status,p.card_brand,p.card_last4,p.card_expiry_month,p.card_expiry_year,p.failure_reason,p.created_at,p.verified_at
    FROM public.booking_payment_methods p
    WHERE p.reservation_id=_reservation
    ORDER BY p.created_at DESC;
END;
$function$;
REVOKE ALL ON FUNCTION public.booking_payment_methods_list(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_payment_methods_list(uuid) TO authenticated, service_role;