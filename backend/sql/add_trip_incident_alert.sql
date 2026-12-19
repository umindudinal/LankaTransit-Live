-- Optional migration to store live Heavy Traffic / Breakdown incident alerts
-- on active_trips. The backend also works without this migration via fallback tags.
ALTER TABLE active_trips
  ADD COLUMN IF NOT EXISTS incident_type text,
  ADD COLUMN IF NOT EXISTS incident_reported_at timestamptz;

ALTER TABLE active_trips
  DROP CONSTRAINT IF EXISTS active_trips_incident_type_check;

ALTER TABLE active_trips
  ADD CONSTRAINT active_trips_incident_type_check
  CHECK (incident_type IS NULL OR incident_type IN ('HEAVY_TRAFFIC', 'BREAKDOWN'));
