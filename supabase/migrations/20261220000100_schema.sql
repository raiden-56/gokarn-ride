-- =====================================================================
-- Gokarna Ride — core schema
-- Single-owner, own-fleet scooter rental with manual approval and
-- manual (cash / UPI) payment verification.
-- =====================================================================

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum ('super_admin', 'admin', 'staff', 'customer');
create type public.vehicle_type as enum ('scooter', 'motorcycle');
create type public.transmission_type as enum ('automatic', 'manual');
create type public.unit_status as enum ('available', 'held', 'reserved', 'rented', 'maintenance', 'inactive');
create type public.booking_status as enum (
  'new_request', 'pending_confirmation', 'quotation_sent', 'awaiting_payment',
  'confirmed', 'handed_over', 'active', 'returned', 'completed',
  'cancelled', 'rejected', 'no_show', 'expired'
);
create type public.payment_status as enum (
  'unpaid', 'advance_partial', 'advance_paid', 'fully_paid',
  'refund_pending', 'partially_refunded', 'refunded'
);
create type public.payment_method as enum ('cash', 'upi', 'bank_transfer', 'card', 'other');
create type public.payment_kind as enum ('advance', 'balance', 'full', 'extra_charge');
create type public.verification_status as enum ('pending', 'verified', 'rejected');
create type public.pickup_mode as enum ('shop', 'delivery');
create type public.delivery_status as enum (
  'not_assigned', 'assigned', 'out_for_delivery', 'delivered',
  'collection_scheduled', 'collected', 'completed'
);
create type public.delivery_task_kind as enum ('delivery', 'collection');
create type public.deposit_status as enum ('pending', 'collected', 'refund_pending', 'partially_refunded', 'refunded', 'forfeited');
create type public.refund_status as enum ('pending', 'processed', 'cancelled');
create type public.ledger_kind as enum ('hold', 'reservation', 'rental', 'maintenance', 'blocked');
create type public.pricing_rule_type as enum (
  'weekday', 'weekend', 'day_of_week', 'holiday', 'festival', 'long_weekend',
  'season', 'custom_range', 'demand', 'duration_discount'
);
create type public.price_adjustment as enum ('fixed_price', 'percent', 'flat_add');
create type public.rule_status as enum ('draft', 'published', 'archived');
create type public.enquiry_status as enum ('new', 'in_progress', 'resolved', 'closed');
create type public.enquiry_type as enum ('general', 'availability', 'cancellation', 'extension', 'delivery', 'feedback');
create type public.access_type as enum ('road', 'trek', 'boat', 'road_and_trek', 'road_and_boat', 'trek_or_boat');
create type public.route_duration as enum ('half_day', 'one_day', 'two_day');
create type public.comm_channel as enum ('whatsapp', 'phone', 'email', 'sms', 'in_person');
create type public.comm_action as enum ('link_opened', 'api_sent', 'api_failed', 'call_logged', 'email_sent', 'note');
create type public.billing_mode as enum ('rolling_24h', 'calendar_day');
create type public.partial_day_mode as enum ('full_day', 'hourly', 'half_day');
create type public.hold_expiry_action as enum ('expire', 'revert_to_pending');
create type public.document_type as enum ('id_proof', 'driving_licence', 'rental_agreement', 'handover_photo', 'return_photo', 'payment_receipt', 'other');

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Identity & roles
-- ---------------------------------------------------------------------
create table public.roles (
  key public.app_role primary key,
  name text not null,
  description text not null default '',
  rank int not null -- higher = more privileged
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  email text,
  role public.app_role not null default 'customer' references public.roles (key),
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  is_dev_seed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

-- Fine-grained permissions on top of roles (mainly for staff).
-- Known keys: payments.record, payments.verify, bookings.view_all,
-- deliveries.manage, customers.view_documents
create table public.user_permissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  permission text not null,
  granted_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (user_id, permission)
);

-- ---------------------------------------------------------------------
-- Business settings (single row)
-- ---------------------------------------------------------------------
create table public.business_settings (
  id int primary key default 1 check (id = 1),
  business_name text not null default 'Gokarna Ride',
  tagline text not null default '',
  phone text not null default '',
  whatsapp_number text not null default '',     -- digits incl. country code, e.g. 919876543210
  email text not null default '',
  shop_address text not null default '',
  shop_map_url text not null default '',
  shop_lat double precision,
  shop_lng double precision,
  opening_hours text not null default '',
  upi_id text not null default '',
  upi_payee_name text not null default '',
  timezone text not null default 'Asia/Kolkata',
  currency text not null default 'INR',
  -- billing
  billing_mode public.billing_mode not null default 'rolling_24h',
  grace_minutes int not null default 60 check (grace_minutes >= 0),
  partial_day_mode public.partial_day_mode not null default 'full_day',
  half_day_max_hours int not null default 6 check (half_day_max_hours between 1 and 23),
  calendar_day_cutoff time not null default '10:00',
  min_rental_hours int not null default 24 check (min_rental_hours >= 1),
  max_rental_days int not null default 60 check (max_rental_days >= 1),
  min_lead_minutes int not null default 60 check (min_lead_minutes >= 0),
  turnaround_minutes int not null default 30 check (turnaround_minutes >= 0),
  late_fee_per_hour numeric(10,2) not null default 0 check (late_fee_per_hour >= 0),
  late_fee_cap_per_day numeric(10,2),
  -- quotation & holds
  quotation_validity_hours int not null default 24 check (quotation_validity_hours > 0),
  hold_expiry_hours int not null default 6 check (hold_expiry_hours > 0),
  hold_expiry_action public.hold_expiry_action not null default 'expire',
  auto_confirm_on_payment boolean not null default true,
  -- payments
  advance_percent numeric(5,2) not null default 30 check (advance_percent between 0 and 100),
  advance_min_amount numeric(10,2) not null default 0 check (advance_min_amount >= 0),
  balance_policy text not null default 'Remaining balance is collected at vehicle handover.',
  -- delivery
  delivery_enabled boolean not null default false,
  delivery_max_radius_km numeric(6,2),
  delivery_min_hours int not null default 24,
  delivery_slots jsonb not null default '[]'::jsonb,     -- ["08:00-10:00", ...]
  collection_slots jsonb not null default '[]'::jsonb,
  -- content
  pickup_instructions text not null default '',
  return_instructions text not null default '',
  cancellation_policy text not null default '',
  rental_terms text not null default '',
  required_documents text not null default '',
  about_story text not null default '',
  hero_video_url text not null default '',
  hero_image_url text not null default '',
  social_instagram text not null default '',
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Fleet
-- ---------------------------------------------------------------------
create table public.vehicle_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  vehicle_type public.vehicle_type not null,
  description text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A "vehicle" is a rentable model listing (e.g. "Honda Activa 6G") with its
-- own pricing. Physical, registered scooters are fleet_units.
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.vehicle_categories (id) on delete set null,
  name text not null,
  slug text not null unique,
  brand text not null,
  model text not null default '',
  vehicle_type public.vehicle_type not null default 'scooter',
  transmission public.transmission_type not null default 'automatic',
  engine_cc int check (engine_cc > 0),
  seats int not null default 2 check (seats between 1 and 3),
  helmets_included int not null default 1 check (helmets_included between 0 and 2),
  fuel_type text not null default 'Petrol',
  mileage_kmpl numeric(5,1),
  fuel_capacity_l numeric(4,1),
  top_speed_kmph int,
  weight_kg int,
  description text not null default '',
  features text[] not null default '{}',
  specs jsonb not null default '{}'::jsonb,
  -- pricing (all admin-managed, never hardcoded in the frontend)
  base_daily_rate numeric(10,2) not null check (base_daily_rate >= 0),
  hourly_rate numeric(10,2) check (hourly_rate >= 0),
  weekly_rate numeric(10,2) check (weekly_rate >= 0),
  monthly_rate numeric(10,2) check (monthly_rate >= 0),
  security_deposit numeric(10,2) not null default 0 check (security_deposit >= 0),
  min_rental_hours int check (min_rental_hours >= 1),
  is_featured boolean not null default false,
  is_published boolean not null default true,
  display_order int not null default 0,
  archived_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vehicles_listing_idx on public.vehicles (is_published, archived_at, display_order);

create table public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  url text not null,
  storage_path text,
  alt text not null default '',
  sort_order int not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index vehicle_images_vehicle_idx on public.vehicle_images (vehicle_id, sort_order);

create table public.fleet_units (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  registration_number text not null unique,
  nickname text not null default '',
  color text not null default '',
  year int check (year between 1990 and 2100),
  status public.unit_status not null default 'available',
  odometer_km int not null default 0 check (odometer_km >= 0),
  fuel_level text not null default 'full',  -- empty, quarter, half, three_quarter, full
  insurance_valid_until date,
  puc_valid_until date,
  last_service_at date,
  notes text not null default '',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fleet_units_vehicle_idx on public.fleet_units (vehicle_id) where archived_at is null;

create table public.maintenance_blocks (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.fleet_units (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null,
  service_type text not null default 'repair',
  cost numeric(10,2),
  odometer_km int,
  notes text not null default '',
  completed_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index maintenance_blocks_unit_idx on public.maintenance_blocks (unit_id, starts_at);

-- ---------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null,
  phone text not null unique,          -- normalised: digits only, with country code (e.g. 919876543210)
  email text,
  city text,
  verification_status public.verification_status not null default 'pending',
  verified_at timestamptz,
  verified_by uuid references public.profiles (id),
  admin_notes text not null default '',
  is_blocked boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_name_idx on public.customers using gin (to_tsvector('simple', full_name));

-- ---------------------------------------------------------------------
-- Delivery zones & extras
-- ---------------------------------------------------------------------
create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  areas text[] not null default '{}',
  approx_distance_km numeric(6,2),
  delivery_fee numeric(10,2) not null default 0 check (delivery_fee >= 0),
  collection_fee numeric(10,2) not null default 0 check (collection_fee >= 0),
  min_rental_hours int,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rental_extras (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  per_day boolean not null default true,
  max_quantity int not null default 1 check (max_quantity >= 1),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Pricing
-- ---------------------------------------------------------------------
create table public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid references public.vehicles (id) on delete cascade, -- null = all vehicles
  name text not null,
  rule_type public.pricing_rule_type not null,
  status public.rule_status not null default 'published',
  adjustment public.price_adjustment not null default 'percent',
  value numeric(10,2) not null,
  days_of_week int[] check (days_of_week <@ array[0,1,2,3,4,5,6]), -- 0 = Sunday
  start_date date,
  end_date date,
  min_days int,                -- duration_discount only
  priority int not null default 0,
  effective_from timestamptz not null default now(),  -- schedule a future publish
  is_active boolean not null default true,
  notes text not null default '',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index pricing_rules_lookup_idx on public.pricing_rules (status, is_active, vehicle_id);

-- Explicit per-vehicle, per-date prices set from the admin pricing calendar.
create table public.pricing_calendar (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  date date not null,
  price numeric(10,2) not null check (price >= 0),
  category text not null default 'custom',  -- weekday, weekend, festival, holiday, season, demand, custom
  label text not null default '',
  promotion text not null default '',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vehicle_id, date)
);
create index pricing_calendar_date_idx on public.pricing_calendar (date);

-- Manual overrides of an individual booking's quotation (mandatory reason).
create table public.pricing_overrides (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null,
  previous_total numeric(10,2) not null,
  new_total numeric(10,2) not null,
  adjustment_amount numeric(10,2) not null,
  reason text not null check (length(trim(reason)) >= 3),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code)),
  description text not null default '',
  discount_type text not null check (discount_type in ('percent', 'flat')),
  value numeric(10,2) not null check (value > 0),
  max_discount numeric(10,2),
  min_amount numeric(10,2),
  min_days int,
  valid_from timestamptz,
  valid_to timestamptz,
  usage_limit int,
  used_count int not null default 0,
  vehicle_ids uuid[],
  is_active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_id uuid not null references public.customers (id) on delete restrict,
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  unit_id uuid references public.fleet_units (id) on delete set null,
  status public.booking_status not null default 'new_request',
  payment_status public.payment_status not null default 'unpaid',
  delivery_status public.delivery_status not null default 'not_assigned',
  source text not null default 'web' check (source in ('web', 'admin', 'phone', 'whatsapp', 'walk_in')),
  pickup_at timestamptz not null,
  return_at timestamptz not null,
  pickup_mode public.pickup_mode not null default 'shop',
  return_mode public.pickup_mode not null default 'shop',
  pickup_zone_id uuid references public.delivery_zones (id),
  return_zone_id uuid references public.delivery_zones (id),
  delivery_details jsonb,     -- {hotel_name, address, maps_link, contact_phone, instructions, slot}
  collection_details jsonb,
  riders int not null default 1 check (riders between 1 and 3),
  special_instructions text not null default '',
  extras jsonb not null default '[]'::jsonb,   -- [{extra_id, quantity}]
  coupon_code text,
  customer_snapshot jsonb not null default '{}'::jsonb,
  -- quotation (server-computed snapshot of the current version)
  chargeable_days numeric(6,2) not null default 0,
  rental_amount numeric(10,2) not null default 0,
  delivery_amount numeric(10,2) not null default 0,
  extras_amount numeric(10,2) not null default 0,
  discount_amount numeric(10,2) not null default 0,
  adjustment_amount numeric(10,2) not null default 0,
  extra_charges_amount numeric(10,2) not null default 0,
  total_amount numeric(10,2) not null default 0,     -- rental payable, excludes deposit
  deposit_amount numeric(10,2) not null default 0,
  advance_required numeric(10,2) not null default 0,
  amount_paid numeric(10,2) not null default 0,      -- verified payments only
  amount_refunded numeric(10,2) not null default 0,
  quote_version int not null default 1,
  quote_valid_until timestamptz,
  hold_expires_at timestamptz,
  alternative_proposal jsonb,
  rejection_reason text,
  cancellation_reason text,
  assigned_staff_id uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  handed_over_at timestamptz,
  returned_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (return_at > pickup_at)
);
create index bookings_status_idx on public.bookings (status, pickup_at);
create index bookings_customer_idx on public.bookings (customer_id);
create index bookings_vehicle_idx on public.bookings (vehicle_id, pickup_at);
create index bookings_unit_idx on public.bookings (unit_id);
create index bookings_pickup_idx on public.bookings (pickup_at);
create index bookings_return_idx on public.bookings (return_at);
create index bookings_staff_idx on public.bookings (assigned_staff_id);

alter table public.pricing_overrides
  add constraint pricing_overrides_booking_fk foreign key (booking_id) references public.bookings (id) on delete cascade;

-- Itemised quotation lines for the booking's current quote version.
create table public.booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in (
    'rental_day', 'partial_day', 'hourly', 'package_discount', 'duration_discount', 'coupon',
    'delivery', 'collection', 'extra', 'adjustment', 'extension', 'late_fee', 'extra_charge', 'damage'
  )),
  label text not null,
  service_date date,
  category text,
  quantity numeric(8,2) not null default 1,
  unit_amount numeric(10,2) not null default 0,
  amount numeric(10,2) not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index booking_items_booking_idx on public.booking_items (booking_id, sort_order);

-- Immutable snapshot of every quotation version.
create table public.booking_price_snapshots (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  version int not null,
  total_amount numeric(10,2) not null,
  snapshot jsonb not null,
  reason text not null default '',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (booking_id, version)
);

create table public.booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  from_status public.booking_status,
  to_status public.booking_status not null,
  note text not null default '',
  changed_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index booking_status_history_booking_idx on public.booking_status_history (booking_id, created_at);

create table public.booking_notes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  body text not null check (length(trim(body)) > 0),
  author_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- Reservation ledger: holds, confirmed reservations, active rentals and
-- maintenance blocks per physical unit. The exclusion constraint makes
-- overlapping active entries for the same unit impossible, even under
-- concurrent requests.
create table public.vehicle_availability (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.fleet_units (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete cascade,
  maintenance_block_id uuid references public.maintenance_blocks (id) on delete cascade,
  kind public.ledger_kind not null,
  period tstzrange not null check (not isempty(period)),
  expires_at timestamptz,
  active boolean not null default true,
  released_at timestamptz,
  release_reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint vehicle_availability_no_overlap
    exclude using gist (unit_id with =, period with &&) where (active)
);
create index vehicle_availability_booking_idx on public.vehicle_availability (booking_id);
create index vehicle_availability_hold_idx on public.vehicle_availability (expires_at) where active and kind = 'hold';

-- ---------------------------------------------------------------------
-- Payments, deposits, refunds
-- ---------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  kind public.payment_kind not null default 'advance',
  amount numeric(10,2) not null check (amount > 0),
  method public.payment_method not null,
  transaction_ref text,
  receipt_path text,
  paid_at timestamptz not null default now(),
  verification_status public.verification_status not null default 'pending',
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  rejection_reason text,
  notes text not null default '',
  recorded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_booking_idx on public.payments (booking_id);
create index payments_status_idx on public.payments (verification_status, paid_at);
create unique index payments_txn_ref_unique on public.payments (method, transaction_ref)
  where transaction_ref is not null and verification_status <> 'rejected';

create table public.security_deposits (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete restrict,
  amount_required numeric(10,2) not null default 0,
  amount_collected numeric(10,2) not null default 0,
  method public.payment_method,
  transaction_ref text,
  collected_at timestamptz,
  collected_by uuid references public.profiles (id),
  deduction_amount numeric(10,2) not null default 0,
  deduction_reason text not null default '',
  refund_amount numeric(10,2) not null default 0,
  refunded_at timestamptz,
  refunded_by uuid references public.profiles (id),
  refund_method public.payment_method,
  refund_ref text,
  status public.deposit_status not null default 'pending',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  payment_id uuid references public.payments (id),
  amount numeric(10,2) not null check (amount > 0),
  method public.payment_method not null,
  reference text,
  reason text not null,
  status public.refund_status not null default 'pending',
  processed_by uuid references public.profiles (id),
  processed_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index refunds_booking_idx on public.refunds (booking_id);

-- ---------------------------------------------------------------------
-- Delivery, handover, return
-- ---------------------------------------------------------------------
create table public.delivery_tasks (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind public.delivery_task_kind not null,
  zone_id uuid references public.delivery_zones (id),
  scheduled_at timestamptz not null,
  slot text,
  address text not null default '',
  hotel_name text not null default '',
  maps_link text not null default '',
  contact_phone text not null default '',
  instructions text not null default '',
  assigned_to uuid references public.profiles (id) on delete set null,
  status public.delivery_status not null default 'not_assigned',
  completed_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (booking_id, kind)
);
create index delivery_tasks_schedule_idx on public.delivery_tasks (scheduled_at, status);
create index delivery_tasks_assignee_idx on public.delivery_tasks (assigned_to);

create table public.rental_handover (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  unit_id uuid not null references public.fleet_units (id),
  registration_number text not null,
  id_verified boolean not null,
  licence_verified boolean not null,
  agreement_accepted boolean not null,
  id_document_type text not null default '',
  licence_number text not null default '',
  photos text[] not null default '{}',
  existing_damage text not null default '',
  fuel_level text not null,
  odometer_km int not null check (odometer_km >= 0),
  helmets_count int not null default 0 check (helmets_count between 0 and 3),
  handed_over_at timestamptz not null default now(),
  location text not null default 'shop',
  staff_id uuid references public.profiles (id),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table public.rental_returns (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  unit_id uuid not null references public.fleet_units (id),
  returned_at timestamptz not null default now(),
  photos text[] not null default '{}',
  fuel_level text not null,
  odometer_km int not null check (odometer_km >= 0),
  new_damage text not null default '',
  damage_charge numeric(10,2) not null default 0 check (damage_charge >= 0),
  is_late boolean not null default false,
  late_minutes int not null default 0,
  late_fee numeric(10,2) not null default 0,
  extra_charges numeric(10,2) not null default 0 check (extra_charges >= 0),
  extra_charges_note text not null default '',
  helmets_returned int not null default 0,
  checklist jsonb not null default '{}'::jsonb,
  deposit_deduction numeric(10,2) not null default 0,
  deposit_refund_amount numeric(10,2) not null default 0,
  staff_id uuid references public.profiles (id),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table public.rental_documents (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete cascade,
  doc_type public.document_type not null,
  storage_path text not null,   -- private bucket path, never a public URL
  file_name text not null default '',
  verified boolean not null default false,
  verified_by uuid references public.profiles (id),
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (customer_id is not null or booking_id is not null)
);

-- ---------------------------------------------------------------------
-- Communication & enquiries
-- ---------------------------------------------------------------------
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  type public.enquiry_type not null default 'general',
  name text not null,
  phone text not null,
  email text,
  subject text not null default '',
  message text not null,
  booking_id uuid references public.bookings (id) on delete set null,
  status public.enquiry_status not null default 'new',
  handled_by uuid references public.profiles (id),
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index enquiries_status_idx on public.enquiries (status, created_at desc);

create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  body text not null,
  description text not null default '',
  is_active boolean not null default true,
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.communication_logs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id) on delete cascade,
  customer_id uuid references public.customers (id) on delete cascade,
  channel public.comm_channel not null default 'whatsapp',
  action public.comm_action not null,
  template_key text,
  message text not null default '',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index communication_logs_booking_idx on public.communication_logs (booking_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  title text not null,
  body text not null default '',
  booking_id uuid references public.bookings (id) on delete cascade,
  min_role public.app_role not null default 'staff',
  read_at timestamptz,
  read_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index notifications_unread_idx on public.notifications (created_at desc) where read_at is null;

-- ---------------------------------------------------------------------
-- Travel content
-- ---------------------------------------------------------------------
create table public.destinations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null default 'beach',  -- beach, temple, fort, cave, waterfall, viewpoint
  tagline text not null default '',
  summary text not null default '',
  description text not null default '',
  hero_image_url text not null default '',
  hero_image_credit text not null default '',
  distance_km numeric(6,1),
  travel_time text not null default '',
  best_time text not null default '',
  access_type public.access_type not null default 'road',
  scooter_accessible boolean not null default true,
  access_notes text not null default '',
  safety_notes text not null default '',
  parking_info text not null default '',
  entry_fee text not null default '',
  map_url text not null default '',
  lat double precision,
  lng double precision,
  nearby text[] not null default '{}',
  highlights text[] not null default '{}',
  display_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.destination_images (
  id uuid primary key default gen_random_uuid(),
  destination_id uuid not null references public.destinations (id) on delete cascade,
  url text not null,
  storage_path text,
  alt text not null default '',
  credit text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.sightseeing_routes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  duration public.route_duration not null,
  summary text not null default '',
  hero_image_url text not null default '',
  stops jsonb not null default '[]'::jsonb,  -- [{destination_slug, time, title, note, access}]
  total_distance_km numeric(6,1),
  tips text[] not null default '{}',
  display_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Site content
-- ---------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  location text not null default '',
  rating int not null check (rating between 1 and 5),
  title text not null default '',
  body text not null,
  image_url text,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  source text not null default 'website' check (source in ('website', 'google', 'whatsapp', 'in_person', 'other')),
  is_verified boolean not null default false,
  is_published boolean not null default false,
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  category text not null default 'general',
  sort_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  storage_path text,
  caption text not null default '',
  category text not null default 'gokarna', -- gokarna, fleet, riders
  credit text not null default '',
  width int,
  height int,
  sort_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

-- "Why choose us" claims. Only published (admin-verified) points are shown.
create table public.trust_points (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  icon text not null default 'shield-check',
  sort_order int not null default 0,
  is_published boolean not null default false,
  verified_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_role text,
  action text not null,
  entity text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- ---------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','business_settings','vehicle_categories','vehicles','fleet_units','maintenance_blocks',
    'customers','delivery_zones','rental_extras','pricing_rules','pricing_calendar','coupons','bookings',
    'payments','security_deposits','refunds','delivery_tasks','enquiries','whatsapp_templates',
    'destinations','sightseeing_routes','reviews','faqs','trust_points'
  ] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Reference data required by the application (not demo data)
-- ---------------------------------------------------------------------
insert into public.roles (key, name, description, rank) values
  ('super_admin', 'Super Admin', 'Complete access, manages admins, settings, reports and audit logs.', 100),
  ('admin', 'Admin', 'Manages bookings, fleet, pricing, customers and payments.', 50),
  ('staff', 'Staff', 'Assigned bookings, deliveries, handovers, returns and permitted payment recording.', 10),
  ('customer', 'Customer', 'Own profile and bookings only.', 0);

insert into public.business_settings (id) values (1);
