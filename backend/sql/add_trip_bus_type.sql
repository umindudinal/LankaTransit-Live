-- Optional migration to store bus service tier (Normal / Semi-Luxury / AC / Express)
-- in a dedicated column on active_trips.
-- Note: The backend works with or without this migration via fallback tag encoding.
ALTER TABLE active_trips
  ADD COLUMN IF NOT EXISTS bus_type text NOT NULL DEFAULT 'NORMAL';

ALTER TABLE active_trips
  DROP CONSTRAINT IF EXISTS active_trips_bus_type_check;

ALTER TABLE active_trips
  ADD CONSTRAINT active_trips_bus_type_check
  CHECK (bus_type IN ('NORMAL', 'SEMI_LUXURY', 'AC', 'EXPRESS'));
