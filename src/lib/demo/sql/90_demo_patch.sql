-- =====================================================================
-- DEMO MODE ONLY, applied after the real migrations.
-- In PGlite every request shares one connection opened as "postgres", so
-- the "database owner session" rule from 0700 would trust every request.
-- Here only statements run without request claims (migrations and the demo
-- seeder) are trusted; app requests always carry claims.
-- =====================================================================
create or replace function public.is_service_role()
returns boolean language sql stable as $$
  select coalesce(auth.role(), '') = 'service_role'
      or coalesce(current_setting('request.jwt.claims', true), '') = ''
$$;
