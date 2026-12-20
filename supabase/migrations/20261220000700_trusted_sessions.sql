-- =====================================================================
-- Treat direct database-owner sessions (Supabase SQL editor, psql as
-- postgres, migrations) like the service role, so the owner can bootstrap
-- the first super admin with SQL.
--
-- session_user is the role that opened the connection. Unlike current_user,
-- it does NOT change inside SECURITY DEFINER functions, so API requests
-- (which connect as "authenticator") can never match this.
-- =====================================================================
create or replace function public.is_service_role()
returns boolean language sql stable as $$
  select coalesce(auth.role(), '') = 'service_role'
      or session_user in ('postgres', 'supabase_admin')
$$;
