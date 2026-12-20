DO $do$
DECLARE def text; fixed text;
BEGIN
  def := pg_get_functiondef('public.booking_sync_live_desk()'::regprocedure);
  fixed := replace(def,
    $a$WHERE regexp_replace(lower(NEW.quote->>'category'),'[^a-z0-9]','','g')=regexp_replace(lower(NEW.quote->>'category'),'[^a-z0-9]','','g')$a$,
    $b$WHERE regexp_replace(lower(name),'[^a-z0-9]','','g')=regexp_replace(lower(NEW.quote->>'category'),'[^a-z0-9]','','g')$b$);
  IF fixed = def THEN RAISE EXCEPTION 'booking_sync_live_desk category lookup not found'; END IF;
  EXECUTE fixed;
END
$do$;