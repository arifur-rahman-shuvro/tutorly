-- Performance + housekeeping found by the Supabase advisors.

-- 1) Indexes for foreign keys that had none.
create index if not exists attempt_answers_option_idx on public.attempt_answers (option_id);
create index if not exists attempt_answers_question_idx on public.attempt_answers (question_id);
create index if not exists attempts_version_idx on public.attempts (version_id);
create index if not exists exam_overrides_student_idx on public.exam_overrides (student_id);
create index if not exists question_keys_option_idx on public.question_keys (option_id);

-- 2) RLS policies: evaluate auth.uid() once per query instead of once per row.
drop policy student_read_self on public.profiles;
create policy student_read_self on public.profiles for select to authenticated
  using (id = (select auth.uid()) and public.is_active_student());

drop policy student_read_memberships on public.group_members;
create policy student_read_memberships on public.group_members for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));

drop policy student_read_submissions on public.homework_submissions;
create policy student_read_submissions on public.homework_submissions for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));

drop policy student_read_problems on public.problems;
create policy student_read_problems on public.problems for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()) and archived_at is null);

drop policy student_insert_problems on public.problems;
create policy student_insert_problems on public.problems for insert to authenticated
  with check (public.is_active_student() and student_id = (select auth.uid()) and status = 'pending'
              and answered_at is null and archived_at is null);

drop policy student_read_replies on public.problem_replies;
create policy student_read_replies on public.problem_replies for select to authenticated
  using (public.is_active_student() and exists (
    select 1 from public.problems p where p.id = problem_id and p.student_id = (select auth.uid())));

drop policy own_notifications_read on public.notifications;
create policy own_notifications_read on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

drop policy own_notifications_update on public.notifications;
create policy own_notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 3) Keep the login throttle table small: attempts older than 7 days are useless.
do $$
begin
  perform cron.schedule('tutorly-cleanup-login-attempts', '17 3 * * *',
    'delete from public.login_attempts where created_at < now() - interval ''7 days''');
exception when others then
  raise notice 'pg_cron not available (%). Clean public.login_attempts by hand now and then.', sqlerrm;
end $$;
