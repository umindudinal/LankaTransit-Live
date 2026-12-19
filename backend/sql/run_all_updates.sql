-- Unified idempotent migration for LankaTransit (safe to run multiple times)
-- Upgrades your base Supabase schema to support all latest features:
-- 1) OSRM road_geometry cache on routes
-- 2) Two-way direction, Bus Type, and Traffic/Breakdown alerts on active_trips
-- 3) Serverless trip_pings table + Realtime publication

-- 1. Routes: road_geometry JSONB cache
ALTER TABLE public.routes
  ADD COLUMN IF NOT EXISTS road_geometry jsonb;

-- 2. Active Trips: widen vehicle_identifier + add direction, bus_type, incident columns
ALTER TABLE public.active_trips
  ALTER COLUMN vehicle_identifier TYPE character varying(120);

ALTER TABLE public.active_trips
  ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'OUTBOUND',
  ADD COLUMN IF NOT EXISTS bus_type text NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN IF NOT EXISTS incident_type text,
  ADD COLUMN IF NOT EXISTS incident_reported_at timestamptz;

ALTER TABLE public.active_trips
  DROP CONSTRAINT IF EXISTS active_trips_direction_check;
ALTER TABLE public.active_trips
  ADD CONSTRAINT active_trips_direction_check
  CHECK (direction IN ('OUTBOUND', 'INBOUND'));

ALTER TABLE public.active_trips
  DROP CONSTRAINT IF EXISTS active_trips_bus_type_check;
ALTER TABLE public.active_trips
  ADD CONSTRAINT active_trips_bus_type_check
  CHECK (bus_type IN ('NORMAL', 'SEMI_LUXURY', 'AC', 'EXPRESS'));

ALTER TABLE public.active_trips
  DROP CONSTRAINT IF EXISTS active_trips_incident_type_check;
ALTER TABLE public.active_trips
  ADD CONSTRAINT active_trips_incident_type_check
  CHECK (incident_type IS NULL OR incident_type IN ('HEAVY_TRAFFIC', 'BREAKDOWN'));

CREATE INDEX IF NOT EXISTS idx_active_trips_status_route
  ON public.active_trips (status, route_id);

CREATE INDEX IF NOT EXISTS idx_crowd_votes_trip_session_time
  ON public.crowd_votes (trip_id, user_session_id, voted_at DESC);

-- 3. Serverless trip_pings table
CREATE TABLE IF NOT EXISTS public.trip_pings (
  trip_id uuid NOT NULL REFERENCES public.active_trips(id) ON DELETE CASCADE,
  session_id text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  speed double precision NOT NULL DEFAULT 0,
  pinged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (trip_id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_trip_pings_trip_time
  ON public.trip_pings (trip_id, pinged_at DESC);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.trip_pings TO anon, authenticated, service_role;
ALTER TABLE public.trip_pings DISABLE ROW LEVEL SECURITY;

-- 4. Driver Bus Registration & Verified Trips
CREATE TABLE IF NOT EXISTS public.registered_buses (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  vehicle_identifier character varying(50) NOT NULL,
  route_id uuid NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  bus_type text NOT NULL DEFAULT 'NORMAL',
  driver_name text NOT NULL,
  contact_phone character varying(20) NOT NULL,
  pin_hash text NOT NULL,
  is_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT registered_buses_pkey PRIMARY KEY (id),
  CONSTRAINT registered_buses_vehicle_identifier_key UNIQUE (vehicle_identifier),
  CONSTRAINT registered_buses_bus_type_check CHECK (
    bus_type IN ('NORMAL', 'SEMI_LUXURY', 'AC', 'EXPRESS')
  )
);

CREATE INDEX IF NOT EXISTS idx_registered_buses_route
  ON public.registered_buses (route_id);

ALTER TABLE public.active_trips
  ADD COLUMN IF NOT EXISTS registered_bus_id uuid REFERENCES public.registered_buses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_driver_trip boolean NOT NULL DEFAULT false;

ALTER TABLE public.registered_buses
  ALTER COLUMN is_verified SET DEFAULT false;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.registered_buses TO anon, authenticated, service_role;
ALTER TABLE public.registered_buses DISABLE ROW LEVEL SECURITY;

-- 6. Admin Users (Email + Password auth with first-admin bootstrap)
CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  email character varying(255) NOT NULL,
  full_name text NOT NULL,
  password_hash text NOT NULL,
  role character varying(30) NOT NULL DEFAULT 'ADMIN',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_users_pkey PRIMARY KEY (id),
  CONSTRAINT admin_users_email_key UNIQUE (email)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_users TO anon, authenticated, service_role;
ALTER TABLE public.admin_users DISABLE ROW LEVEL SECURITY;

-- 5. Enable Supabase Realtime payloads on active_trips & registered_buses
ALTER TABLE public.active_trips REPLICA IDENTITY FULL;
ALTER TABLE public.registered_buses REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'active_trips'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.active_trips;
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'registered_buses'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.registered_buses;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
