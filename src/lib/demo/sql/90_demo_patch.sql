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

-- ---------------------------------------------------------------------
-- The same demo data on every server
-- A hosted demo can run on several servers, each with its own copy of this
-- database, and any request can reach any of them. So the ids, booking
-- references and pass codes made while seeding must match everywhere.
-- Outside seeding (app.demo_seeding is off) everything is random as usual.
-- ---------------------------------------------------------------------
create schema demo;
create table demo.counters (name text primary key, n int not null);

/** A valid (version 4 shaped) uuid that depends only on the text. */
create function demo.fixed_id(p_key text) returns uuid language sql immutable as $$
  select (substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-4' || substr(h, 14, 3) || '-8' || substr(h, 18, 3) || '-' || substr(h, 21, 12))::uuid
  from (select md5(p_key) as h) x
$$;

create function demo.seeding() returns boolean language sql stable as $$
  select coalesce(current_setting('app.demo_seeding', true), '') = 'on'
$$;

/** Column default: numbered per table while seeding, random afterwards. */
create function demo.next_id(p_table text) returns uuid
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare v int;
begin
  if not demo.seeding() then return gen_random_uuid(); end if;
  insert into demo.counters as c (name, n) values (p_table, 1)
    on conflict (name) do update set n = c.n + 1 returning c.n into v;
  return demo.fixed_id(p_table || ':' || v);
end $$;

grant usage on schema demo to anon, authenticated, service_role;
grant execute on all functions in schema demo to anon, authenticated, service_role;

do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'id' and c.column_default = 'gen_random_uuid()'
  loop
    execute format('alter table public.%I alter column id set default demo.next_id(%L)', t, t);
  end loop;
end $$;

alter table public.bookings alter column pass_token
  set default replace(demo.next_id('pass_a')::text, '-', '') || replace(demo.next_id('pass_b')::text, '-', '');

-- Content that comes from the migrations rather than supabase/seed.sql.
update public.destinations set id = demo.fixed_id('destinations:' || slug);
update public.sightseeing_routes set id = demo.fixed_id('sightseeing_routes:' || slug);
update public.whatsapp_templates set id = demo.fixed_id('whatsapp_templates:' || key);

-- The seeder names the reference each demo booking gets.
alter function public.generate_booking_reference() rename to generate_random_booking_reference;
create function public.generate_booking_reference()
returns text language plpgsql volatile set search_path = public, extensions as $$
begin
  if demo.seeding() then return current_setting('app.demo_reference'); end if;
  return public.generate_random_booking_reference();
end $$;
