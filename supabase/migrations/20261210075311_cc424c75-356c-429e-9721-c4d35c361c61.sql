DO $$ DECLARE b public.agent_brokers; p jsonb; base jsonb; BEGIN SELECT * INTO b FROM public.agent_brokers WHERE jb_test_enabled LIMIT 1;
base=jsonb_build_object('pickuplocationid',17,'dropofflocationid',17,'pickupdate','18/01/2027','dropoffdate','21/01/2027','pickuptime','10:00','dropofftime','10:00','vehiclecategorytypeid',1,'ageid',8,'vehiclecategoryid',59);
p=base||jsonb_build_object('method','step3');
PERFORM net.http_post(url:='https://jlwvqbrtdzwrcwelyylv.supabase.co/functions/v1/agent-api/agent/jb/booking/v3.2/?apikey='||b.api_key,headers:=jsonb_build_object('Content-Type','application/json','signature',upper(encode(extensions.hmac(convert_to(p::text,'UTF8'),convert_to(b.shared_secret,'UTF8'),'sha256'),'hex'))),body:=p,timeout_milliseconds:=60000);
END $$;