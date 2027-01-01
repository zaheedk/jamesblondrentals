ALTER TABLE public.booking_vehicle_costs ADD COLUMN source_key text NOT NULL DEFAULT '';
ALTER TABLE public.booking_vehicle_costs ADD CONSTRAINT booking_vehicle_costs_source_key_length CHECK (char_length(source_key) <= 100);
CREATE UNIQUE INDEX booking_vehicle_costs_source_key_idx ON public.booking_vehicle_costs(source_key) WHERE source_key <> '';