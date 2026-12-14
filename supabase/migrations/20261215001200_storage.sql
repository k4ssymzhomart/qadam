-- Source: docs pack research (data-security), validated on PostgreSQL 17.5 (PGlite) with auth/storage shims.
-- Must still be verified on real Supabase: supabase db reset && supabase test db && supabase db advisors.
-- Qadam schema v1 · 12/14 · buckets and storage.objects policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp']),
  ('initiative-covers', 'initiative-covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('work-files', 'work-files', false, 20971520, array[
     'application/pdf',
     'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
     'application/vnd.openxmlformats-officedocument.presentationml.presentation',
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
     'image/jpeg', 'image/png', 'image/webp']),
  ('certificates', 'certificates', false, 5242880, array['application/pdf']),
  ('partner-assets', 'partner-assets', true, 1048576, array['image/png', 'image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- avatars ---------------------------------------------------------------------------------------
create policy avatars_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.can_upload_avatar()));
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.can_upload_avatar()));
create policy avatars_select_own on storage.objects for select to authenticated using (   -- upsert needs it; public URLs skip RLS
  bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_delete on storage.objects for delete to authenticated using (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- initiative-covers -------------------------------------------------------------------------------
create policy covers_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'initiative-covers' and private.can_manage_initiative(private.try_uuid((storage.foldername(name))[1])));
create policy covers_update on storage.objects for update to authenticated
  using (bucket_id = 'initiative-covers' and private.can_manage_initiative(private.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'initiative-covers' and private.can_manage_initiative(private.try_uuid((storage.foldername(name))[1])));
create policy covers_select on storage.objects for select to authenticated using (
  bucket_id = 'initiative-covers' and private.can_manage_initiative(private.try_uuid((storage.foldername(name))[1])));
create policy covers_delete on storage.objects for delete to authenticated using (
  bucket_id = 'initiative-covers' and private.can_manage_initiative(private.try_uuid((storage.foldername(name))[1])));

-- work-files (private): readable exactly when the work is readable --------------------------------
create policy work_files_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'work-files' and private.can_view_work(private.try_uuid((storage.foldername(name))[1])));
create policy work_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'work-files' and private.can_edit_work(private.try_uuid((storage.foldername(name))[1])));
create policy work_files_update on storage.objects for update to authenticated
  using (bucket_id = 'work-files' and private.can_edit_work(private.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'work-files' and private.can_edit_work(private.try_uuid((storage.foldername(name))[1])));
create policy work_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'work-files' and (private.can_edit_work(private.try_uuid((storage.foldername(name))[1])) or (select private.is_admin())));

-- certificates (private): written by the server with the secret key only ------------------------------
create policy certificates_read on storage.objects for select to authenticated using (
  bucket_id = 'certificates' and private.can_view_certificate_owner(private.try_uuid((storage.foldername(name))[1])));

-- partner-assets (public): admin writes -------------------------------------------------------------------
create policy partner_assets_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'partner-assets' and (select private.is_admin()));
create policy partner_assets_update on storage.objects for update to authenticated
  using (bucket_id = 'partner-assets' and (select private.is_admin()))
  with check (bucket_id = 'partner-assets' and (select private.is_admin()));
create policy partner_assets_select on storage.objects for select to authenticated using (
  bucket_id = 'partner-assets' and (select private.is_admin()));
create policy partner_assets_delete on storage.objects for delete to authenticated using (
  bucket_id = 'partner-assets' and (select private.is_admin()));
