REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.booking_reservations,public.booking_reservation_history FROM authenticated;
REVOKE ALL ON SEQUENCE public.booking_reservation_seq FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.booking_reservations,public.booking_reservation_history TO authenticated;