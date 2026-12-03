ALTER TABLE public.interim_reservations
  ADD COLUMN staff_email_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN staff_email_id text,
  ADD COLUMN staff_email_sent_at timestamptz,
  ADD COLUMN staff_email_first_attempt_at timestamptz,
  ADD COLUMN staff_email_attempted_at timestamptz,
  ADD COLUMN staff_email_error text;
ALTER TABLE public.interim_reservations ALTER COLUMN reference SET DEFAULT ('JB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)));
COMMENT ON COLUMN public.interim_reservations.staff_email_status IS 'pending/sending/sent/failed/manual_review; sent means email provider accepted, not confirmed inbox delivery';