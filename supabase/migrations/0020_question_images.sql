-- Public bucket for figures used inside question text (![](url)). Only the teacher can upload or delete.
-- Guarded so the plain-Postgres test database (no storage schema) still applies it.
do $$
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('question-images', 'question-images', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
    on conflict (id) do nothing;

    execute $p$create policy question_images_teacher_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'question-images' and public.is_teacher())$p$;
    execute $p$create policy question_images_teacher_update on storage.objects for update to authenticated
      using (bucket_id = 'question-images' and public.is_teacher()) with check (bucket_id = 'question-images' and public.is_teacher())$p$;
    execute $p$create policy question_images_teacher_delete on storage.objects for delete to authenticated
      using (bucket_id = 'question-images' and public.is_teacher())$p$;
  end if;
end $$;
