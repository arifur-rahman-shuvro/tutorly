-- Hard-deleting a student ("delete all records") must also remove their enrollment history.
alter table public.batch_enrollments drop constraint batch_enrollments_student_id_fkey;
alter table public.batch_enrollments add constraint batch_enrollments_student_id_fkey
  foreign key (student_id) references public.profiles(id) on delete cascade;

-- A student may see the name/schedule of batches they were ever enrolled in (for their academic history).
create policy student_read_past_groups on public.groups for select to authenticated
  using (public.is_active_student() and id in (
    select group_id from public.batch_enrollments where student_id = (select auth.uid())));
