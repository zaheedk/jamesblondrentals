DO $$ DECLARE definition text; old text; replacement text; BEGIN
 definition=pg_get_functiondef('public.broker_booking_save(uuid,text,text,jsonb,jsonb,text[],text,timestamptz,timestamptz,text,text,text,integer,numeric)'::regprocedure);
 old=$old$INSERT INTO public.booking_reservations(reservation_no,status,pickup_location_id,return_location_id,pickup_at,return_at,category_id,customer_first_name,customer_last_name,customer_email,customer_phone,driver_age,agent_name,agent_reference,source,request_id,pricing_status,form_data)
VALUES(_branch||'-'||live.booking_number,'reservation',location,location,_start,_end,category,first_name,last_name,_email,_phone,_age,broker.name,_reference,'agent_api',req,'broker_actual',jsonb_build_object('broker_quote',_quote,'broker_collected_amount',_collected)) RETURNING id INTO desk;$old$;
 replacement=$new$UPDATE public.booking_reservations SET customer_first_name=first_name,customer_last_name=last_name,agent_name=broker.name,agent_reference=_reference,source='agent_api',request_id=req,pricing_status='broker_actual' WHERE interim_id=live.id RETURNING id INTO desk;
IF desk IS NULL THEN RAISE EXCEPTION 'Booking maintenance record could not be linked'; END IF;$new$;
 IF strpos(definition,old)=0 THEN RAISE EXCEPTION 'Broker save definition changed'; END IF;
 EXECUTE replace(definition,old,replacement);
END $$;