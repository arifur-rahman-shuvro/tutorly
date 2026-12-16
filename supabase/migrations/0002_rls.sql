-- Helpers, Row Level Security, and notification triggers.

-- ---------------------------------------------------------------- helper functions
create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher');
$$;

create or replace function public.is_active_student() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'student' and status = 'active');
$$;

create or replace function public.my_group_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select group_id from public.group_members where student_id = auth.uid() and left_at is null;
$$;

-- True when the logged-in student is a target of the given item (individually, via a current group, or "all").
create or replace function public.assigned_to_me(
  p_resource uuid default null, p_exam uuid default null,
  p_homework uuid default null, p_notice uuid default null
) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.assignments a
    where (a.resource_id = p_resource or a.exam_id = p_exam or a.homework_id = p_homework or a.notice_id = p_notice)
      and (
        a.target_type = 'all'
        or (a.target_type = 'student' and a.student_id = auth.uid())
        or (a.target_type = 'group' and a.group_id in (select public.my_group_ids()))
      )
  );
$$;

create or replace function public.next_student_code() returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  loop
    v := 'S' || to_char(now() at time zone 'Asia/Dhaka', 'YY') || '-' || lpad(nextval('public.student_code_seq')::text, 3, '0');
    exit when not exists (select 1 from public.profiles where student_code = v);
  end loop;
  return v;
end $$;

-- ---------------------------------------------------------------- enable RLS everywhere
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.resources enable row level security;
alter table public.notices enable row level security;
alter table public.homework enable row level security;
alter table public.exams enable row level security;
alter table public.exam_versions enable row level security;
alter table public.questions enable row level security;
alter table public.options enable row level security;
alter table public.question_keys enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.exam_overrides enable row level security;
alter table public.assignments enable row level security;
alter table public.homework_submissions enable row level security;
alter table public.problems enable row level security;
alter table public.problem_replies enable row level security;
alter table public.lecture_sessions enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_log enable row level security;
alter table public.login_attempts enable row level security;
alter table public.settings enable row level security;

-- ---------------------------------------------------------------- teacher: full access to everything
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','groups','group_members','resources','notices','homework','exams','exam_versions',
    'questions','options','question_keys','attempts','attempt_answers','exam_overrides','assignments',
    'homework_submissions','problems','problem_replies','lecture_sessions','activity_log','settings'
  ] loop
    execute format(
      'create policy teacher_all on public.%I for all to authenticated using (public.is_teacher()) with check (public.is_teacher())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- student: strictly own / assigned data
create policy student_read_self on public.profiles for select to authenticated
  using (id = auth.uid() and public.is_active_student());

create policy student_read_groups on public.groups for select to authenticated
  using (public.is_active_student() and id in (select public.my_group_ids()));

create policy student_read_memberships on public.group_members for select to authenticated
  using (public.is_active_student() and student_id = auth.uid());

create policy student_read_resources on public.resources for select to authenticated
  using (public.is_active_student() and public.assigned_to_me(p_resource => id));

create policy student_read_notices on public.notices for select to authenticated
  using (public.is_active_student() and publish_at <= now() and public.assigned_to_me(p_notice => id));

create policy student_read_homework on public.homework for select to authenticated
  using (public.is_active_student() and public.assigned_to_me(p_homework => id));

create policy student_read_exams on public.exams for select to authenticated
  using (public.is_active_student() and status = 'published' and public.assigned_to_me(p_exam => id));

create policy student_read_submissions on public.homework_submissions for select to authenticated
  using (public.is_active_student() and student_id = auth.uid());

create policy student_read_problems on public.problems for select to authenticated
  using (public.is_active_student() and student_id = auth.uid() and archived_at is null);

create policy student_insert_problems on public.problems for insert to authenticated
  with check (public.is_active_student() and student_id = auth.uid() and status = 'pending'
              and answered_at is null and archived_at is null);

create policy student_read_replies on public.problem_replies for select to authenticated
  using (public.is_active_student() and exists (
    select 1 from public.problems p where p.id = problem_id and p.student_id = auth.uid()));

create policy student_read_lectures on public.lecture_sessions for select to authenticated
  using (public.is_active_student() and group_id in (select public.my_group_ids()));

create policy student_read_settings on public.settings for select to authenticated using (true);

-- notifications: each user reads and marks their own only
create policy own_notifications_read on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy own_notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- No student policy exists on: exam_versions, questions, options, question_keys, attempts,
-- attempt_answers, exam_overrides, assignments, activity_log, login_attempts.
-- Students reach exam data only through the SECURITY DEFINER functions in 0003.
revoke all on public.login_attempts from anon, authenticated;
revoke all on public.question_keys from anon;

-- ---------------------------------------------------------------- notifications and activity
create or replace function public.notify_teacher(p_kind text, p_title text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, link)
  select id, p_kind, p_title, p_link from public.profiles where role = 'teacher';
$$;

create or replace function public.log_activity(p_actor uuid, p_action text, p_summary text, p_link text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.activity_log (actor_id, action, summary, link) values (p_actor, p_action, p_summary, p_link);
$$;

-- Active students who are targets of an assignment row.
create or replace function public.assignment_recipients(a public.assignments) returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p
  where p.role = 'student' and p.status = 'active' and (
    a.target_type = 'all'
    or (a.target_type = 'student' and p.id = a.student_id)
    or (a.target_type = 'group' and exists (
         select 1 from public.group_members m where m.group_id = a.group_id and m.student_id = p.id and m.left_at is null))
  );
$$;

create or replace function public.trg_notify_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text; v_kind text; v_link text;
begin
  if new.resource_id is not null then
    select 'New note: ' || title into v_title from public.resources where id = new.resource_id;
    v_kind := 'resource'; v_link := '/student/library';
  elsif new.homework_id is not null then
    select 'New homework: ' || title into v_title from public.homework where id = new.homework_id;
    v_kind := 'homework'; v_link := '/student/homework/' || new.homework_id;
  elsif new.notice_id is not null then
    select 'New notice: ' || title into v_title from public.notices where id = new.notice_id and publish_at <= now();
    v_kind := 'notice'; v_link := '/student/notices';
  else
    return new; -- exams notify when published
  end if;
  if v_title is null then return new; end if;
  insert into public.notifications (user_id, kind, title, link)
  select r, v_kind, v_title, v_link from public.assignment_recipients(new) r;
  return new;
end $$;
create trigger notify_on_assignment after insert on public.assignments
  for each row execute function public.trg_notify_assignment();

create or replace function public.trg_notify_exam_published() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    insert into public.notifications (user_id, kind, title, link)
    select distinct r, 'exam', 'New ' || new.kind || ': ' || new.title, '/student/exams/' || new.id
    from public.assignments a, lateral public.assignment_recipients(a) r
    where a.exam_id = new.id;
  end if;
  return new;
end $$;
create trigger notify_on_exam_publish after update on public.exams
  for each row execute function public.trg_notify_exam_published();

create or replace function public.trg_problem_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select full_name into v_name from public.profiles where id = new.student_id;
  perform public.notify_teacher('problem', 'New question from ' || coalesce(v_name, 'a student'), '/teacher/problems/' || new.id);
  perform public.log_activity(new.student_id, 'problem', coalesce(v_name, 'A student') || ' asked a question', '/teacher/problems/' || new.id);
  return new;
end $$;
create trigger problem_created after insert on public.problems
  for each row execute function public.trg_problem_created();

create or replace function public.trg_problem_replied() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_student uuid;
begin
  update public.problems set status = 'answered', answered_at = now() where id = new.problem_id
    returning student_id into v_student;
  if v_student is not null then
    insert into public.notifications (user_id, kind, title, link)
    values (v_student, 'reply', 'Your question was answered', '/student/problems/' || new.problem_id);
  end if;
  return new;
end $$;
create trigger problem_replied after insert on public.problem_replies
  for each row execute function public.trg_problem_replied();

create or replace function public.trg_homework_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_title text;
begin
  select full_name into v_name from public.profiles where id = new.student_id;
  select title into v_title from public.homework where id = new.homework_id;
  perform public.notify_teacher('homework', coalesce(v_name, 'A student') || ' submitted ' || v_title, '/teacher/homework/' || new.homework_id);
  perform public.log_activity(new.student_id, 'homework', coalesce(v_name, 'A student') || ' submitted ' || v_title, '/teacher/homework/' || new.homework_id);
  return new;
end $$;
create trigger homework_submitted after insert on public.homework_submissions
  for each row execute function public.trg_homework_submitted();

create or replace function public.trg_homework_reviewed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text;
begin
  if new.status = 'reviewed' and old.status <> 'reviewed' then
    select title into v_title from public.homework where id = new.homework_id;
    insert into public.notifications (user_id, kind, title, link)
    values (new.student_id, 'feedback', 'Feedback on ' || v_title, '/student/homework/' || new.homework_id);
  end if;
  return new;
end $$;
create trigger homework_reviewed after update on public.homework_submissions
  for each row execute function public.trg_homework_reviewed();
