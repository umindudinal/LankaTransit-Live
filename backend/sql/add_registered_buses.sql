-- Driver Bus Registration & Verified Shift Support
-- Run in Supabase SQL Editor (also included in run_all_updates.sql).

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

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.registered_buses TO anon, authenticated, service_role;
ALTER TABLE public.registered_buses DISABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
