UPDATE public.interim_vehicles
SET status = 'clear', reason = NULL
WHERE id IN ('NCW555', 'REM268')
  AND category = 'Standard Hybrid'
  AND branch = 'HML'
  AND status = 'blocked'
  AND reason = 'Currently hired: staff must record actual return';