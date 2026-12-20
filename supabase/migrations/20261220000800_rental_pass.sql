-- Rental pass: a QR code the customer shows at pickup.
-- Each booking gets an unguessable token. The QR encodes an admin URL with that
-- token; opening it requires a signed-in staff account, and the check-in page always
-- reads the live booking status, so a screenshot of an old or fake pass proves nothing.

alter table public.bookings
  add column if not exists pass_token text;

update public.bookings
   set pass_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
 where pass_token is null;

alter table public.bookings
  alter column pass_token set default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  alter column pass_token set not null;

create unique index if not exists bookings_pass_token_key on public.bookings (pass_token);

-- Customer lookup now also returns the pass token (confirmed bookings only).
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
    -- The rental pass exists only once payment is verified and the booking is confirmed.
    'pass_token', case when b.status in ('confirmed', 'handed_over', 'active') then b.pass_token end,
    'unit_label', case when b.status in ('confirmed', 'handed_over', 'active') then
       (select coalesce(nullif(fu.nickname, ''), fu.registration_number) from public.fleet_units fu where fu.id = b.unit_id) end,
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

revoke execute on function public.lookup_booking(text, text) from public, anon, authenticated;

-- Point customers to their pass in the "booking confirmed" WhatsApp message
-- (left alone if an admin has already rewritten it to include the link).
update public.whatsapp_templates
   set body = replace(body, 'Please carry your original driving licence',
                      E'Your rental pass (show its QR code at pickup): {{tracking_url}}\n\nPlease carry your original driving licence')
 where key = 'booking_confirmed'
   and body not like '%{{tracking_url}}%';
