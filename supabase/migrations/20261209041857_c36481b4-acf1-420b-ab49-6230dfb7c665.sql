CREATE TABLE public.booking_card_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES public.booking_reservations(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  sent_to text NOT NULL,
  created_by uuid NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.booking_card_links TO authenticated;
GRANT ALL ON public.booking_card_links TO service_role;
ALTER TABLE public.booking_card_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view card links" ON public.booking_card_links FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));
CREATE INDEX booking_card_links_reservation_idx ON public.booking_card_links(reservation_id);
ALTER TABLE public.booking_payment_methods ADD COLUMN card_link_id uuid REFERENCES public.booking_card_links(id) ON DELETE SET NULL;