CREATE TABLE public.rcm_quote_access (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), token_hash text NOT NULL UNIQUE, reservation_ref text NOT NULL, email text NOT NULL, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.rcm_quote_access TO service_role;
ALTER TABLE public.rcm_quote_access ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER rcm_quote_access_touch BEFORE UPDATE ON public.rcm_quote_access FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TABLE public.rcm_quote_request_limits (key_hash text PRIMARY KEY, window_start timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.rcm_quote_request_limits TO service_role;
ALTER TABLE public.rcm_quote_request_limits ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER rcm_quote_request_limits_touch BEFORE UPDATE ON public.rcm_quote_request_limits FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE FUNCTION public.rcm_quote_allow_request(_key text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE count integer;
BEGIN
 IF _key !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid request key'; END IF;
 INSERT INTO public.rcm_quote_request_limits(key_hash) VALUES(_key)
 ON CONFLICT(key_hash) DO UPDATE SET attempts=CASE WHEN rcm_quote_request_limits.window_start<now()-interval '1 hour' THEN 1 ELSE rcm_quote_request_limits.attempts+1 END,window_start=CASE WHEN rcm_quote_request_limits.window_start<now()-interval '1 hour' THEN now() ELSE rcm_quote_request_limits.window_start END RETURNING attempts INTO count;
 RETURN count<=3;
END $$;
REVOKE ALL ON FUNCTION public.rcm_quote_allow_request(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rcm_quote_allow_request(text) TO service_role;