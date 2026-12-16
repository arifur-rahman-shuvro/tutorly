-- One private bucket for compressed images only (Problem Box + homework). Notes and PDFs stay on Google Drive.
-- Object path convention: <student_id>/<anything>. Teacher replies are stored inside the student's folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "attachments teacher all" on storage.objects for all to authenticated
  using (bucket_id = 'attachments' and public.is_teacher())
  with check (bucket_id = 'attachments' and public.is_teacher());

create policy "attachments student read own" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.is_active_student() and (storage.foldername(name))[1] = auth.uid()::text);

create policy "attachments student insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and public.is_active_student() and (storage.foldername(name))[1] = auth.uid()::text);
