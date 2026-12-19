-- Optional migration to store trip direction in a dedicated column.
-- Note: The backend works with or without this migration, but running it
-- keeps direction cleanly indexed in Supabase.
ALTER TABLE active_trips
  ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'OUTBOUND';

ALTER TABLE active_trips
  DROP CONSTRAINT IF EXISTS active_trips_direction_check;

ALTER TABLE active_trips
  ADD CONSTRAINT active_trips_direction_check
  CHECK (direction IN ('OUTBOUND', 'INBOUND'));
