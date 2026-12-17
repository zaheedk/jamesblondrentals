CREATE TABLE public.broker_rcm_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id uuid NOT NULL REFERENCES public.agent_brokers(id) ON DELETE RESTRICT,
  agent_reference text NOT NULL CHECK (char_length(agent_reference) BETWEEN 1 AND 100),
  request_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','booked','unclear','cancelled')),
  rcm_reservationref text,
  rcm_reservationno text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  quote jsonb NOT NULL DEFAULT '{}'::jsonb,
  agent_collected_amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (broker_id, agent_reference)
);
CREATE INDEX broker_rcm_bookings_no_idx ON public.broker_rcm_bookings (broker_id, rcm_reservationno);
CREATE INDEX broker_rcm_bookings_ref_idx ON public.broker_rcm_bookings (broker_id, rcm_reservationref);
GRANT ALL ON public.broker_rcm_bookings TO service_role;
ALTER TABLE public.broker_rcm_bookings ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER update_broker_rcm_bookings_updated_at BEFORE UPDATE ON public.broker_rcm_bookings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();