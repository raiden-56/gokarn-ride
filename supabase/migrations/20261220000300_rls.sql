-- =====================================================================
-- Gokarna Ride — Row Level Security
-- Every table has RLS enabled. Public content is readable when published;
-- operational data is restricted by role. Writes that change booking state
-- go through the SECURITY DEFINER functions in the previous migration.
-- =====================================================================

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------- roles / profiles / permissions ----------
create policy roles_read on public.roles for select using (true);

create policy profiles_self_read on public.profiles for select using (id = auth.uid());
create policy profiles_staff_read on public.profiles for select using (public.has_min_role('staff'));
create policy profiles_self_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_super_admin_all on public.profiles for all
  using (public.has_min_role('super_admin')) with check (public.has_min_role('super_admin'));

create policy permissions_self_read on public.user_permissions for select using (user_id = auth.uid());
create policy permissions_admin_read on public.user_permissions for select using (public.has_min_role('admin'));
create policy permissions_super_admin_all on public.user_permissions for all
  using (public.has_min_role('super_admin')) with check (public.has_min_role('super_admin'));

-- ---------- settings ----------
create policy settings_public_read on public.business_settings for select using (true);
create policy settings_super_admin_update on public.business_settings for update
  using (public.has_min_role('super_admin')) with check (public.has_min_role('super_admin'));

-- ---------- public catalogue & content (read published, admin manages) ----------
create policy vehicle_categories_read on public.vehicle_categories for select using (true);
create policy vehicle_categories_admin on public.vehicle_categories for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy vehicles_public_read on public.vehicles for select
  using ((is_published and archived_at is null) or public.has_min_role('staff'));
create policy vehicles_admin on public.vehicles for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy vehicle_images_read on public.vehicle_images for select using (
  public.has_min_role('staff') or exists (
    select 1 from public.vehicles v where v.id = vehicle_id and v.is_published and v.archived_at is null));
create policy vehicle_images_admin on public.vehicle_images for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy delivery_zones_read on public.delivery_zones for select using (is_active or public.has_min_role('staff'));
create policy delivery_zones_admin on public.delivery_zones for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy rental_extras_read on public.rental_extras for select using (is_active or public.has_min_role('staff'));
create policy rental_extras_admin on public.rental_extras for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy destinations_read on public.destinations for select using (is_published or public.has_min_role('staff'));
create policy destinations_admin on public.destinations for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy destination_images_read on public.destination_images for select using (
  public.has_min_role('staff') or exists (select 1 from public.destinations d where d.id = destination_id and d.is_published));
create policy destination_images_admin on public.destination_images for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy routes_read on public.sightseeing_routes for select using (is_published or public.has_min_role('staff'));
create policy routes_admin on public.sightseeing_routes for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy reviews_read on public.reviews for select using (is_published or public.has_min_role('staff'));
create policy reviews_admin on public.reviews for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy faqs_read on public.faqs for select using (is_published or public.has_min_role('staff'));
create policy faqs_admin on public.faqs for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy gallery_read on public.gallery_images for select using (is_published or public.has_min_role('staff'));
create policy gallery_admin on public.gallery_images for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy trust_points_read on public.trust_points for select using (is_published or public.has_min_role('staff'));
create policy trust_points_admin on public.trust_points for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

-- ---------- fleet (registration numbers are not public) ----------
create policy fleet_units_staff_read on public.fleet_units for select using (public.has_min_role('staff'));
create policy fleet_units_admin on public.fleet_units for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy maintenance_staff_read on public.maintenance_blocks for select using (public.has_min_role('staff'));
create policy maintenance_admin on public.maintenance_blocks for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy availability_staff_read on public.vehicle_availability for select using (public.has_min_role('staff'));
-- no write policies: the ledger is only changed by booking functions

-- ---------- pricing (server reads with the service role for quotations) ----------
create policy pricing_rules_staff_read on public.pricing_rules for select using (public.has_min_role('staff'));
create policy pricing_rules_admin on public.pricing_rules for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy pricing_calendar_staff_read on public.pricing_calendar for select using (public.has_min_role('staff'));
create policy pricing_calendar_admin on public.pricing_calendar for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy pricing_overrides_admin_read on public.pricing_overrides for select using (public.has_min_role('admin'));

create policy coupons_admin on public.coupons for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

-- ---------- customers ----------
create policy customers_own_read on public.customers for select using (profile_id = auth.uid());
create policy customers_staff_read on public.customers for select using (
  public.has_min_role('admin') or (public.has_min_role('staff') and exists (
    select 1 from public.bookings b where b.customer_id = customers.id and public.can_access_booking(b.id))));
create policy customers_admin_write on public.customers for update
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));
create policy customers_admin_insert on public.customers for insert with check (public.has_min_role('admin'));

-- ---------- bookings & children ----------
create policy bookings_read on public.bookings for select
  using (public.can_access_booking(id) or public.is_booking_owner(id));
create policy bookings_admin_update on public.bookings for update
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy booking_items_read on public.booking_items for select
  using (public.can_access_booking(booking_id) or public.is_booking_owner(booking_id));
create policy booking_snapshots_read on public.booking_price_snapshots for select
  using (public.can_access_booking(booking_id) or public.is_booking_owner(booking_id));
create policy booking_history_read on public.booking_status_history for select
  using (public.can_access_booking(booking_id) or public.is_booking_owner(booking_id));

create policy booking_notes_read on public.booking_notes for select using (public.can_access_booking(booking_id));
create policy booking_notes_insert on public.booking_notes for insert
  with check (public.can_access_booking(booking_id) and author_id = auth.uid());

create policy payments_read on public.payments for select
  using (public.can_access_booking(booking_id) or public.is_booking_owner(booking_id));
create policy deposits_read on public.security_deposits for select
  using (public.can_access_booking(booking_id) or public.is_booking_owner(booking_id));
create policy refunds_read on public.refunds for select
  using (public.can_access_booking(booking_id) or public.is_booking_owner(booking_id));
create policy refunds_admin on public.refunds for all
  using (public.has_permission('payments.verify')) with check (public.has_permission('payments.verify'));

create policy delivery_tasks_read on public.delivery_tasks for select using (public.can_access_booking(booking_id));
create policy delivery_tasks_admin on public.delivery_tasks for all
  using (public.has_min_role('admin') or public.has_permission('deliveries.manage'))
  with check (public.has_min_role('admin') or public.has_permission('deliveries.manage'));
create policy delivery_tasks_assignee_update on public.delivery_tasks for update
  using (assigned_to = auth.uid()) with check (assigned_to = auth.uid());

create policy handover_read on public.rental_handover for select using (public.can_access_booking(booking_id));
create policy returns_read on public.rental_returns for select using (public.can_access_booking(booking_id));

create policy documents_read on public.rental_documents for select using (
  public.has_permission('customers.view_documents')
  or (booking_id is not null and public.can_access_booking(booking_id)));
create policy documents_insert on public.rental_documents for insert with check (
  public.has_min_role('admin') or (booking_id is not null and public.can_access_booking(booking_id)));
create policy documents_admin on public.rental_documents for update
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));
create policy documents_admin_delete on public.rental_documents for delete using (public.has_min_role('admin'));

-- ---------- communication ----------
create policy enquiries_staff_read on public.enquiries for select using (public.has_min_role('staff'));
create policy enquiries_admin on public.enquiries for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));
-- public enquiries are inserted by the server (validated, rate-limited) with the service role

create policy templates_staff_read on public.whatsapp_templates for select using (public.has_min_role('staff'));
create policy templates_admin on public.whatsapp_templates for all
  using (public.has_min_role('admin')) with check (public.has_min_role('admin'));

create policy comm_logs_read on public.communication_logs for select
  using (public.has_min_role('admin') or (booking_id is not null and public.can_access_booking(booking_id)));
create policy comm_logs_insert on public.communication_logs for insert with check (
  created_by = auth.uid() and (public.has_min_role('admin') or (booking_id is not null and public.can_access_booking(booking_id))));

create policy notifications_read on public.notifications for select using (public.has_min_role(min_role));
create policy notifications_mark_read on public.notifications for update
  using (public.has_min_role(min_role)) with check (public.has_min_role(min_role));

-- ---------- audit ----------
create policy audit_super_admin_read on public.audit_logs for select using (public.has_min_role('super_admin'));

-- Views run with the caller's privileges
grant select on public.fleet_unit_live_status to authenticated;
