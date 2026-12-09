DO $$
DECLARE f text; def text; n int;
BEGIN
 FOREACH f IN ARRAY ARRAY['public.booking_apply_windcave_operation(uuid,text,numeric,boolean,text)'] LOOP
  def := pg_get_functiondef(f::regprocedure);
  n := length(def);
  def := replace(def, $r$COALESCE((r.quote#>>'{selected_insurance,total}')::numeric,0))$r$, $r$COALESCE((r.quote#>>'{selected_insurance,total}')::numeric,0)+COALESCE((r.quote->>'extras_total')::numeric,0)+COALESCE((r.quote->>'after_hours_total')::numeric,0))$r$);
  def := replace(def, $r$(r.quote->'selected_insurance'->>'total')::numeric)$r$, $r$(r.quote->'selected_insurance'->>'total')::numeric+COALESCE((r.quote->>'extras_total')::numeric,0)+COALESCE((r.quote->>'after_hours_total')::numeric,0))$r$);
  IF length(def) = n THEN RAISE EXCEPTION 'total expression not found in %', f; END IF;
  EXECUTE def;
 END LOOP;
END $$;