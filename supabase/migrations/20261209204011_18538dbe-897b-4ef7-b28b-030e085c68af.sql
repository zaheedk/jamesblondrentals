CREATE TABLE public.agent_api_samples (
  method text PRIMARY KEY,
  request jsonb,
  response jsonb,
  captured_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.agent_api_samples TO service_role;
GRANT SELECT ON public.agent_api_samples TO authenticated;
ALTER TABLE public.agent_api_samples ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read broker API samples" ON public.agent_api_samples FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));