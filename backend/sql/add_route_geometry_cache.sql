-- Cache OSRM road-aligned route polylines directly in Supabase
-- Run this in Supabase SQL Editor to enable persistent DB caching for route geometry.
ALTER TABLE routes
  ADD COLUMN IF NOT EXISTS road_geometry jsonb;
