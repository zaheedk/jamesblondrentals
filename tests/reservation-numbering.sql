-- Read-only database regression checks; failures raise division-by-zero.
SELECT 1 / CASE WHEN public.booking_format_reservation_number('AKL',4000) = 'AKL-04000' THEN 1 ELSE 0 END AS first_number;
SELECT 1 / CASE WHEN public.booking_format_reservation_number('AKL',4001) = 'AKL-04001' THEN 1 ELSE 0 END AS next_number;
SELECT 1 / CASE WHEN public.booking_format_reservation_number('WLG',4000) = 'WLG-04000' THEN 1 ELSE 0 END AS location_prefix;
SELECT 1 / CASE WHEN public.booking_format_reservation_number('AKL',99999) = 'AKL-99999' THEN 1 ELSE 0 END AS five_digit_upper_limit;
SELECT 1 / CASE WHEN NOT has_sequence_privilege('authenticated','public.booking_reservation_display_seq','USAGE') AND NOT has_function_privilege('anon','public.booking_reservation_save(uuid,jsonb)','EXECUTE') THEN 1 ELSE 0 END AS staff_save_only;
SELECT 1 / CASE WHEN pg_get_functiondef('public.booking_reservation_save(uuid,jsonb)'::regprocedure) LIKE '%public.booking_next_reservation_number(r.pickup_location_id)%' THEN 1 ELSE 0 END AS save_uses_new_series;