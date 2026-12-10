INSERT INTO public.agent_brokers (name, rcm_credential_ref, api_key, shared_secret, api_backend, active)
SELECT 'Economy Car Rentals', 'ECR', 'env:ECR_JB_API_KEY', 'env:ECR_JB_SHARED_SECRET', 'jb', true
WHERE NOT EXISTS (SELECT 1 FROM public.agent_brokers WHERE upper(rcm_credential_ref) = 'ECR');