CREATE TABLE public.booking_staff_login_limits (key text PRIMARY KEY, window_started timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.booking_staff_login_limits TO service_role;
ALTER TABLE public.booking_staff_login_limits ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.booking_staff_login_allow(_key text, _limit integer) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE n integer;
BEGIN
 IF _key !~ '^(ip|username):[a-f0-9]{64}$' OR _limit NOT IN (10,40) THEN RETURN false; END IF;
 INSERT INTO public.booking_staff_login_limits AS l(key,window_started,attempts,updated_at) VALUES (_key,now(),1,now())
 ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN l.window_started < now()-interval '15 minutes' THEN 1 ELSE least(l.attempts+1,1000) END, window_started=CASE WHEN l.window_started < now()-interval '15 minutes' THEN now() ELSE l.window_started END, updated_at=now() RETURNING attempts INTO n;
 RETURN n <= _limit;
END $$;
REVOKE ALL ON FUNCTION public.booking_staff_login_allow(text,integer) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_staff_login_allow(text,integer) TO service_role;