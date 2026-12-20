-- =====================================================================
-- Gokarna Ride — authorisation helpers, triggers and booking engine RPCs
-- All state-changing booking operations run inside a single transaction
-- in the database, so availability checks and reservations are atomic.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Authorisation helpers
-- ---------------------------------------------------------------------
create or replace function public.role_rank(r public.app_role)
returns int language sql immutable as $$
  select case r when 'super_admin' then 100 when 'admin' then 50 when 'staff' then 10 else 0 end
$$;

create or replace function public.is_service_role()
returns boolean language sql stable as $$
  select coalesce(auth.role(), '') = 'service_role'
$$;

create or replace function public.current_app_role()
returns public.app_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.has_min_role(min_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_service_role()
      or coalesce(public.role_rank(public.current_app_role()) >= public.role_rank(min_role), false)
$$;

create or replace function public.has_permission(p text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_min_role('admin')
      or exists (
        select 1 from public.user_permissions up
        join public.profiles pr on pr.id = up.user_id
        where up.user_id = auth.uid() and up.permission = p and pr.is_active and pr.role = 'staff'
      )
$$;

create or replace function public.assert_min_role(min_role public.app_role)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_min_role(min_role) then
    raise exception 'FORBIDDEN' using errcode = '42501', hint = 'Requires role ' || min_role;
  end if;
end $$;

create or replace function public.can_access_booking(p_booking_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_min_role('admin')
      or (public.has_min_role('staff') and (
            public.has_permission('bookings.view_all')
         or exists (select 1 from public.bookings b where b.id = p_booking_id and b.assigned_staff_id = auth.uid())
         or exists (select 1 from public.delivery_tasks t where t.booking_id = p_booking_id and t.assigned_to = auth.uid())
      ))
$$;

create or replace function public.is_booking_owner(p_booking_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.bookings b join public.customers c on c.id = b.customer_id
    where b.id = p_booking_id and c.profile_id = auth.uid()
  )
$$;

create or replace function public.normalize_phone(raw text)
returns text language plpgsql immutable as $$
declare d text;
begin
  if raw is null then return null; end if;
  d := regexp_replace(raw, '\D', '', 'g');
  if length(d) = 10 then return '91' || d; end if;
  if length(d) = 11 and left(d, 1) = '0' then return '91' || substr(d, 2); end if;
  if length(d) between 11 and 15 then return d; end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Profiles: create on sign-up, protect role changes
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_role public.app_role := 'customer';
begin
  -- Only app_metadata (settable by the service role) may grant a staff role.
  if (new.raw_app_meta_data ->> 'role') in ('super_admin', 'admin', 'staff') then
    v_role := (new.raw_app_meta_data ->> 'role')::public.app_role;
  end if;
  insert into public.profiles (id, full_name, email, phone, role, is_dev_seed, must_change_password)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    new.raw_user_meta_data ->> 'phone',
    v_role,
    coalesce((new.raw_app_meta_data ->> 'dev_seed')::boolean, false),
    coalesce((new.raw_app_meta_data ->> 'must_change_password')::boolean, false)
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active
      or new.is_dev_seed is distinct from old.is_dev_seed)
     and not (public.is_service_role() or public.has_min_role('super_admin')) then
    raise exception 'FORBIDDEN: only a super admin can change roles or account status' using errcode = '42501';
  end if;
  if old.role = 'super_admin' and (new.role <> 'super_admin' or not new.is_active)
     and (select count(*) from public.profiles where role = 'super_admin' and is_active and id <> old.id) = 0 then
    raise exception 'LAST_SUPER_ADMIN: at least one active super admin is required';
  end if;
  return new;
end $$;

create trigger profiles_protect_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- ---------------------------------------------------------------------
-- Audit log trigger
-- ---------------------------------------------------------------------
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return new;
  end if;
  insert into public.audit_logs (actor_id, actor_role, action, entity, entity_id, old_data, new_data)
  values (
    auth.uid(),
    coalesce(public.current_app_role()::text, auth.role(), 'system'),
    lower(tg_op),
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id'),
    v_old,
    v_new
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'business_settings','vehicles','fleet_units','maintenance_blocks','pricing_rules','pricing_calendar',
    'pricing_overrides','coupons','delivery_zones','rental_extras','payments','security_deposits','refunds',
    'profiles','user_permissions','customers','whatsapp_templates','destinations','sightseeing_routes',
    'reviews','trust_points'
  ] loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Booking status history (every status change is logged automatically)
-- ---------------------------------------------------------------------
create or replace function public.log_booking_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_note text := coalesce(nullif(current_setting('app.status_note', true), ''), '');
begin
  if tg_op = 'INSERT' then
    insert into public.booking_status_history (booking_id, from_status, to_status, note, changed_by)
    values (new.id, null, new.status, v_note, auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.booking_status_history (booking_id, from_status, to_status, note, changed_by)
    values (new.id, old.status, new.status, v_note, auth.uid());
  end if;
  return new;
end $$;

create trigger bookings_status_history
  after insert or update of status on public.bookings
  for each row execute function public.log_booking_status();

create or replace function public._set_note(p_note text)
returns void language sql as $$
  select set_config('app.status_note', coalesce(p_note, ''), true);
$$;

-- ---------------------------------------------------------------------
-- References
-- ---------------------------------------------------------------------
create or replace function public.generate_booking_reference()
returns text language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  ref text;
  b bytea;
  i int;
begin
  loop
    b := gen_random_bytes(5);
    ref := 'GK' || to_char(now() at time zone 'Asia/Kolkata', 'YYMM') || '-';
    for i in 0..4 loop
      ref := ref || substr(alphabet, 1 + (get_byte(b, i) % length(alphabet)), 1);
    end loop;
    exit when not exists (select 1 from public.bookings where reference = ref);
  end loop;
  return ref;
end $$;

-- ---------------------------------------------------------------------
-- Availability
-- ---------------------------------------------------------------------
create or replace function public.turnaround_interval()
returns interval language sql stable security definer set search_path = public as $$
  select make_interval(mins => coalesce((select turnaround_minutes from public.business_settings where id = 1), 0))
$$;

-- Ledger entries that currently block a unit (expired holds no longer block).
create or replace function public.ledger_blocks(va public.vehicle_availability)
returns boolean language sql stable as $$
  select va.active and (va.kind <> 'hold' or va.expires_at is null or va.expires_at > now())
$$;

create or replace function public.get_available_units(
  p_vehicle_id uuid, p_start timestamptz, p_end timestamptz, p_exclude_booking uuid default null
) returns setof public.fleet_units
language sql stable security definer set search_path = public as $$
  select u.* from public.fleet_units u
  where u.vehicle_id = p_vehicle_id
    and u.archived_at is null
    and u.status not in ('inactive', 'maintenance')
    and not exists (
      select 1 from public.vehicle_availability va
      where va.unit_id = u.id
        and public.ledger_blocks(va)
        and (p_exclude_booking is null or va.booking_id is distinct from p_exclude_booking)
        and va.period && tstzrange(p_start, p_end + public.turnaround_interval(), '[)')
    )
  order by u.odometer_km asc, u.registration_number asc
$$;

create or replace function public.vehicle_availability_summary(p_start timestamptz, p_end timestamptz)
returns table (vehicle_id uuid, total_units int, available_units int)
language sql stable security definer set search_path = public as $$
  select v.id,
    (select count(*)::int from public.fleet_units u
       where u.vehicle_id = v.id and u.archived_at is null and u.status <> 'inactive'),
    (select count(*)::int from public.get_available_units(v.id, p_start, p_end))
  from public.vehicles v
  where v.archived_at is null
$$;

-- Live operational status of every unit (held/reserved are derived from the ledger).
create or replace view public.fleet_unit_live_status with (security_invoker = true) as
select
  u.id as unit_id,
  u.vehicle_id,
  case
    when u.status in ('inactive', 'maintenance', 'rented') then u.status
    when exists (select 1 from public.vehicle_availability va where va.unit_id = u.id and va.active
                 and va.kind = 'maintenance' and va.period @> now()) then 'maintenance'::public.unit_status
    when exists (select 1 from public.vehicle_availability va where va.unit_id = u.id and va.active
                 and va.kind = 'hold' and va.expires_at > now()) then 'held'::public.unit_status
    when exists (select 1 from public.vehicle_availability va where va.unit_id = u.id and va.active
                 and va.kind = 'reservation' and upper(va.period) > now()) then 'reserved'::public.unit_status
    else 'available'::public.unit_status
  end as live_status,
  (select min(lower(va.period)) from public.vehicle_availability va
     where va.unit_id = u.id and va.active and va.kind in ('hold', 'reservation') and lower(va.period) > now()) as next_booking_at
from public.fleet_units u
where u.archived_at is null;

-- Insert a ledger row, translating an exclusion violation into a business error.
create or replace function public._reserve_unit(
  p_unit_id uuid, p_booking_id uuid, p_kind public.ledger_kind, p_start timestamptz, p_end timestamptz,
  p_expires_at timestamptz default null, p_maintenance_id uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  begin
    insert into public.vehicle_availability (unit_id, booking_id, maintenance_block_id, kind, period, expires_at, created_by)
    values (p_unit_id, p_booking_id, p_maintenance_id, p_kind,
            tstzrange(p_start, p_end + public.turnaround_interval(), '[)'), p_expires_at, auth.uid())
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'VEHICLE_UNAVAILABLE: this vehicle is already held or reserved for an overlapping period'
      using errcode = 'P0001';
  end;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Payment status recomputation
-- ---------------------------------------------------------------------
create or replace function public.recompute_booking_payment(p_booking_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_paid numeric;
  v_refunded numeric;
  v_pending_refund boolean;
  v_b public.bookings;
  v_status public.payment_status;
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found then return; end if;
  select coalesce(sum(amount), 0) into v_paid from public.payments
    where booking_id = p_booking_id and verification_status = 'verified';
  select coalesce(sum(amount), 0) into v_refunded from public.refunds
    where booking_id = p_booking_id and status = 'processed';
  select exists (select 1 from public.refunds where booking_id = p_booking_id and status = 'pending') into v_pending_refund;

  v_status := case
    when v_pending_refund then 'refund_pending'
    when v_refunded > 0 and v_refunded >= v_paid then 'refunded'
    when v_refunded > 0 then 'partially_refunded'
    when v_paid <= 0 then 'unpaid'
    when v_paid >= v_b.total_amount then 'fully_paid'
    when v_paid >= v_b.advance_required then 'advance_paid'
    else 'advance_partial'
  end::public.payment_status;

  update public.bookings
     set amount_paid = v_paid, amount_refunded = v_refunded, payment_status = v_status
   where id = p_booking_id
     and (amount_paid, amount_refunded, payment_status) is distinct from (v_paid, v_refunded, v_status);
end $$;

create or replace function public.trg_recompute_payment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.recompute_booking_payment(coalesce(new.booking_id, old.booking_id));
  return coalesce(new, old);
end $$;

create trigger payments_recompute after insert or update or delete on public.payments
  for each row execute function public.trg_recompute_payment();
create trigger refunds_recompute after insert or update or delete on public.refunds
  for each row execute function public.trg_recompute_payment();

-- ---------------------------------------------------------------------
-- Delivery task -> booking delivery status sync
-- ---------------------------------------------------------------------
create or replace function public.trg_sync_delivery_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_status public.delivery_status;
begin
  v_status := new.status;
  if new.kind = 'collection' and new.status in ('not_assigned', 'assigned') then
    v_status := 'collection_scheduled';
  end if;
  update public.bookings set delivery_status = v_status where id = new.booking_id;
  return new;
end $$;

create trigger delivery_tasks_sync after insert or update of status on public.delivery_tasks
  for each row execute function public.trg_sync_delivery_status();

-- ---------------------------------------------------------------------
-- Holds
-- ---------------------------------------------------------------------
create or replace function public.release_expired_holds()
returns int language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
  v_action public.hold_expiry_action;
begin
  select hold_expiry_action into v_action from public.business_settings where id = 1;
  for r in
    select va.id, va.booking_id from public.vehicle_availability va
    where va.active and va.kind = 'hold' and va.expires_at <= now()
    for update skip locked
  loop
    update public.vehicle_availability
       set active = false, released_at = now(), release_reason = 'hold_expired'
     where id = r.id;
    if r.booking_id is not null then
      perform public._set_note('Payment hold expired and the vehicle was released');
      if v_action = 'expire' then
        update public.bookings set status = 'expired', hold_expires_at = null
         where id = r.booking_id and status = 'awaiting_payment';
      else
        update public.bookings set status = 'pending_confirmation', unit_id = null, hold_expires_at = null
         where id = r.booking_id and status = 'awaiting_payment';
      end if;
      insert into public.notifications (type, title, body, booking_id, min_role)
      select 'hold_expired', 'Payment hold expired · ' || b.reference,
             'The temporary vehicle hold was released because payment was not verified in time.', b.id, 'admin'
        from public.bookings b where b.id = r.booking_id;
    end if;
    n := n + 1;
  end loop;
  perform public._set_note('');
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Booking creation (server computes the quote; the client never sends prices)
-- ---------------------------------------------------------------------
create or replace function public.create_booking_request(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_phone text;
  v_customer public.customers;
  v_profile uuid := nullif(p -> 'customer' ->> 'profile_id', '')::uuid;
  v_booking uuid;
  v_ref text;
  v_source text := coalesce(p ->> 'source', 'web');
  v_status public.booking_status;
  v_quote jsonb := p -> 'quote';
  v_item jsonb;
  v_i int := 0;
begin
  if not (public.is_service_role() or public.has_min_role('admin')) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  v_phone := public.normalize_phone(p -> 'customer' ->> 'phone');
  if v_phone is null then raise exception 'INVALID_PHONE'; end if;

  if not exists (select 1 from public.vehicles where id = (p ->> 'vehicle_id')::uuid and archived_at is null) then
    raise exception 'VEHICLE_NOT_FOUND';
  end if;

  select * into v_customer from public.customers where phone = v_phone for update;
  if found then
    if v_customer.is_blocked then raise exception 'CUSTOMER_BLOCKED'; end if;
    update public.customers set
      email = coalesce(customers.email, nullif(p -> 'customer' ->> 'email', '')),
      profile_id = case
        when customers.profile_id is null and v_profile is not null
             and not exists (select 1 from public.customers c2 where c2.profile_id = v_profile)
        then v_profile else customers.profile_id end,
      deleted_at = null
    where id = v_customer.id;
  else
    insert into public.customers (full_name, phone, email, profile_id)
    values (
      trim(p -> 'customer' ->> 'full_name'),
      v_phone,
      nullif(trim(coalesce(p -> 'customer' ->> 'email', '')), ''),
      case when v_profile is not null and not exists (select 1 from public.customers c2 where c2.profile_id = v_profile)
           then v_profile end
    )
    returning * into v_customer;
  end if;

  v_status := case when v_source = 'web' then 'new_request'::public.booking_status
                   else coalesce(nullif(p ->> 'status', '')::public.booking_status, 'pending_confirmation') end;
  v_ref := public.generate_booking_reference();

  perform public._set_note(case when v_source = 'web' then 'Booking request submitted online'
                                else 'Booking created by staff (' || v_source || ')' end);

  insert into public.bookings (
    reference, customer_id, vehicle_id, status, source, pickup_at, return_at,
    pickup_mode, return_mode, pickup_zone_id, return_zone_id, delivery_details, collection_details,
    riders, special_instructions, extras, coupon_code, customer_snapshot,
    chargeable_days, rental_amount, delivery_amount, extras_amount, discount_amount, adjustment_amount,
    total_amount, deposit_amount, advance_required, quote_valid_until, created_by
  ) values (
    v_ref, v_customer.id, (p ->> 'vehicle_id')::uuid, v_status, v_source,
    (p ->> 'pickup_at')::timestamptz, (p ->> 'return_at')::timestamptz,
    coalesce(nullif(p ->> 'pickup_mode', ''), 'shop')::public.pickup_mode,
    coalesce(nullif(p ->> 'return_mode', ''), 'shop')::public.pickup_mode,
    nullif(p ->> 'pickup_zone_id', '')::uuid, nullif(p ->> 'return_zone_id', '')::uuid,
    p -> 'delivery_details', p -> 'collection_details',
    coalesce((p ->> 'riders')::int, 1), coalesce(p ->> 'special_instructions', ''),
    coalesce(p -> 'extras', '[]'::jsonb), nullif(upper(p ->> 'coupon_code'), ''),
    jsonb_build_object('full_name', trim(p -> 'customer' ->> 'full_name'), 'phone', v_phone,
                       'email', nullif(p -> 'customer' ->> 'email', '')),
    (v_quote ->> 'chargeable_days')::numeric, (v_quote ->> 'rental_amount')::numeric,
    (v_quote ->> 'delivery_amount')::numeric, (v_quote ->> 'extras_amount')::numeric,
    (v_quote ->> 'discount_amount')::numeric, coalesce((v_quote ->> 'adjustment_amount')::numeric, 0),
    (v_quote ->> 'total_amount')::numeric, (v_quote ->> 'deposit_amount')::numeric,
    (v_quote ->> 'advance_required')::numeric, (v_quote ->> 'valid_until')::timestamptz,
    nullif(p ->> 'created_by', '')::uuid
  ) returning id into v_booking;
  perform public._set_note('');

  for v_item in select * from jsonb_array_elements(coalesce(v_quote -> 'items', '[]'::jsonb)) loop
    insert into public.booking_items (booking_id, kind, label, service_date, category, quantity, unit_amount, amount, sort_order)
    values (v_booking, v_item ->> 'kind', v_item ->> 'label', nullif(v_item ->> 'date', '')::date,
            v_item ->> 'category', coalesce((v_item ->> 'quantity')::numeric, 1),
            coalesce((v_item ->> 'unit_amount')::numeric, 0), (v_item ->> 'amount')::numeric, v_i);
    v_i := v_i + 1;
  end loop;

  insert into public.booking_price_snapshots (booking_id, version, total_amount, snapshot, reason, created_by)
  values (v_booking, 1, (v_quote ->> 'total_amount')::numeric, v_quote, 'Initial quotation', nullif(p ->> 'created_by', '')::uuid);

  insert into public.notifications (type, title, body, booking_id, min_role)
  values ('new_request', 'New booking request · ' || v_ref,
          trim(p -> 'customer' ->> 'full_name') || ' requested a vehicle', v_booking, 'staff');

  return jsonb_build_object('id', v_booking, 'reference', v_ref, 'customer_id', v_customer.id);
end $$;

-- ---------------------------------------------------------------------
-- Replace the quotation of an unconfirmed booking (re-quote / adjustment)
-- ---------------------------------------------------------------------
create or replace function public.set_booking_quote(
  p_booking_id uuid, p_quote jsonb, p_reason text, p_fields jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_b public.bookings;
  v_new_total numeric := (p_quote ->> 'total_amount')::numeric;
  v_item jsonb;
  v_i int := 0;
begin
  perform public.assert_min_role('admin');
  if coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'REASON_REQUIRED'; end if;

  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status not in ('new_request', 'pending_confirmation', 'quotation_sent', 'awaiting_payment') then
    raise exception 'QUOTE_LOCKED: confirmed bookings keep their original quotation';
  end if;

  -- Editable request fields (dates / vehicle / delivery) when re-quoting a pending request
  if p_fields <> '{}'::jsonb then
    if v_b.status = 'awaiting_payment' and (p_fields ? 'pickup_at' or p_fields ? 'return_at' or p_fields ? 'vehicle_id') then
      raise exception 'RELEASE_HOLD_FIRST: change dates or vehicle before approval';
    end if;
    update public.bookings set
      vehicle_id = coalesce((p_fields ->> 'vehicle_id')::uuid, vehicle_id),
      pickup_at = coalesce((p_fields ->> 'pickup_at')::timestamptz, pickup_at),
      return_at = coalesce((p_fields ->> 'return_at')::timestamptz, return_at),
      pickup_mode = coalesce((p_fields ->> 'pickup_mode')::public.pickup_mode, pickup_mode),
      return_mode = coalesce((p_fields ->> 'return_mode')::public.pickup_mode, return_mode),
      pickup_zone_id = case when p_fields ? 'pickup_zone_id' then nullif(p_fields ->> 'pickup_zone_id', '')::uuid else pickup_zone_id end,
      return_zone_id = case when p_fields ? 'return_zone_id' then nullif(p_fields ->> 'return_zone_id', '')::uuid else return_zone_id end,
      delivery_details = case when p_fields ? 'delivery_details' then p_fields -> 'delivery_details' else delivery_details end,
      collection_details = case when p_fields ? 'collection_details' then p_fields -> 'collection_details' else collection_details end,
      extras = coalesce(p_fields -> 'extras', extras),
      riders = coalesce((p_fields ->> 'riders')::int, riders),
      special_instructions = coalesce(p_fields ->> 'special_instructions', special_instructions),
      coupon_code = case when p_fields ? 'coupon_code' then nullif(upper(p_fields ->> 'coupon_code'), '') else coupon_code end
    where id = p_booking_id;
  end if;

  delete from public.booking_items where booking_id = p_booking_id;
  for v_item in select * from jsonb_array_elements(coalesce(p_quote -> 'items', '[]'::jsonb)) loop
    insert into public.booking_items (booking_id, kind, label, service_date, category, quantity, unit_amount, amount, sort_order)
    values (p_booking_id, v_item ->> 'kind', v_item ->> 'label', nullif(v_item ->> 'date', '')::date,
            v_item ->> 'category', coalesce((v_item ->> 'quantity')::numeric, 1),
            coalesce((v_item ->> 'unit_amount')::numeric, 0), (v_item ->> 'amount')::numeric, v_i);
    v_i := v_i + 1;
  end loop;

  update public.bookings set
    chargeable_days = (p_quote ->> 'chargeable_days')::numeric,
    rental_amount = (p_quote ->> 'rental_amount')::numeric,
    delivery_amount = (p_quote ->> 'delivery_amount')::numeric,
    extras_amount = (p_quote ->> 'extras_amount')::numeric,
    discount_amount = (p_quote ->> 'discount_amount')::numeric,
    adjustment_amount = coalesce((p_quote ->> 'adjustment_amount')::numeric, 0),
    total_amount = v_new_total,
    deposit_amount = (p_quote ->> 'deposit_amount')::numeric,
    advance_required = (p_quote ->> 'advance_required')::numeric,
    quote_valid_until = (p_quote ->> 'valid_until')::timestamptz,
    quote_version = quote_version + 1
  where id = p_booking_id;

  insert into public.booking_price_snapshots (booking_id, version, total_amount, snapshot, reason, created_by)
  values (p_booking_id, v_b.quote_version + 1, v_new_total, p_quote, p_reason, auth.uid());

  if v_new_total is distinct from v_b.total_amount then
    insert into public.pricing_overrides (booking_id, previous_total, new_total, adjustment_amount, reason, created_by)
    values (p_booking_id, v_b.total_amount, v_new_total, v_new_total - v_b.total_amount, p_reason, auth.uid());
  end if;

  update public.security_deposits set amount_required = (p_quote ->> 'deposit_amount')::numeric
   where booking_id = p_booking_id;
  perform public.recompute_booking_payment(p_booking_id);

  return jsonb_build_object('previous_total', v_b.total_amount, 'new_total', v_new_total, 'version', v_b.quote_version + 1);
end $$;

-- ---------------------------------------------------------------------
-- Simple status transitions that need no extra logic
-- ---------------------------------------------------------------------
create or replace function public.mark_booking_status(p_booking_id uuid, p_to public.booking_status, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings;
begin
  perform public.assert_min_role('admin');
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if not (
       (v_b.status = 'new_request' and p_to in ('pending_confirmation', 'quotation_sent'))
    or (v_b.status = 'pending_confirmation' and p_to = 'quotation_sent')
    or (v_b.status = 'quotation_sent' and p_to = 'pending_confirmation')
  ) then
    raise exception 'INVALID_TRANSITION: % -> %', v_b.status, p_to;
  end if;
  perform public._set_note(p_note);
  update public.bookings set status = p_to where id = p_booking_id;
  perform public._set_note('');
end $$;

create or replace function public.propose_alternative(p_booking_id uuid, p_proposal jsonb, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings;
begin
  perform public.assert_min_role('admin');
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status not in ('new_request', 'pending_confirmation', 'quotation_sent') then
    raise exception 'INVALID_TRANSITION: alternatives can only be proposed for pending requests';
  end if;
  perform public._set_note(coalesce(nullif(p_note, ''), 'Alternative proposed to customer'));
  update public.bookings set alternative_proposal = p_proposal || jsonb_build_object('proposed_at', now()),
         status = 'quotation_sent' where id = p_booking_id;
  perform public._set_note('');
end $$;

-- ---------------------------------------------------------------------
-- Approve -> temporary hold on a specific unit
-- ---------------------------------------------------------------------
create or replace function public.approve_booking(p_booking_id uuid, p_unit_id uuid default null, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_b public.bookings;
  v_unit uuid := p_unit_id;
  v_s public.business_settings;
  v_expires timestamptz;
begin
  perform public.assert_min_role('admin');
  perform public.release_expired_holds();
  select * into v_s from public.business_settings where id = 1;

  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status not in ('new_request', 'pending_confirmation', 'quotation_sent') then
    raise exception 'INVALID_TRANSITION: booking is %', v_b.status;
  end if;

  if v_unit is null then
    select id into v_unit from public.get_available_units(v_b.vehicle_id, v_b.pickup_at, v_b.return_at) limit 1;
    if v_unit is null then
      raise exception 'VEHICLE_UNAVAILABLE: no unit of this vehicle is free for the requested period';
    end if;
  elsif not exists (select 1 from public.fleet_units where id = v_unit and vehicle_id = v_b.vehicle_id
                    and archived_at is null and status not in ('inactive', 'maintenance')) then
    raise exception 'UNIT_INVALID: the unit must be an active unit of the requested vehicle';
  end if;

  v_expires := now() + make_interval(hours => v_s.hold_expiry_hours);
  perform public._reserve_unit(v_unit, p_booking_id, 'hold', v_b.pickup_at, v_b.return_at, v_expires);

  insert into public.security_deposits (booking_id, amount_required)
  values (p_booking_id, v_b.deposit_amount)
  on conflict (booking_id) do update set amount_required = excluded.amount_required;

  if v_b.pickup_mode = 'delivery' then
    insert into public.delivery_tasks (booking_id, kind, zone_id, scheduled_at, slot, address, hotel_name, maps_link, contact_phone, instructions)
    values (p_booking_id, 'delivery', v_b.pickup_zone_id, v_b.pickup_at,
            v_b.delivery_details ->> 'slot', coalesce(v_b.delivery_details ->> 'address', ''),
            coalesce(v_b.delivery_details ->> 'hotel_name', ''), coalesce(v_b.delivery_details ->> 'maps_link', ''),
            coalesce(v_b.delivery_details ->> 'contact_phone', ''), coalesce(v_b.delivery_details ->> 'instructions', ''))
    on conflict (booking_id, kind) do nothing;
  end if;
  if v_b.return_mode = 'delivery' then
    insert into public.delivery_tasks (booking_id, kind, zone_id, scheduled_at, slot, address, hotel_name, maps_link, contact_phone, instructions, status)
    values (p_booking_id, 'collection', v_b.return_zone_id, v_b.return_at,
            v_b.collection_details ->> 'slot',
            coalesce(v_b.collection_details ->> 'address', v_b.delivery_details ->> 'address', ''),
            coalesce(v_b.collection_details ->> 'hotel_name', v_b.delivery_details ->> 'hotel_name', ''),
            coalesce(v_b.collection_details ->> 'maps_link', v_b.delivery_details ->> 'maps_link', ''),
            coalesce(v_b.collection_details ->> 'contact_phone', v_b.delivery_details ->> 'contact_phone', ''),
            coalesce(v_b.collection_details ->> 'instructions', ''), 'collection_scheduled')
    on conflict (booking_id, kind) do nothing;
  end if;

  perform public._set_note(coalesce(nullif(p_note, ''), 'Approved; vehicle held until payment is verified'));
  update public.bookings set
    unit_id = v_unit, status = 'awaiting_payment', approved_at = now(), approved_by = auth.uid(),
    hold_expires_at = v_expires, alternative_proposal = null
  where id = p_booking_id;
  perform public._set_note('');

  perform public.recompute_booking_payment(p_booking_id);

  -- Advance already covered (or no advance required) -> confirm straight away when policy allows
  if v_s.auto_confirm_on_payment then
    select * into v_b from public.bookings where id = p_booking_id;
    if v_b.advance_required > 0 and v_b.amount_paid >= v_b.advance_required then
      perform public._confirm_booking(p_booking_id, 'Advance already verified');
    end if;
  end if;

  return jsonb_build_object('unit_id', v_unit, 'hold_expires_at', v_expires);
end $$;

create or replace function public.release_booking_hold(p_booking_id uuid, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings;
begin
  perform public.assert_min_role('admin');
  select * into v_b from public.bookings where id = p_booking_id for update;
  if v_b.status <> 'awaiting_payment' then raise exception 'INVALID_TRANSITION: booking is %', v_b.status; end if;
  update public.vehicle_availability set active = false, released_at = now(), release_reason = 'released_by_admin'
   where booking_id = p_booking_id and active;
  delete from public.delivery_tasks where booking_id = p_booking_id and status in ('not_assigned', 'collection_scheduled');
  perform public._set_note(coalesce(nullif(p_note, ''), 'Hold released by admin'));
  update public.bookings set status = 'pending_confirmation', unit_id = null, hold_expires_at = null where id = p_booking_id;
  perform public._set_note('');
end $$;

create or replace function public.extend_booking_hold(p_booking_id uuid, p_hours int)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_exp timestamptz;
begin
  perform public.assert_min_role('admin');
  if p_hours < 1 or p_hours > 168 then raise exception 'INVALID_HOURS'; end if;
  update public.vehicle_availability set expires_at = greatest(expires_at, now()) + make_interval(hours => p_hours)
   where booking_id = p_booking_id and active and kind = 'hold'
   returning expires_at into v_exp;
  if v_exp is null then raise exception 'NO_ACTIVE_HOLD'; end if;
  update public.bookings set hold_expires_at = v_exp where id = p_booking_id;
  return v_exp;
end $$;

-- ---------------------------------------------------------------------
-- Confirm (hold -> reservation)
-- ---------------------------------------------------------------------
create or replace function public._confirm_booking(p_booking_id uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings; v_updated int;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if v_b.status <> 'awaiting_payment' then raise exception 'INVALID_TRANSITION: booking is %', v_b.status; end if;

  update public.vehicle_availability set kind = 'reservation', expires_at = null
   where booking_id = p_booking_id and active and kind = 'hold' and (expires_at is null or expires_at > now());
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    -- hold lapsed: try to reserve again atomically
    update public.vehicle_availability set active = false, released_at = now(), release_reason = 'replaced'
     where booking_id = p_booking_id and active;
    perform public._reserve_unit(v_b.unit_id, p_booking_id, 'reservation', v_b.pickup_at, v_b.return_at);
  end if;

  perform public._set_note(coalesce(nullif(p_note, ''), 'Booking confirmed'));
  update public.bookings set status = 'confirmed', confirmed_at = now(), hold_expires_at = null where id = p_booking_id;
  perform public._set_note('');

  if v_b.coupon_code is not null then
    update public.coupons set used_count = used_count + 1 where code = v_b.coupon_code;
  end if;

  insert into public.notifications (type, title, body, booking_id, min_role)
  values ('confirmed', 'Booking confirmed · ' || v_b.reference, 'Advance verified and vehicle reserved.', p_booking_id, 'staff');
end $$;

create or replace function public.confirm_booking(p_booking_id uuid, p_note text default '', p_override_payment boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings;
begin
  perform public.assert_min_role('admin');
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.amount_paid < v_b.advance_required and not p_override_payment then
    raise exception 'ADVANCE_NOT_PAID: verified payments (%) are below the required advance (%)', v_b.amount_paid, v_b.advance_required;
  end if;
  if p_override_payment and coalesce(length(trim(p_note)), 0) < 3 then
    raise exception 'REASON_REQUIRED: explain why the booking is confirmed without the advance';
  end if;
  perform public._confirm_booking(p_booking_id, p_note);
end $$;

-- ---------------------------------------------------------------------
-- Payments (manual cash / UPI with verification)
-- ---------------------------------------------------------------------
create or replace function public.record_payment(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_booking uuid := (p ->> 'booking_id')::uuid;
  v_verify boolean := coalesce((p ->> 'verify')::boolean, false);
begin
  if not public.has_permission('payments.record') then
    raise exception 'FORBIDDEN: you are not allowed to record payments' using errcode = '42501';
  end if;
  if not public.can_access_booking(v_booking) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if (p ->> 'amount')::numeric <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if (p ->> 'method') = 'upi' and coalesce(trim(p ->> 'transaction_ref'), '') = '' then
    raise exception 'TRANSACTION_REF_REQUIRED: UPI payments need a UTR / transaction reference';
  end if;

  insert into public.payments (booking_id, kind, amount, method, transaction_ref, receipt_path, paid_at, notes, recorded_by)
  values (v_booking, coalesce(nullif(p ->> 'kind', ''), 'advance')::public.payment_kind, (p ->> 'amount')::numeric,
          (p ->> 'method')::public.payment_method, nullif(trim(p ->> 'transaction_ref'), ''), nullif(p ->> 'receipt_path', ''),
          coalesce((p ->> 'paid_at')::timestamptz, now()), coalesce(p ->> 'notes', ''), auth.uid())
  returning id into v_id;

  if v_verify then
    perform public.verify_payment(v_id, true, '');
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'DUPLICATE_TRANSACTION: this transaction reference has already been recorded';
end $$;

create or replace function public.verify_payment(p_payment_id uuid, p_approve boolean, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_p public.payments; v_b public.bookings; v_auto boolean;
begin
  if not public.has_permission('payments.verify') then
    raise exception 'FORBIDDEN: only authorised staff can verify payments' using errcode = '42501';
  end if;
  select * into v_p from public.payments where id = p_payment_id for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if v_p.verification_status <> 'pending' then raise exception 'ALREADY_PROCESSED'; end if;
  if not p_approve and coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'REASON_REQUIRED'; end if;

  update public.payments set
    verification_status = case when p_approve then 'verified' else 'rejected' end::public.verification_status,
    verified_by = auth.uid(), verified_at = now(),
    rejection_reason = case when p_approve then null else p_reason end
  where id = p_payment_id;

  if p_approve then
    select auto_confirm_on_payment into v_auto from public.business_settings where id = 1;
    select * into v_b from public.bookings where id = v_p.booking_id;
    if v_auto and v_b.status = 'awaiting_payment' and v_b.amount_paid >= v_b.advance_required then
      perform public._confirm_booking(v_b.id, 'Advance payment verified');
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Security deposits
-- ---------------------------------------------------------------------
create or replace function public.record_deposit(p_booking_id uuid, p_action text, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_d public.security_deposits; v_amount numeric := coalesce((p ->> 'amount')::numeric, 0);
begin
  if not public.has_permission('payments.record') or not public.can_access_booking(p_booking_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  insert into public.security_deposits (booking_id, amount_required)
  select id, deposit_amount from public.bookings where id = p_booking_id
  on conflict (booking_id) do nothing;
  select * into v_d from public.security_deposits where booking_id = p_booking_id for update;

  if p_action = 'collect' then
    if v_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;
    update public.security_deposits set amount_collected = v_amount, method = (p ->> 'method')::public.payment_method,
      transaction_ref = nullif(p ->> 'transaction_ref', ''), collected_at = now(), collected_by = auth.uid(),
      status = 'collected', notes = coalesce(p ->> 'notes', notes)
    where id = v_d.id;
  elsif p_action = 'refund' then
    if not public.has_permission('payments.verify') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
    if v_amount < 0 or v_amount + v_d.deduction_amount > v_d.amount_collected then
      raise exception 'INVALID_AMOUNT: refund plus deductions cannot exceed the collected deposit';
    end if;
    update public.security_deposits set refund_amount = v_amount,
      refund_method = (p ->> 'method')::public.payment_method, refund_ref = nullif(p ->> 'transaction_ref', ''),
      refunded_at = now(), refunded_by = auth.uid(),
      status = case when v_amount = 0 then 'forfeited'
                    when v_amount >= v_d.amount_collected then 'refunded'
                    else 'partially_refunded' end::public.deposit_status,
      notes = coalesce(p ->> 'notes', notes)
    where id = v_d.id;
  elsif p_action = 'deduct' then
    if v_amount < 0 or v_amount > v_d.amount_collected then raise exception 'INVALID_AMOUNT'; end if;
    if coalesce(length(trim(p ->> 'reason')), 0) < 3 then raise exception 'REASON_REQUIRED'; end if;
    update public.security_deposits set deduction_amount = v_amount, deduction_reason = p ->> 'reason',
      status = case when status = 'collected' then 'refund_pending' else status end
    where id = v_d.id;
  else
    raise exception 'INVALID_ACTION';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Handover -> active rental
-- ---------------------------------------------------------------------
create or replace function public.start_rental(p_booking_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings; v_reg text;
begin
  perform public.assert_min_role('staff');
  if not public.can_access_booking(p_booking_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status <> 'confirmed' then raise exception 'INVALID_TRANSITION: only confirmed bookings can be handed over'; end if;
  if v_b.unit_id is null then raise exception 'UNIT_NOT_ASSIGNED'; end if;
  if not (coalesce((p ->> 'id_verified')::boolean, false) and coalesce((p ->> 'licence_verified')::boolean, false)
          and coalesce((p ->> 'agreement_accepted')::boolean, false)) then
    raise exception 'HANDOVER_CHECKS_INCOMPLETE: ID, driving licence and rental agreement must all be verified';
  end if;

  select registration_number into v_reg from public.fleet_units where id = v_b.unit_id;

  insert into public.rental_handover (booking_id, unit_id, registration_number, id_verified, licence_verified, agreement_accepted,
    id_document_type, licence_number, photos, existing_damage, fuel_level, odometer_km, helmets_count, handed_over_at, location, staff_id, notes)
  values (p_booking_id, v_b.unit_id, v_reg, true, true, true,
    coalesce(p ->> 'id_document_type', ''), coalesce(p ->> 'licence_number', ''),
    coalesce(array(select jsonb_array_elements_text(p -> 'photos')), '{}'),
    coalesce(p ->> 'existing_damage', ''), p ->> 'fuel_level', (p ->> 'odometer_km')::int,
    coalesce((p ->> 'helmets_count')::int, 0), coalesce((p ->> 'handed_over_at')::timestamptz, now()),
    case when v_b.pickup_mode = 'delivery' then 'delivery' else 'shop' end, auth.uid(), coalesce(p ->> 'notes', ''));

  update public.vehicle_availability set kind = 'rental', expires_at = null where booking_id = p_booking_id and active;
  update public.fleet_units set status = 'rented', odometer_km = greatest(odometer_km, (p ->> 'odometer_km')::int),
         fuel_level = p ->> 'fuel_level' where id = v_b.unit_id;

  perform public._set_note('Vehicle handed over (' || v_reg || ')');
  update public.bookings set status = 'handed_over', handed_over_at = now() where id = p_booking_id;
  perform public._set_note('Rental started');
  update public.bookings set status = 'active' where id = p_booking_id;
  perform public._set_note('');

  update public.delivery_tasks set status = 'delivered', completed_at = now()
   where booking_id = p_booking_id and kind = 'delivery' and status <> 'delivered';
end $$;

-- ---------------------------------------------------------------------
-- Return inspection
-- ---------------------------------------------------------------------
create or replace function public.complete_return(p_booking_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_b public.bookings;
  v_s public.business_settings;
  v_returned timestamptz := coalesce((p ->> 'returned_at')::timestamptz, now());
  v_late_min int := 0;
  v_late_hours int := 0;
  v_late_fee numeric := 0;
  v_extra numeric := coalesce((p ->> 'extra_charges')::numeric, 0);
  v_damage numeric := coalesce((p ->> 'damage_charge')::numeric, 0);
  v_deduction numeric := coalesce((p ->> 'deposit_deduction')::numeric, 0);
  v_added numeric;
  v_next_sort int;
  v_d public.security_deposits;
begin
  perform public.assert_min_role('staff');
  if not public.can_access_booking(p_booking_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into v_s from public.business_settings where id = 1;
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status <> 'active' then raise exception 'INVALID_TRANSITION: only active rentals can be returned'; end if;
  if v_extra < 0 or v_damage < 0 or v_deduction < 0 then raise exception 'INVALID_AMOUNT'; end if;
  if (v_extra > 0 or v_damage > 0) and coalesce(length(trim(p ->> 'extra_charges_note')), 0) < 3 then
    raise exception 'REASON_REQUIRED: describe the extra or damage charges';
  end if;

  if v_returned > v_b.return_at + make_interval(mins => v_s.grace_minutes) then
    v_late_min := ceil(extract(epoch from (v_returned - v_b.return_at)) / 60);
    v_late_hours := ceil(v_late_min / 60.0);
    v_late_fee := v_late_hours * v_s.late_fee_per_hour;
    if v_s.late_fee_cap_per_day is not null then
      v_late_fee := least(v_late_fee, ceil(v_late_hours / 24.0) * v_s.late_fee_cap_per_day);
    end if;
  end if;
  if coalesce((p ->> 'waive_late_fee')::boolean, false) then
    if not public.has_min_role('admin') then raise exception 'FORBIDDEN: only admins can waive late fees'; end if;
    v_late_fee := 0;
  end if;

  insert into public.rental_returns (booking_id, unit_id, returned_at, photos, fuel_level, odometer_km, new_damage, damage_charge,
    is_late, late_minutes, late_fee, extra_charges, extra_charges_note, helmets_returned, checklist, deposit_deduction, staff_id, notes)
  values (p_booking_id, v_b.unit_id, v_returned, coalesce(array(select jsonb_array_elements_text(p -> 'photos')), '{}'),
    p ->> 'fuel_level', (p ->> 'odometer_km')::int, coalesce(p ->> 'new_damage', ''), v_damage,
    v_late_min > 0, v_late_min, v_late_fee, v_extra, coalesce(p ->> 'extra_charges_note', ''),
    coalesce((p ->> 'helmets_returned')::int, 0), coalesce(p -> 'checklist', '{}'::jsonb), v_deduction, auth.uid(), coalesce(p ->> 'notes', ''));

  select coalesce(max(sort_order), 0) + 1 into v_next_sort from public.booking_items where booking_id = p_booking_id;
  if v_late_fee > 0 then
    insert into public.booking_items (booking_id, kind, label, quantity, unit_amount, amount, sort_order)
    values (p_booking_id, 'late_fee', 'Late return (' || v_late_hours || ' h)', v_late_hours, v_s.late_fee_per_hour, v_late_fee, v_next_sort);
  end if;
  if v_extra > 0 then
    insert into public.booking_items (booking_id, kind, label, amount, unit_amount, sort_order)
    values (p_booking_id, 'extra_charge', 'Extra charges: ' || coalesce(p ->> 'extra_charges_note', ''), v_extra, v_extra, v_next_sort + 1);
  end if;
  if v_damage > 0 then
    insert into public.booking_items (booking_id, kind, label, amount, unit_amount, sort_order)
    values (p_booking_id, 'damage', 'Damage: ' || coalesce(p ->> 'new_damage', ''), v_damage, v_damage, v_next_sort + 2);
  end if;

  v_added := v_late_fee + v_extra + v_damage;
  if v_added > 0 then
    update public.bookings set extra_charges_amount = extra_charges_amount + v_added,
      total_amount = total_amount + v_added, quote_version = quote_version + 1
    where id = p_booking_id;
    insert into public.booking_price_snapshots (booking_id, version, total_amount, snapshot, reason, created_by)
    select id, quote_version, total_amount,
      jsonb_build_object('late_fee', v_late_fee, 'extra_charges', v_extra, 'damage_charge', v_damage,
                         'items', (select jsonb_agg(to_jsonb(bi) order by bi.sort_order) from public.booking_items bi where bi.booking_id = p_booking_id)),
      'Return inspection charges', auth.uid()
    from public.bookings where id = p_booking_id;
  end if;

  update public.vehicle_availability set active = false, released_at = now(), release_reason = 'returned'
   where booking_id = p_booking_id and active;
  update public.fleet_units set
    status = case when coalesce((p ->> 'needs_maintenance')::boolean, false) then 'maintenance' else 'available' end::public.unit_status,
    odometer_km = greatest(odometer_km, (p ->> 'odometer_km')::int), fuel_level = p ->> 'fuel_level'
  where id = v_b.unit_id;

  select * into v_d from public.security_deposits where booking_id = p_booking_id for update;
  if found then
    update public.security_deposits set
      deduction_amount = least(v_deduction, amount_collected),
      deduction_reason = case when v_deduction > 0 then coalesce(p ->> 'extra_charges_note', 'Return inspection') else deduction_reason end,
      refund_amount = greatest(amount_collected - least(v_deduction, amount_collected), 0),
      status = case when amount_collected > 0 then 'refund_pending' else status end::public.deposit_status
    where id = v_d.id;
    update public.rental_returns set deposit_refund_amount = greatest(v_d.amount_collected - least(v_deduction, v_d.amount_collected), 0)
     where booking_id = p_booking_id;
  end if;

  perform public._set_note(case when v_late_min > 0 then 'Returned late by ' || v_late_min || ' min' else 'Vehicle returned and inspected' end);
  update public.bookings set status = 'returned', returned_at = v_returned where id = p_booking_id;
  perform public._set_note('');

  update public.delivery_tasks set status = 'collected', completed_at = now()
   where booking_id = p_booking_id and kind = 'collection';
  perform public.recompute_booking_payment(p_booking_id);

  return jsonb_build_object('late_minutes', v_late_min, 'late_fee', v_late_fee, 'extra_charges', v_extra,
                            'damage_charge', v_damage, 'added', v_added);
end $$;

create or replace function public.complete_booking(p_booking_id uuid, p_note text default '', p_force boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings; v_d public.security_deposits;
begin
  perform public.assert_min_role('admin');
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status <> 'returned' then raise exception 'INVALID_TRANSITION: vehicle must be returned first'; end if;
  select * into v_d from public.security_deposits where booking_id = p_booking_id;
  if not p_force then
    if v_b.amount_paid < v_b.total_amount then
      raise exception 'BALANCE_OUTSTANDING: ₹% is still due', v_b.total_amount - v_b.amount_paid;
    end if;
    if found and v_d.amount_collected > 0 and v_d.status not in ('refunded', 'partially_refunded', 'forfeited') then
      raise exception 'DEPOSIT_UNSETTLED: record the deposit refund first';
    end if;
  elsif coalesce(length(trim(p_note)), 0) < 3 then
    raise exception 'REASON_REQUIRED';
  end if;
  perform public._set_note(coalesce(nullif(p_note, ''), 'Rental completed'));
  update public.bookings set status = 'completed', completed_at = now(),
    delivery_status = case when pickup_mode = 'delivery' or return_mode = 'delivery' then 'completed' else delivery_status end
  where id = p_booking_id;
  perform public._set_note('');
  update public.delivery_tasks set status = 'completed' where booking_id = p_booking_id and status in ('delivered', 'collected');
end $$;

-- ---------------------------------------------------------------------
-- Cancel / reject / no-show
-- ---------------------------------------------------------------------
create or replace function public.cancel_booking(p_booking_id uuid, p_status public.booking_status, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings;
begin
  perform public.assert_min_role('admin');
  if p_status not in ('cancelled', 'rejected', 'no_show') then raise exception 'INVALID_STATUS'; end if;
  if coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'REASON_REQUIRED'; end if;
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status in ('active', 'handed_over', 'returned', 'completed', 'cancelled', 'rejected', 'no_show', 'expired') then
    raise exception 'INVALID_TRANSITION: booking is %', v_b.status;
  end if;
  if p_status = 'rejected' and v_b.status not in ('new_request', 'pending_confirmation', 'quotation_sent') then
    raise exception 'INVALID_TRANSITION: only pending requests can be rejected; cancel instead';
  end if;
  if p_status = 'no_show' and v_b.status <> 'confirmed' then
    raise exception 'INVALID_TRANSITION: only confirmed bookings can be marked no-show';
  end if;

  update public.vehicle_availability set active = false, released_at = now(), release_reason = p_status::text
   where booking_id = p_booking_id and active;
  delete from public.delivery_tasks where booking_id = p_booking_id and status in ('not_assigned', 'assigned', 'collection_scheduled');

  perform public._set_note(p_reason);
  update public.bookings set status = p_status, hold_expires_at = null,
    rejection_reason = case when p_status = 'rejected' then p_reason else rejection_reason end,
    cancellation_reason = case when p_status <> 'rejected' then p_reason else cancellation_reason end,
    cancelled_at = now()
  where id = p_booking_id;
  perform public._set_note('');
  perform public.recompute_booking_payment(p_booking_id);
end $$;

-- ---------------------------------------------------------------------
-- Extension (server prices the extra period with the pricing engine)
-- ---------------------------------------------------------------------
create or replace function public.extend_booking(p_booking_id uuid, p_new_return_at timestamptz, p_quote jsonb, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bookings; v_item jsonb; v_sort int; v_added numeric := (p_quote ->> 'total_amount')::numeric;
begin
  perform public.assert_min_role('admin');
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  if v_b.status not in ('awaiting_payment', 'confirmed', 'active') then
    raise exception 'INVALID_TRANSITION: booking is %', v_b.status;
  end if;
  if p_new_return_at <= v_b.return_at then raise exception 'INVALID_DATES: new return must be later than the current return'; end if;

  begin
    update public.vehicle_availability
       set period = tstzrange(lower(period), p_new_return_at + public.turnaround_interval(), '[)')
     where booking_id = p_booking_id and active;
  exception when exclusion_violation then
    raise exception 'VEHICLE_UNAVAILABLE: the vehicle is booked by someone else in the extension period';
  end;

  select coalesce(max(sort_order), 0) + 1 into v_sort from public.booking_items where booking_id = p_booking_id;
  for v_item in select * from jsonb_array_elements(coalesce(p_quote -> 'items', '[]'::jsonb)) loop
    insert into public.booking_items (booking_id, kind, label, service_date, category, quantity, unit_amount, amount, sort_order)
    values (p_booking_id, 'extension', 'Extension · ' || (v_item ->> 'label'), nullif(v_item ->> 'date', '')::date,
            v_item ->> 'category', coalesce((v_item ->> 'quantity')::numeric, 1),
            coalesce((v_item ->> 'unit_amount')::numeric, 0), (v_item ->> 'amount')::numeric, v_sort);
    v_sort := v_sort + 1;
  end loop;

  update public.bookings set return_at = p_new_return_at,
    rental_amount = rental_amount + v_added, total_amount = total_amount + v_added,
    chargeable_days = chargeable_days + coalesce((p_quote ->> 'chargeable_days')::numeric, 0),
    quote_version = quote_version + 1
  where id = p_booking_id;

  insert into public.booking_price_snapshots (booking_id, version, total_amount, snapshot, reason, created_by)
  select id, quote_version, total_amount, p_quote || jsonb_build_object('extension_to', p_new_return_at),
         coalesce(nullif(p_note, ''), 'Rental extended'), auth.uid()
  from public.bookings where id = p_booking_id;

  update public.delivery_tasks set scheduled_at = p_new_return_at where booking_id = p_booking_id and kind = 'collection';
  insert into public.booking_status_history (booking_id, from_status, to_status, note, changed_by)
  values (p_booking_id, v_b.status, v_b.status,
          'Extended to ' || to_char(p_new_return_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') || ' (+₹' || v_added || ')', auth.uid());
  perform public.recompute_booking_payment(p_booking_id);
end $$;

-- ---------------------------------------------------------------------
-- Maintenance blocks
-- ---------------------------------------------------------------------
create or replace function public.create_maintenance_block(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.assert_min_role('admin');
  insert into public.maintenance_blocks (unit_id, starts_at, ends_at, reason, service_type, cost, notes, created_by)
  values ((p ->> 'unit_id')::uuid, (p ->> 'starts_at')::timestamptz, (p ->> 'ends_at')::timestamptz,
          p ->> 'reason', coalesce(p ->> 'service_type', 'repair'), nullif(p ->> 'cost', '')::numeric,
          coalesce(p ->> 'notes', ''), auth.uid())
  returning id into v_id;
  begin
    insert into public.vehicle_availability (unit_id, maintenance_block_id, kind, period, created_by)
    values ((p ->> 'unit_id')::uuid, v_id, 'maintenance',
            tstzrange((p ->> 'starts_at')::timestamptz, (p ->> 'ends_at')::timestamptz, '[)'), auth.uid());
  exception when exclusion_violation then
    raise exception 'CONFLICTS_WITH_BOOKING: the unit is held, reserved or rented in this period';
  end;
  return v_id;
end $$;

create or replace function public.complete_maintenance_block(p_block_id uuid, p_cost numeric default null, p_notes text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_min_role('admin');
  update public.maintenance_blocks set completed_at = now(), cost = coalesce(p_cost, cost),
    notes = coalesce(p_notes, notes), ends_at = least(ends_at, greatest(now(), starts_at + interval '1 minute'))
  where id = p_block_id;
  update public.vehicle_availability set active = false, released_at = now(), release_reason = 'maintenance_completed'
   where maintenance_block_id = p_block_id and active;
end $$;

-- ---------------------------------------------------------------------
-- Customer self-service lookup (reference + phone); returns safe fields only
-- ---------------------------------------------------------------------
create or replace function public.lookup_booking(p_reference text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  select jsonb_build_object(
    'id', b.id, 'reference', b.reference, 'status', b.status, 'payment_status', b.payment_status,
    'delivery_status', b.delivery_status,
    'pickup_at', b.pickup_at, 'return_at', b.return_at, 'pickup_mode', b.pickup_mode, 'return_mode', b.return_mode,
    'delivery_details', b.delivery_details, 'riders', b.riders,
    'chargeable_days', b.chargeable_days, 'rental_amount', b.rental_amount, 'delivery_amount', b.delivery_amount,
    'extras_amount', b.extras_amount, 'discount_amount', b.discount_amount, 'adjustment_amount', b.adjustment_amount,
    'extra_charges_amount', b.extra_charges_amount, 'total_amount', b.total_amount, 'deposit_amount', b.deposit_amount,
    'advance_required', b.advance_required, 'amount_paid', b.amount_paid, 'amount_refunded', b.amount_refunded,
    'hold_expires_at', b.hold_expires_at, 'quote_valid_until', b.quote_valid_until,
    'alternative_proposal', b.alternative_proposal, 'rejection_reason', b.rejection_reason,
    'cancellation_reason', b.cancellation_reason, 'created_at', b.created_at,
    'customer_name', b.customer_snapshot ->> 'full_name',
    'vehicle', jsonb_build_object('name', v.name, 'brand', v.brand, 'slug', v.slug,
       'image', (select url from public.vehicle_images vi where vi.vehicle_id = v.id order by is_primary desc, sort_order limit 1)),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', bi.kind, 'label', bi.label, 'date', bi.service_date,
                'category', bi.category, 'quantity', bi.quantity, 'unit_amount', bi.unit_amount, 'amount', bi.amount)
                order by bi.sort_order), '[]'::jsonb) from public.booking_items bi where bi.booking_id = b.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at), '[]'::jsonb)
                from public.booking_status_history h where h.booking_id = b.id and h.from_status is distinct from h.to_status)
  ) into v
  from public.bookings b
  join public.customers c on c.id = b.customer_id
  join public.vehicles v on v.id = b.vehicle_id
  where b.reference = upper(trim(p_reference))
    and c.phone = public.normalize_phone(p_phone);
  return v;
end $$;

-- ---------------------------------------------------------------------
-- Function privileges: nothing sensitive is callable by anonymous users.
-- Admin RPCs check roles internally; web booking creation and lookups are
-- executed by the server with the service role after validation and
-- server-side pricing.
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.role_rank(public.app_role), public.is_service_role(), public.current_app_role(),
  public.has_min_role(public.app_role), public.has_permission(text), public.can_access_booking(uuid),
  public.is_booking_owner(uuid), public.ledger_blocks(public.vehicle_availability), public.normalize_phone(text),
  public.turnaround_interval()
to anon, authenticated;

revoke execute on function
  public.create_booking_request(jsonb), public.lookup_booking(text, text),
  public._reserve_unit(uuid, uuid, public.ledger_kind, timestamptz, timestamptz, timestamptz, uuid),
  public._confirm_booking(uuid, text), public._set_note(text)
from authenticated;
grant execute on function public.create_booking_request(jsonb) to authenticated; -- admins (manual bookings); checked inside
grant execute on all functions in schema public to service_role;
