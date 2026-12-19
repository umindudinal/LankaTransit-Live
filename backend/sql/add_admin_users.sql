-- Admin Users table for Email + Password authentication
-- Run in Supabase SQL Editor (also appended to run_all_updates.sql).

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

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_users TO anon, authenticated, service_role;
ALTER TABLE public.admin_users DISABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
