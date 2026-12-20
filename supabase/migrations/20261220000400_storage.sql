-- =====================================================================
-- Gokarna Ride — Storage buckets
--   media           public: vehicle, destination, gallery and review images
--   rental-private  private: ID / licence scans, handover & return photos,
--                   payment receipts. Accessed only through signed URLs.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('media', 'media', true, 8 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('rental-private', 'rental-private', false, 10 * 1024 * 1024,
   array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

create policy media_public_read on storage.objects for select using (bucket_id = 'media');
create policy media_admin_insert on storage.objects for insert
  with check (bucket_id = 'media' and public.has_min_role('admin'));
create policy media_admin_update on storage.objects for update
  using (bucket_id = 'media' and public.has_min_role('admin'));
create policy media_admin_delete on storage.objects for delete
  using (bucket_id = 'media' and public.has_min_role('admin'));

-- Private files: staff may upload (handover photos, receipts); reading is
-- limited to staff, and documents are served with short-lived signed URLs.
create policy private_staff_read on storage.objects for select
  using (bucket_id = 'rental-private' and public.has_min_role('staff'));
create policy private_staff_insert on storage.objects for insert
  with check (bucket_id = 'rental-private' and public.has_min_role('staff'));
create policy private_admin_delete on storage.objects for delete
  using (bucket_id = 'rental-private' and public.has_min_role('admin'));
