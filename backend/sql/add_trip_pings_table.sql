-- Serverless Ping Storage + Supabase Realtime setup
-- Run in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS trip_pings (
  trip_id uuid NOT NULL REFERENCES active_trips(id) ON DELETE CASCADE,
  session_id text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  speed double precision NOT NULL DEFAULT 0,
  pinged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (trip_id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_trip_pings_trip_time
  ON trip_pings (trip_id, pinged_at DESC);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.trip_pings TO anon, authenticated, service_role;
ALTER TABLE public.trip_pings DISABLE ROW LEVEL SECURITY;

-- Ensure full row data & Realtime events are emitted for active_trips
ALTER TABLE active_trips REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'active_trips'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE active_trips;
  END IF;
END $$;
