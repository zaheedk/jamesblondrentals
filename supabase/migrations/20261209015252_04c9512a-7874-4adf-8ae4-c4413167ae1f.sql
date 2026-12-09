DROP FUNCTION public.booking_payment_methods_list(uuid);
ALTER TABLE public.booking_payment_methods DROP COLUMN provider_customer_id, DROP COLUMN provider_session_id, DROP COLUMN provider_consent_id, DROP COLUMN provider_reference;
GRANT SELECT ON public.booking_payment_methods TO authenticated;
CREATE POLICY "Office staff view masked booking cards" ON public.booking_payment_methods FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'));
CREATE TABLE public.booking_payment_method_secrets (
  payment_method_id uuid PRIMARY KEY REFERENCES public.booking_payment_methods(id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_customer_id text,
  provider_session_id text,
  provider_consent_id text,
  provider_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_payment_method_secrets_provider CHECK (provider IN ('windcave','airwallex'))
);
GRANT ALL ON public.booking_payment_method_secrets TO service_role;
ALTER TABLE public.booking_payment_method_secrets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Payment provider tokens are server only" ON public.booking_payment_method_secrets FOR ALL TO authenticated USING (false) WITH CHECK (false);
CREATE UNIQUE INDEX booking_payment_method_secrets_session_unique ON public.booking_payment_method_secrets(provider, provider_session_id) WHERE provider_session_id IS NOT NULL;
CREATE UNIQUE INDEX booking_payment_method_secrets_consent_unique ON public.booking_payment_method_secrets(provider, provider_consent_id) WHERE provider_consent_id IS NOT NULL;
CREATE TRIGGER update_booking_payment_method_secrets_updated_at BEFORE UPDATE ON public.booking_payment_method_secrets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.booking_payment_methods ADD CONSTRAINT booking_payment_methods_active_verified CHECK (status <> 'active' OR verified_at IS NOT NULL);