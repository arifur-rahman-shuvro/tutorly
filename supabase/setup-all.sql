-- ===== supabase/migrations/0001_schema.sql =====
-- Tutorly schema. All timestamps are timestamptz (UTC); the app displays Asia/Dhaka.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('teacher', 'student')),
  full_name text not null,
  student_code text unique,
  phone text,
  guardian_phone text,
  status text not null default 'active' check (status in ('active', 'inactive', 'removed')),
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  constraint student_has_code check (role <> 'student' or student_code is not null)
);
create index profiles_role_status_idx on public.profiles (role, status);

create sequence public.student_code_seq start 1;

-- ---------------------------------------------------------------- groups
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (group_id, student_id)
);
create index group_members_student_idx on public.group_members (student_id) where left_at is null;

-- ---------------------------------------------------------------- content
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject text,
  topic text,
  kind text not null default 'pdf' check (kind in ('pdf', 'document', 'video', 'other')),
  drive_url text not null,
  description text,
  created_at timestamptz not null default now()
);

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  link_url text,
  pinned boolean not null default false,
  publish_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.homework (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  subject text,
  topic text,
  deadline timestamptz,
  reference_url text,
  allow_text boolean not null default true,
  allow_images boolean not null default false,
  allow_resubmit boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- exams
create table public.exams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'exam' check (kind in ('quiz', 'exam')),
  mode text not null default 'group' check (mode in ('group', 'individual')),
  subject text,
  topic text,
  instructions text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  duration_minutes int check (duration_minutes is null or duration_minutes > 0),
  window_start timestamptz,
  window_end timestamptz,
  attempt_limit int not null default 1 check (attempt_limit >= 1),
  count_policy text not null default 'first' check (count_policy in ('first', 'best')),
  negative_marks numeric not null default 0 check (negative_marks >= 0 and negative_marks <= 1),
  result_visibility text not null default 'full' check (result_visibility in ('hidden', 'score', 'full')),
  results_after_close boolean not null default true,
  leaderboard_visible boolean not null default true,
  shuffle boolean not null default false,
  current_version int not null default 1,
  created_at timestamptz not null default now(),
  constraint group_exam_needs_window check (
    mode <> 'group' or status = 'draft' or (window_start is not null and window_end is not null and duration_minutes is not null)
  ),
  constraint window_order check (window_start is null or window_end is null or window_end > window_start)
);

create table public.exam_versions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  version_no int not null,
  created_at timestamptz not null default now(),
  unique (exam_id, version_no)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.exam_versions(id) on delete cascade,
  position int not null,
  body text not null,
  marks numeric not null default 1 check (marks > 0)
);
create index questions_version_idx on public.questions (version_id, position);

create table public.options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  position int not null,
  body text not null
);
create index options_question_idx on public.options (question_id, position);

-- Answer keys live apart so no student policy can ever reach them.
create table public.question_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  option_id uuid not null references public.options(id) on delete cascade
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  version_id uuid not null references public.exam_versions(id),
  student_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('competitive', 'practice', 'selfpaced')),
  started_at timestamptz not null default now(),
  deadline_at timestamptz,
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  score numeric,
  correct int,
  wrong int,
  skipped int,
  time_taken_s int,
  question_order uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index attempts_exam_idx on public.attempts (exam_id, mode);
create index attempts_student_idx on public.attempts (student_id, exam_id);
create index attempts_open_idx on public.attempts (deadline_at) where status = 'in_progress';

create table public.attempt_answers (
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  option_id uuid references public.options(id) on delete set null,
  answered_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table public.exam_overrides (
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  extra_attempts int not null default 0 check (extra_attempts >= 0),
  window_end timestamptz,
  primary key (exam_id, student_id)
);

-- ---------------------------------------------------------------- one assignment system for all content
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid references public.resources(id) on delete cascade,
  exam_id uuid references public.exams(id) on delete cascade,
  homework_id uuid references public.homework(id) on delete cascade,
  notice_id uuid references public.notices(id) on delete cascade,
  target_type text not null check (target_type in ('all', 'group', 'student')),
  group_id uuid references public.groups(id) on delete cascade,
  student_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint exactly_one_item check (
    (resource_id is not null)::int + (exam_id is not null)::int + (homework_id is not null)::int + (notice_id is not null)::int = 1
  ),
  constraint target_matches check (
    (target_type = 'all' and group_id is null and student_id is null) or
    (target_type = 'group' and group_id is not null and student_id is null) or
    (target_type = 'student' and student_id is not null and group_id is null)
  )
);
create index assignments_resource_idx on public.assignments (resource_id) where resource_id is not null;
create index assignments_exam_idx on public.assignments (exam_id) where exam_id is not null;
create index assignments_homework_idx on public.assignments (homework_id) where homework_id is not null;
create index assignments_notice_idx on public.assignments (notice_id) where notice_id is not null;
create index assignments_group_idx on public.assignments (group_id) where group_id is not null;
create index assignments_student_idx on public.assignments (student_id) where student_id is not null;
create unique index assignments_unique_target on public.assignments (
  coalesce(resource_id, exam_id, homework_id, notice_id), target_type,
  coalesce(group_id, student_id, '00000000-0000-0000-0000-000000000000'::uuid)
);

-- ---------------------------------------------------------------- homework submissions
create table public.homework_submissions (
  id uuid primary key default gen_random_uuid(),
  homework_id uuid not null references public.homework(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  attempt_no int not null default 1,
  body text,
  image_paths text[] not null default '{}',
  drive_url text,
  status text not null default 'submitted' check (status in ('submitted', 'reviewed')),
  feedback text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (homework_id, student_id, attempt_no)
);
create index homework_sub_student_idx on public.homework_submissions (student_id);

-- ---------------------------------------------------------------- problem box
create table public.problems (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  subject text,
  body text not null,
  image_path text,
  status text not null default 'pending' check (status in ('pending', 'answered')),
  archived_at timestamptz,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index problems_status_idx on public.problems (status, created_at desc);
create index problems_student_idx on public.problems (student_id, created_at desc);

create table public.problem_replies (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems(id) on delete cascade,
  body text not null,
  image_path text,
  created_at timestamptz not null default now()
);
create index problem_replies_problem_idx on public.problem_replies (problem_id);

-- ---------------------------------------------------------------- lecture calendar (not attendance)
create table public.lecture_sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  lecture_date date not null,
  topic text,
  note text,
  created_at timestamptz not null default now(),
  unique (group_id, lecture_date)
);

-- ---------------------------------------------------------------- misc
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  summary text not null,
  link text,
  created_at timestamptz not null default now()
);
create index activity_log_created_idx on public.activity_log (created_at desc);

create table public.login_attempts (
  id bigint generated always as identity primary key,
  student_code text,
  ip text,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);
create index login_attempts_code_idx on public.login_attempts (student_code, created_at desc);
create index login_attempts_ip_idx on public.login_attempts (ip, created_at desc);

create table public.settings (
  id int primary key default 1 check (id = 1),
  tuition_name text not null default 'My Tuition',
  default_duration_minutes int not null default 30,
  default_negative_marks numeric not null default 0,
  default_result_visibility text not null default 'full' check (default_result_visibility in ('hidden', 'score', 'full'))
);
insert into public.settings (id) values (1);

-- ===== supabase/migrations/0002_rls.sql =====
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

-- ===== supabase/migrations/0003_exam_engine.sql =====
-- Exam engine. Every rule that must not be bypassed (deadlines, attempt limits, marking,
-- ranking, answer-key secrecy) lives here, not in the browser.

-- ---------------------------------------------------------------- teacher: save questions (versioned)
-- p_questions: [{"body":"...","marks":1,"options":["a","b","c","d"],"correct":2}, ...]
-- If attempts already exist on the current version, a NEW version is created so history never changes.
create or replace function public.save_exam_questions(p_exam uuid, p_questions jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_cur int; v_ver uuid; v_used boolean;
  q jsonb; o text; v_qid uuid; v_oid uuid; v_correct_oid uuid;
  qpos int := 0; opos int; v_marks numeric; v_idx int;
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_questions) <> 'array' then raise exception 'questions must be an array'; end if;

  select current_version into v_cur from public.exams where id = p_exam for update;
  if not found then raise exception 'exam not found'; end if;

  select id into v_ver from public.exam_versions where exam_id = p_exam and version_no = v_cur;
  if v_ver is null then
    insert into public.exam_versions (exam_id, version_no) values (p_exam, v_cur) returning id into v_ver;
  end if;

  select exists (select 1 from public.attempts where version_id = v_ver) into v_used;
  if v_used then
    v_cur := v_cur + 1;
    insert into public.exam_versions (exam_id, version_no) values (p_exam, v_cur) returning id into v_ver;
    update public.exams set current_version = v_cur where id = p_exam;
  else
    delete from public.questions where version_id = v_ver;
  end if;

  for q in select * from jsonb_array_elements(p_questions) loop
    qpos := qpos + 1;
    if coalesce(trim(q->>'body'), '') = '' then raise exception 'question % has no text', qpos; end if;
    if jsonb_typeof(q->'options') <> 'array' or jsonb_array_length(q->'options') < 2 then
      raise exception 'question % needs at least 2 options', qpos;
    end if;
    v_idx := (q->>'correct')::int;
    if v_idx is null or v_idx < 0 or v_idx >= jsonb_array_length(q->'options') then
      raise exception 'question % has no valid correct option', qpos;
    end if;
    v_marks := coalesce((q->>'marks')::numeric, 1);
    if v_marks <= 0 then raise exception 'question % marks must be positive', qpos; end if;

    insert into public.questions (version_id, position, body, marks)
    values (v_ver, qpos, trim(q->>'body'), v_marks) returning id into v_qid;

    opos := 0;
    for o in select jsonb_array_elements_text(q->'options') loop
      if trim(o) = '' then raise exception 'question % has an empty option', qpos; end if;
      insert into public.options (question_id, position, body) values (v_qid, opos, trim(o)) returning id into v_oid;
      if opos = v_idx then v_correct_oid := v_oid; end if;
      opos := opos + 1;
    end loop;
    insert into public.question_keys (question_id, option_id) values (v_qid, v_correct_oid);
  end loop;
  return v_ver;
end $$;

-- Copy an exam (settings and current questions) into a fresh draft with no window and no assignments.
create or replace function public.duplicate_exam(p_exam uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e public.exams; v_new uuid; v_ver uuid; v_src uuid;
  q record; o record; v_qid uuid; v_oid uuid; v_key uuid;
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  select * into e from public.exams where id = p_exam;
  if not found then raise exception 'exam not found'; end if;

  insert into public.exams (title, kind, mode, subject, topic, instructions, status, duration_minutes,
    attempt_limit, count_policy, negative_marks, result_visibility, results_after_close, leaderboard_visible, shuffle)
  values (e.title || ' (copy)', e.kind, e.mode, e.subject, e.topic, e.instructions, 'draft', e.duration_minutes,
    e.attempt_limit, e.count_policy, e.negative_marks, e.result_visibility, e.results_after_close, e.leaderboard_visible, e.shuffle)
  returning id into v_new;

  insert into public.exam_versions (exam_id, version_no) values (v_new, 1) returning id into v_ver;
  select id into v_src from public.exam_versions where exam_id = p_exam and version_no = e.current_version;

  for q in select * from public.questions where version_id = v_src order by position loop
    insert into public.questions (version_id, position, body, marks) values (v_ver, q.position, q.body, q.marks) returning id into v_qid;
    select option_id into v_key from public.question_keys where question_id = q.id;
    for o in select * from public.options where question_id = q.id order by position loop
      insert into public.options (question_id, position, body) values (v_qid, o.position, o.body) returning id into v_oid;
      if o.id = v_key then insert into public.question_keys (question_id, option_id) values (v_qid, v_oid); end if;
    end loop;
  end loop;
  return v_new;
end $$;

-- ---------------------------------------------------------------- marking
create or replace function public.finalize_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.attempts; e public.exams; v_end timestamptz;
  v_score numeric; v_correct int; v_wrong int; v_skipped int; v_name text;
begin
  select * into a from public.attempts where id = p_attempt for update;
  if not found or a.status = 'submitted' then return; end if;
  select * into e from public.exams where id = a.exam_id;

  v_end := now();
  if a.deadline_at is not null and v_end > a.deadline_at then v_end := a.deadline_at; end if;

  select
    coalesce(sum(case
      when aa.option_id = qk.option_id then q.marks
      when aa.option_id is not null then -q.marks * e.negative_marks
      else 0 end), 0),
    count(*) filter (where aa.option_id = qk.option_id),
    count(*) filter (where aa.option_id is not null and aa.option_id <> qk.option_id),
    count(*) filter (where aa.option_id is null)
  into v_score, v_correct, v_wrong, v_skipped
  from public.questions q
  join public.question_keys qk on qk.question_id = q.id
  left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
  where q.version_id = a.version_id;

  update public.attempts set
    status = 'submitted', submitted_at = v_end, score = v_score,
    correct = v_correct, wrong = v_wrong, skipped = v_skipped,
    time_taken_s = greatest(0, extract(epoch from (v_end - a.started_at))::int)
  where id = a.id;

  select full_name into v_name from public.profiles where id = a.student_id;
  perform public.log_activity(a.student_id, 'exam',
    coalesce(v_name, 'A student') || ' finished ' || e.title || case a.mode when 'practice' then ' (practice)' else '' end,
    '/teacher/exams/' || e.id || '/results');
end $$;

create or replace function public.finalize_expired_attempts() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from public.attempts where status = 'in_progress' and deadline_at is not null and deadline_at < now() loop
    perform public.finalize_attempt(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.finalize_my_expired() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.attempts
           where student_id = auth.uid() and status = 'in_progress' and deadline_at is not null and deadline_at < now() loop
    perform public.finalize_attempt(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------- student: start / answer / submit
create or replace function public.start_attempt(p_exam uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e public.exams; ov public.exam_overrides; uid uuid := auth.uid();
  v_mode text; v_end timestamptz; v_used int; v_limit int; v_ver uuid;
  v_deadline timestamptz; v_id uuid; v_order uuid[];
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into e from public.exams where id = p_exam and status = 'published';
  if not found or not public.assigned_to_me(p_exam => p_exam) then raise exception 'not_allowed'; end if;

  perform public.finalize_my_expired();

  select id into v_id from public.attempts
   where exam_id = p_exam and student_id = uid and status = 'in_progress'
   order by started_at desc limit 1;
  if v_id is not null then return v_id; end if;

  select * into ov from public.exam_overrides where exam_id = p_exam and student_id = uid;
  v_end := greatest(e.window_end, ov.window_end);

  if e.window_start is not null and now() < e.window_start then raise exception 'not_started'; end if;
  if v_end is not null and now() > v_end then
    v_mode := 'practice';
  elsif e.mode = 'group' then
    v_mode := 'competitive';
  else
    v_mode := 'selfpaced';
  end if;

  if v_mode <> 'practice' then
    select count(*) into v_used from public.attempts where exam_id = p_exam and student_id = uid and mode = v_mode;
    v_limit := e.attempt_limit + coalesce(ov.extra_attempts, 0);
    if v_used >= v_limit then raise exception 'attempt_limit'; end if;
  end if;

  select id into v_ver from public.exam_versions where exam_id = p_exam and version_no = e.current_version;
  if v_ver is null or not exists (select 1 from public.questions where version_id = v_ver) then
    raise exception 'no_questions';
  end if;

  if e.duration_minutes is not null then v_deadline := clock_timestamp() + make_interval(mins => e.duration_minutes); end if;
  if v_mode <> 'practice' and v_end is not null then
    v_deadline := least(coalesce(v_deadline, v_end), v_end);
  end if;

  select array_agg(id order by case when e.shuffle then random() else position end)
    into v_order from public.questions where version_id = v_ver;

  insert into public.attempts (exam_id, version_id, student_id, mode, started_at, deadline_at, question_order)
  values (p_exam, v_ver, uid, v_mode, clock_timestamp(), v_deadline, v_order) returning id into v_id;
  return v_id;
end $$;

-- Returns 'ok' or 'time_up' (the attempt is finalized at the deadline; late answers are never stored).
create or replace function public.save_answer(p_attempt uuid, p_question uuid, p_option uuid) returns text
language plpgsql security definer set search_path = public as $$
declare a public.attempts;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into a from public.attempts where id = p_attempt and student_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
  if a.status <> 'in_progress' then return 'time_up'; end if;
  if a.deadline_at is not null and now() > a.deadline_at then
    perform public.finalize_attempt(a.id);
    return 'time_up';
  end if;
  if not exists (select 1 from public.questions where id = p_question and version_id = a.version_id) then
    raise exception 'bad_question';
  end if;
  if p_option is not null and not exists (select 1 from public.options where id = p_option and question_id = p_question) then
    raise exception 'bad_option';
  end if;
  insert into public.attempt_answers (attempt_id, question_id, option_id)
  values (p_attempt, p_question, p_option)
  on conflict (attempt_id, question_id) do update set option_id = excluded.option_id, answered_at = now();
  return 'ok';
end $$;

create or replace function public.submit_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.attempts where id = p_attempt and student_id = auth.uid()) then
    raise exception 'not_found';
  end if;
  perform public.finalize_attempt(p_attempt);
end $$;

-- ---------------------------------------------------------------- student: reading papers and results
-- Questions without answer keys, only while the attempt is in progress.
create or replace function public.get_attempt_paper(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.attempts; e public.exams; v_questions jsonb;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into a from public.attempts where id = p_attempt and student_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
  if a.status = 'in_progress' and a.deadline_at is not null and now() > a.deadline_at then
    perform public.finalize_attempt(a.id);
    select * into a from public.attempts where id = p_attempt;
  end if;
  select * into e from public.exams where id = a.exam_id;

  if a.status = 'in_progress' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'body', q.body, 'marks', q.marks,
      'selected', aa.option_id,
      'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position)
                  from public.options o where o.question_id = q.id)
    ) order by array_position(a.question_order, q.id)), '[]'::jsonb)
    into v_questions
    from public.questions q
    left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
    where q.version_id = a.version_id;
  else
    v_questions := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'attempt', jsonb_build_object('id', a.id, 'exam_id', a.exam_id, 'mode', a.mode, 'status', a.status,
                                  'started_at', a.started_at, 'deadline_at', a.deadline_at),
    'exam', jsonb_build_object('title', e.title, 'instructions', e.instructions, 'kind', e.kind),
    'questions', v_questions);
end $$;

-- What a viewer may see of a finished attempt: 'none' | 'score' | 'full'
create or replace function public.result_level(a public.attempts) returns text
language plpgsql stable security definer set search_path = public as $$
declare e public.exams;
begin
  if public.is_teacher() then return 'full'; end if;
  select * into e from public.exams where id = a.exam_id;
  if a.status <> 'submitted' then return 'none'; end if;
  if a.mode = 'practice' then return 'full'; end if;
  if e.result_visibility = 'hidden' then return 'none'; end if;
  if a.mode = 'competitive' and e.results_after_close and e.window_end is not null and now() <= e.window_end then
    return 'none';
  end if;
  return e.result_visibility;
end $$;

create or replace function public.my_attempts(p_exam uuid default null)
returns table (
  id uuid, exam_id uuid, exam_title text, mode text, status text, started_at timestamptz,
  submitted_at timestamptz, time_taken_s int, score numeric, correct int, wrong int, skipped int,
  total_marks numeric, level text
)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_student() then return; end if;
  perform public.finalize_my_expired();
  return query
  select a.id, a.exam_id, e.title, a.mode, a.status, a.started_at, a.submitted_at,
    case when lvl.l <> 'none' then a.time_taken_s end,
    case when lvl.l <> 'none' then a.score end,
    case when lvl.l = 'full' then a.correct end,
    case when lvl.l = 'full' then a.wrong end,
    case when lvl.l = 'full' then a.skipped end,
    (select coalesce(sum(q.marks), 0) from public.questions q where q.version_id = a.version_id),
    lvl.l
  from public.attempts a
  join public.exams e on e.id = a.exam_id
  cross join lateral (select public.result_level(a) as l) lvl
  where a.student_id = auth.uid() and (p_exam is null or a.exam_id = p_exam)
  order by a.started_at desc;
end $$;

-- Full answer sheet (teacher: any attempt; student: own attempt, if the exam's visibility rules allow).
create or replace function public.get_attempt_review(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.attempts; e public.exams; v_level text; v_name text; v_questions jsonb; v_total numeric;
begin
  select * into a from public.attempts where id = p_attempt;
  if not found then raise exception 'not_found'; end if;
  if not public.is_teacher() and (not public.is_active_student() or a.student_id <> auth.uid()) then
    raise exception 'not_found';
  end if;
  if a.status = 'in_progress' and a.deadline_at is not null and now() > a.deadline_at then
    perform public.finalize_attempt(a.id);
    select * into a from public.attempts where id = p_attempt;
  end if;
  select * into e from public.exams where id = a.exam_id;
  select full_name into v_name from public.profiles where id = a.student_id;
  v_level := public.result_level(a);
  select coalesce(sum(marks), 0) into v_total from public.questions where version_id = a.version_id;

  if v_level = 'full' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'position', q.position, 'body', q.body, 'marks', q.marks,
      'selected', aa.option_id, 'correct', qk.option_id,
      'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position)
                  from public.options o where o.question_id = q.id)
    ) order by array_position(a.question_order, q.id)), '[]'::jsonb)
    into v_questions
    from public.questions q
    join public.question_keys qk on qk.question_id = q.id
    left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
    where q.version_id = a.version_id;
  else
    v_questions := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'level', v_level,
    'exam', jsonb_build_object('id', e.id, 'title', e.title, 'negative_marks', e.negative_marks),
    'student', case when public.is_teacher() then jsonb_build_object('id', a.student_id, 'name', v_name) end,
    'attempt', jsonb_build_object(
      'id', a.id, 'mode', a.mode, 'status', a.status, 'started_at', a.started_at, 'submitted_at', a.submitted_at,
      'time_taken_s', case when v_level <> 'none' then a.time_taken_s end,
      'score', case when v_level <> 'none' then a.score end,
      'correct', case when v_level = 'full' then a.correct end,
      'wrong', case when v_level = 'full' then a.wrong end,
      'skipped', case when v_level = 'full' then a.skipped end,
      'total_marks', v_total),
    'questions', v_questions);
end $$;

-- ---------------------------------------------------------------- leaderboard (competitive attempts only)
create or replace function public.exam_leaderboard(p_exam uuid)
returns table (
  rank bigint, student_id uuid, student_name text, score numeric, time_taken_s int,
  attempt_id uuid, total_marks numeric, is_me boolean
)
language plpgsql security definer set search_path = public as $$
declare e public.exams; v_teacher boolean := public.is_teacher();
begin
  select * into e from public.exams where id = p_exam;
  if not found then return; end if;
  if not v_teacher then
    if not public.is_active_student() or e.status <> 'published' or not public.assigned_to_me(p_exam => p_exam) then return; end if;
    if e.mode <> 'group' or not e.leaderboard_visible or e.result_visibility = 'hidden' then return; end if;
    if e.results_after_close and (e.window_end is null or now() <= e.window_end) then return; end if;
  end if;

  return query
  with chosen as (
    select distinct on (a.student_id) a.*
    from public.attempts a
    where a.exam_id = p_exam and a.mode = 'competitive' and a.status = 'submitted'
    order by a.student_id,
      case when e.count_policy = 'first' then extract(epoch from a.started_at) end asc nulls last,
      a.score desc, a.time_taken_s asc
  )
  select rank() over (order by c.score desc, c.time_taken_s asc), c.student_id, p.full_name, c.score, c.time_taken_s,
    c.id, (select coalesce(sum(q.marks), 0) from public.questions q where q.version_id = c.version_id),
    (c.student_id = auth.uid())
  from chosen c join public.profiles p on p.id = c.student_id
  order by 1, c.time_taken_s, p.full_name;
end $$;

-- ---------------------------------------------------------------- teacher reports
create or replace function public.exam_roster(p_exam uuid)
returns table (student_id uuid, full_name text, student_code text, submitted boolean, in_progress boolean, practice_attempts bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  return query
  select distinct p.id, p.full_name, p.student_code,
    exists (select 1 from public.attempts a where a.exam_id = p_exam and a.student_id = p.id
            and a.mode in ('competitive', 'selfpaced') and a.status = 'submitted'),
    exists (select 1 from public.attempts a where a.exam_id = p_exam and a.student_id = p.id and a.status = 'in_progress'),
    (select count(*) from public.attempts a where a.exam_id = p_exam and a.student_id = p.id and a.mode = 'practice')
  from public.assignments s, lateral public.assignment_recipients(s) r
  join public.profiles p on p.id = r
  where s.exam_id = p_exam
  order by p.full_name;
end $$;

create or replace function public.homework_roster(p_homework uuid)
returns table (student_id uuid, full_name text, student_code text, submission_id uuid, status text, submitted_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  return query
  select distinct on (p.id) p.id, p.full_name, p.student_code, hs.id, hs.status, hs.created_at
  from public.assignments s, lateral public.assignment_recipients(s) r
  join public.profiles p on p.id = r
  left join lateral (select x.* from public.homework_submissions x
                      where x.homework_id = p_homework and x.student_id = p.id order by x.attempt_no desc limit 1) hs on true
  where s.homework_id = p_homework
  order by p.id;
end $$;

create or replace function public.exam_question_stats(p_exam uuid)
returns table (qpos int, body text, attempts bigint, correct bigint, wrong bigint, skipped bigint)
language plpgsql security definer set search_path = public as $$
declare v_ver uuid;
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  select a.version_id into v_ver from public.attempts a
   where a.exam_id = p_exam and a.status = 'submitted' and a.mode <> 'practice'
   order by a.started_at desc limit 1;
  if v_ver is null then return; end if;
  return query
  select q.position, q.body,
    (select count(*) from public.attempts a where a.version_id = v_ver and a.status = 'submitted' and a.mode <> 'practice'),
    count(aa.attempt_id) filter (where aa.option_id = qk.option_id),
    count(aa.attempt_id) filter (where aa.option_id is not null and aa.option_id <> qk.option_id),
    (select count(*) from public.attempts a where a.version_id = v_ver and a.status = 'submitted' and a.mode <> 'practice')
      - count(aa.attempt_id) filter (where aa.option_id is not null)
  from public.questions q
  join public.question_keys qk on qk.question_id = q.id
  left join public.attempt_answers aa on aa.question_id = q.id
    and aa.attempt_id in (select a.id from public.attempts a where a.version_id = v_ver and a.status = 'submitted' and a.mode <> 'practice')
  where q.version_id = v_ver
  group by q.id, q.position, q.body, qk.option_id
  order by q.position;
end $$;

-- ---------------------------------------------------------------- homework submission (deadline + resubmission rules)
create or replace function public.submit_homework(p_homework uuid, p_body text, p_images text[], p_drive_url text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h public.homework; uid uuid := auth.uid(); v_last public.homework_submissions; v_id uuid;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into h from public.homework where id = p_homework;
  if not found or not public.assigned_to_me(p_homework => p_homework) then raise exception 'not_allowed'; end if;
  if h.deadline is not null and now() > h.deadline then raise exception 'deadline_passed'; end if;
  if coalesce(trim(p_body), '') = '' and coalesce(array_length(p_images, 1), 0) = 0 and coalesce(trim(p_drive_url), '') = '' then
    raise exception 'empty_submission';
  end if;
  if not h.allow_images and coalesce(array_length(p_images, 1), 0) > 0 then raise exception 'images_not_allowed'; end if;
  if coalesce(array_length(p_images, 1), 0) > 0 and exists (
       select 1 from unnest(p_images) x where split_part(x, '/', 1) <> uid::text) then
    raise exception 'bad_image_path';
  end if;

  select * into v_last from public.homework_submissions where homework_id = p_homework and student_id = uid
   order by attempt_no desc limit 1;
  if found and not h.allow_resubmit then raise exception 'resubmit_not_allowed'; end if;

  insert into public.homework_submissions (homework_id, student_id, attempt_no, body, image_paths, drive_url)
  values (p_homework, uid, coalesce(v_last.attempt_no, 0) + 1, nullif(trim(p_body), ''), coalesce(p_images, '{}'),
          nullif(trim(p_drive_url), ''))
  returning id into v_id;
  return v_id;
end $$;

-- Attempts left and the effective closing time for the calling student (teacher exceptions included).
create or replace function public.exam_status_for_me(p_exam uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.exams; ov public.exam_overrides; v_end timestamptz; v_mode text; v_used int;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into e from public.exams where id = p_exam and status = 'published';
  if not found or not public.assigned_to_me(p_exam => p_exam) then raise exception 'not_allowed'; end if;
  select * into ov from public.exam_overrides where exam_id = p_exam and student_id = auth.uid();
  v_end := greatest(e.window_end, ov.window_end);
  v_mode := case e.mode when 'group' then 'competitive' else 'selfpaced' end;
  select count(*) into v_used from public.attempts where exam_id = p_exam and student_id = auth.uid() and mode = v_mode;
  return jsonb_build_object(
    'attempts_left', greatest(0, e.attempt_limit + coalesce(ov.extra_attempts, 0) - v_used),
    'effective_end', v_end);
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function
  public.finalize_attempt(uuid), public.finalize_expired_attempts(), public.finalize_my_expired(),
  public.log_activity(uuid, text, text, text), public.notify_teacher(text, text, text),
  public.assignment_recipients(public.assignments)
from authenticated;

-- ---------------------------------------------------------------- background job (Supabase has pg_cron)
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('tutorly-finalize-attempts', '* * * * *', 'select public.finalize_expired_attempts()');
exception when others then
  raise notice 'pg_cron not available (%). Expired attempts are still finalized on read.', sqlerrm;
end $$;

-- ===== supabase/migrations/0004_storage.sql =====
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

-- Trigger functions never need to be callable through the API.
revoke execute on function
  public.trg_homework_reviewed(), public.trg_homework_submitted(), public.trg_notify_assignment(),
  public.trg_notify_exam_published(), public.trg_problem_created(), public.trg_problem_replied()
from authenticated, anon, public;
-- Newer Supabase projects do not auto-grant table access to the API roles. RLS still decides which rows are visible.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to service_role;
-- keep these internal
revoke all on public.login_attempts from authenticated, anon;
revoke execute on function
  public.finalize_attempt(uuid), public.finalize_expired_attempts(), public.finalize_my_expired(),
  public.log_activity(uuid, text, text, text), public.notify_teacher(text, text, text),
  public.assignment_recipients(public.assignments)
from authenticated, anon, public;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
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
-- Phase 1: groups become batches (the table keeps its name so nothing breaks), enrollment history, audit log.

-- 1) Batch details
alter table public.groups
  add column if not exists subject text,
  add column if not exists starts_on date,
  add column if not exists ends_on date,
  add column if not exists schedule_note text;
alter table public.groups add constraint groups_dates_chk check (ends_on is null or starts_on is null or ends_on >= starts_on);

-- 2) Enrollment history: one row per join / leave / transfer event, never deleted.
create table public.batch_enrollments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete restrict,
  event text not null check (event in ('joined','left','transferred_in','transferred_out')),
  note text,
  at timestamptz not null default now()
);
create index batch_enrollments_student_idx on public.batch_enrollments (student_id, at desc);
create index batch_enrollments_group_idx on public.batch_enrollments (group_id, at desc);

-- 3) Audit log: append-only record of sensitive teacher actions.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);

alter table public.batch_enrollments enable row level security;
alter table public.audit_logs enable row level security;

create policy teacher_all on public.batch_enrollments for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy student_read_enrollments on public.batch_enrollments for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));
create policy teacher_read_audit on public.audit_logs for select to authenticated
  using (public.is_teacher());

-- Nobody edits history through the API; rows are written by triggers and log_audit().
revoke insert, update, delete on public.batch_enrollments from authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke usage on sequence public.audit_logs_id_seq from authenticated;

-- 4) Backfill the history from the current memberships.
insert into public.batch_enrollments (group_id, student_id, event, at)
  select group_id, student_id, 'joined', joined_at from public.group_members;
insert into public.batch_enrollments (group_id, student_id, event, at)
  select group_id, student_id, 'left', left_at from public.group_members where left_at is not null;

-- 5) Triggers
create function public.trg_enrollment_log() returns trigger language plpgsql security definer set search_path = public as $$
declare note text := nullif(current_setting('app.enroll_note', true), '');
begin
  if tg_op = 'INSERT' then
    insert into batch_enrollments (group_id, student_id, event, note)
      values (new.group_id, new.student_id, case when note = 'transfer' then 'transferred_in' else 'joined' end, case when note = 'transfer' then null else note end);
  elsif old.left_at is null and new.left_at is not null then
    insert into batch_enrollments (group_id, student_id, event, note, at)
      values (new.group_id, new.student_id, case when note = 'transfer' then 'transferred_out' else 'left' end, case when note = 'transfer' then null else note end, new.left_at);
  elsif old.left_at is not null and new.left_at is null then
    insert into batch_enrollments (group_id, student_id, event, note)
      values (new.group_id, new.student_id, case when note = 'transfer' then 'transferred_in' else 'joined' end, case when note = 'transfer' then null else note end);
  end if;
  return null;
end $$;
create trigger group_members_enrollment_log after insert or update on public.group_members
  for each row execute function public.trg_enrollment_log();

create function public.trg_audit_profile_status() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'student' and old.status is distinct from new.status then
    insert into audit_logs (actor, action, entity, entity_id, details)
      values (auth.uid(), 'student.status_changed', 'student', new.id, jsonb_build_object('from', old.status, 'to', new.status, 'student_code', new.student_code));
  end if;
  return null;
end $$;
create trigger profiles_audit_status after update on public.profiles
  for each row execute function public.trg_audit_profile_status();

create function public.trg_audit_group_archive() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (old.archived_at is null) is distinct from (new.archived_at is null) then
    insert into audit_logs (actor, action, entity, entity_id, details)
      values (auth.uid(), case when new.archived_at is null then 'batch.restored' else 'batch.archived' end, 'batch', new.id, jsonb_build_object('name', new.name));
  end if;
  return null;
end $$;
create trigger groups_audit_archive after update on public.groups
  for each row execute function public.trg_audit_group_archive();

revoke execute on function public.trg_enrollment_log(), public.trg_audit_profile_status(), public.trg_audit_group_archive()
  from authenticated, anon, public;

-- 6) Teacher-only helpers
create function public.log_audit(p_action text, p_entity text, p_entity_id uuid, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'Teacher only'; end if;
  insert into audit_logs (actor, action, entity, entity_id, details)
    values (auth.uid(), left(p_action, 80), left(p_entity, 40), p_entity_id, coalesce(p_details, '{}'::jsonb));
end $$;

create function public.transfer_student(p_student uuid, p_from uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'Teacher only'; end if;
  if p_from = p_to then raise exception 'Choose a different batch'; end if;
  if not exists (select 1 from group_members where group_id = p_from and student_id = p_student and left_at is null) then
    raise exception 'Student is not in the source batch';
  end if;
  if not exists (select 1 from groups where id = p_to and archived_at is null) then
    raise exception 'Target batch not found or archived';
  end if;
  perform set_config('app.enroll_note', 'transfer', true);
  update group_members set left_at = now() where group_id = p_from and student_id = p_student and left_at is null;
  insert into group_members (group_id, student_id) values (p_to, p_student)
    on conflict (group_id, student_id) do update set left_at = null, joined_at = now();
  perform set_config('app.enroll_note', '', true);
  insert into audit_logs (actor, action, entity, entity_id, details)
    values (auth.uid(), 'batch.student_transferred', 'student', p_student, jsonb_build_object('from', p_from, 'to', p_to));
end $$;
revoke execute on function public.log_audit(text, text, uuid, jsonb), public.transfer_student(uuid, uuid, uuid) from anon, public;
grant execute on function public.log_audit(text, text, uuid, jsonb), public.transfer_student(uuid, uuid, uuid) to authenticated;
-- Hard-deleting a student ("delete all records") must also remove their enrollment history.
alter table public.batch_enrollments drop constraint batch_enrollments_student_id_fkey;
alter table public.batch_enrollments add constraint batch_enrollments_student_id_fkey
  foreign key (student_id) references public.profiles(id) on delete cascade;

-- A student may see the name/schedule of batches they were ever enrolled in (for their academic history).
create policy student_read_past_groups on public.groups for select to authenticated
  using (public.is_active_student() and id in (
    select group_id from public.batch_enrollments where student_id = (select auth.uid())));
-- Phase 2: reusable curriculum (course > chapter > topic) and per-batch syllabus coverage.
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  subject text,
  description text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index chapters_course_idx on public.chapters (course_id, position);
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index topics_chapter_idx on public.topics (chapter_id, position);

alter table public.groups add column course_id uuid references public.courses(id) on delete set null;
create index groups_course_idx on public.groups (course_id);

-- Which topics a batch has covered so far.
create table public.topic_progress (
  group_id uuid not null references public.groups(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  covered_on date not null default current_date,
  note text,
  primary key (group_id, topic_id)
);
create index topic_progress_topic_idx on public.topic_progress (topic_id);

alter table public.courses enable row level security;
alter table public.chapters enable row level security;
alter table public.topics enable row level security;
alter table public.topic_progress enable row level security;

create policy teacher_all on public.courses for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.chapters for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.topics for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.topic_progress for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

-- Students see the curriculum of the course used by a batch they are in (groups RLS already limits that).
create policy student_read_courses on public.courses for select to authenticated
  using (public.is_active_student() and id in (select course_id from public.groups where course_id is not null));
create policy student_read_chapters on public.chapters for select to authenticated
  using (public.is_active_student() and course_id in (select course_id from public.groups where course_id is not null));
create policy student_read_topics on public.topics for select to authenticated
  using (public.is_active_student() and chapter_id in (select id from public.chapters));
create policy student_read_progress on public.topic_progress for select to authenticated
  using (public.is_active_student() and group_id in (select public.my_group_ids()));
-- Phase 3: class sessions (extends lecture_sessions), recurring schedules, topics/summary per session, attendance.

alter table public.lecture_sessions
  add column status text not null default 'held' check (status in ('scheduled','held','cancelled','makeup')),
  add column start_time time,
  add column duration_min int check (duration_min is null or duration_min between 5 and 600),
  add column cancel_reason text;
create index lecture_sessions_group_date_idx on public.lecture_sessions (group_id, lecture_date);

create table public.session_topics (
  session_id uuid not null references public.lecture_sessions(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  primary key (session_id, topic_id)
);
create index session_topics_topic_idx on public.session_topics (topic_id);

create table public.session_summaries (
  session_id uuid primary key references public.lecture_sessions(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  published boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.class_schedules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),   -- 0 = Sunday
  start_time time not null,
  duration_min int not null default 60 check (duration_min between 5 and 600),
  unique (group_id, weekday, start_time)
);
create index class_schedules_group_idx on public.class_schedules (group_id);

create table public.attendance (
  session_id uuid not null references public.lecture_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('present','absent','late','excused')),
  note text check (note is null or char_length(note) <= 200),
  marked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, student_id)
);
create index attendance_student_idx on public.attendance (student_id);

alter table public.session_topics enable row level security;
alter table public.session_summaries enable row level security;
alter table public.class_schedules enable row level security;
alter table public.attendance enable row level security;

create policy teacher_all on public.session_topics for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.session_summaries for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.class_schedules for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.attendance for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

create policy student_read_session_topics on public.session_topics for select to authenticated
  using (public.is_active_student() and session_id in (select id from public.lecture_sessions));
create policy student_read_summaries on public.session_summaries for select to authenticated
  using (public.is_active_student() and published and session_id in (select id from public.lecture_sessions));
create policy student_read_schedules on public.class_schedules for select to authenticated
  using (public.is_active_student() and group_id in (select public.my_group_ids()));
create policy student_read_attendance on public.attendance for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));

-- Students never change attendance; teacher changes go through save_attendance() so they are audited.
revoke insert, update, delete on public.attendance from authenticated;

create function public.trg_attendance_audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status is distinct from new.status then
    insert into audit_logs (actor, action, entity, entity_id, details)
      values (auth.uid(), 'attendance.corrected', 'student', new.student_id,
              jsonb_build_object('session_id', new.session_id, 'from', old.status, 'to', new.status));
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger attendance_audit before update on public.attendance
  for each row execute function public.trg_attendance_audit();
revoke execute on function public.trg_attendance_audit() from authenticated, anon, public;

-- Mark a whole class in one call: p_rows = [{"student_id": "...", "status": "present", "note": null}, ...]
create function public.save_attendance(p_session uuid, p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare r jsonb; n int := 0; v_group uuid; v_status text;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  select group_id into v_group from lecture_sessions where id = p_session;
  if v_group is null then raise exception 'not_found'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 300 then raise exception 'bad_rows'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_status := r->>'status';
    if v_status not in ('present','absent','late','excused') then raise exception 'bad_status'; end if;
    if not exists (select 1 from group_members gm where gm.group_id = v_group and gm.student_id = (r->>'student_id')::uuid) then
      raise exception 'not_a_member';
    end if;
    insert into attendance (session_id, student_id, status, note)
      values (p_session, (r->>'student_id')::uuid, v_status, left(nullif(r->>'note', ''), 200))
      on conflict (session_id, student_id) do update set status = excluded.status, note = excluded.note;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Creates "scheduled" sessions from the batch's weekly schedule (skips days that already have a session).
create function public.generate_sessions(p_group uuid, p_from date, p_to date)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  if p_to < p_from or p_to - p_from > 92 then raise exception 'bad_range'; end if;
  with ins as (
    insert into lecture_sessions (group_id, lecture_date, status, start_time, duration_min)
      select s.group_id, d::date, 'scheduled', min(s.start_time), min(s.duration_min)
      from class_schedules s
      join generate_series(p_from, p_to, interval '1 day') d on extract(dow from d)::int = s.weekday
      where s.group_id = p_group
      group by s.group_id, d
    on conflict (group_id, lecture_date) do nothing
    returning 1)
  select count(*) into n from ins;
  return n;
end $$;

-- Attendance percentage = (present + late) / (present + late + absent). Excused and unmarked do not count.
create function public.attendance_summary(p_group uuid, p_from date, p_to date)
returns table (student_id uuid, present bigint, late bigint, absent bigint, excused bigint, sessions bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  return query
    select a.student_id,
           count(*) filter (where a.status = 'present'), count(*) filter (where a.status = 'late'),
           count(*) filter (where a.status = 'absent'), count(*) filter (where a.status = 'excused'),
           count(distinct ls.id)
    from lecture_sessions ls
    join attendance a on a.session_id = ls.id
    where ls.group_id = p_group and ls.lecture_date between p_from and p_to and ls.status in ('held','makeup')
    group by a.student_id;
end $$;

revoke execute on function public.save_attendance(uuid, jsonb), public.generate_sessions(uuid, date, date),
  public.attendance_summary(uuid, date, date) from anon, public;
grant execute on function public.save_attendance(uuid, jsonb), public.generate_sessions(uuid, date, date),
  public.attendance_summary(uuid, date, date) to authenticated;
-- Phase 4: tuition fee recording (no payment gateway): batch default fees, per-student fee, payments (void only), dues, receipts.

alter table public.groups add column default_fee numeric(10,2) check (default_fee is null or default_fee >= 0);

create table public.student_fees (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete restrict,
  monthly_fee numeric(10,2) not null check (monthly_fee >= 0),
  discount numeric(10,2) not null default 0 check (discount >= 0),
  start_month date not null check (extract(day from start_month) = 1),
  end_month date check (end_month is null or (extract(day from end_month) = 1 and end_month >= start_month)),
  created_at timestamptz not null default now(),
  unique (student_id, group_id)
);
create index student_fees_group_idx on public.student_fees (group_id);

create sequence public.receipt_seq start 1;
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no bigint not null unique default nextval('public.receipt_seq'),
  student_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  method text not null check (method in ('cash','bkash','nagad','bank','other')),
  reference text check (reference is null or char_length(reference) <= 80),
  paid_on date not null,
  note text check (note is null or char_length(note) <= 200),
  voided_at timestamptz,
  void_reason text check (void_reason is null or char_length(void_reason) <= 200),
  created_at timestamptz not null default now()
);
create index payments_student_idx on public.payments (student_id, paid_on desc);
create index payments_group_idx on public.payments (group_id);
create index payments_paid_on_idx on public.payments (paid_on);

alter table public.student_fees enable row level security;
alter table public.payments enable row level security;
create policy teacher_all on public.student_fees for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_read_payments on public.payments for select to authenticated using (public.is_teacher());
create policy student_read_fees on public.student_fees for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));
create policy student_read_payments on public.payments for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));

-- Payments are never edited or deleted through the API: record_payment() adds, void_payment() cancels.
revoke insert, update, delete on public.payments from authenticated;
revoke usage on sequence public.receipt_seq from authenticated;

create function public.trg_audit_student_fees() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into audit_logs (actor, action, entity, entity_id, details)
      values (auth.uid(), 'fee.removed', 'student', old.student_id, jsonb_build_object('group_id', old.group_id, 'monthly_fee', old.monthly_fee, 'discount', old.discount));
    return old;
  end if;
  insert into audit_logs (actor, action, entity, entity_id, details)
    values (auth.uid(), case when tg_op = 'INSERT' then 'fee.assigned' else 'fee.changed' end, 'student', new.student_id,
            jsonb_build_object('group_id', new.group_id, 'monthly_fee', new.monthly_fee, 'discount', new.discount, 'start_month', new.start_month, 'end_month', new.end_month));
  return new;
end $$;
create trigger student_fees_audit after insert or update or delete on public.student_fees
  for each row execute function public.trg_audit_student_fees();
revoke execute on function public.trg_audit_student_fees() from authenticated, anon, public;

create function public.record_payment(p_student uuid, p_group uuid, p_amount numeric, p_method text, p_reference text, p_paid_on date, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then raise exception 'bad_amount'; end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Dhaka')::date + 1 then raise exception 'bad_date'; end if;
  if not exists (select 1 from student_fees where student_id = p_student and group_id = p_group) then raise exception 'no_fee_assigned'; end if;
  insert into payments (student_id, group_id, amount, method, reference, paid_on, note)
    values (p_student, p_group, round(p_amount, 2), p_method, left(nullif(trim(p_reference), ''), 80), p_paid_on, left(nullif(trim(p_note), ''), 200))
    returning id into v_id;
  insert into audit_logs (actor, action, entity, entity_id, details)
    values (auth.uid(), 'payment.recorded', 'student', p_student, jsonb_build_object('payment_id', v_id, 'amount', round(p_amount, 2), 'method', p_method, 'group_id', p_group));
  return v_id;
end $$;

create function public.void_payment(p_payment uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v payments;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  if nullif(trim(p_reason), '') is null then raise exception 'reason_required'; end if;
  update payments set voided_at = now(), void_reason = left(trim(p_reason), 200)
    where id = p_payment and voided_at is null returning * into v;
  if v.id is null then raise exception 'not_found'; end if;
  insert into audit_logs (actor, action, entity, entity_id, details)
    values (auth.uid(), 'payment.voided', 'student', v.student_id, jsonb_build_object('payment_id', v.id, 'receipt_no', v.receipt_no, 'amount', v.amount, 'reason', left(trim(p_reason), 200)));
end $$;

-- Gives every current member of a batch without a fee the batch's default monthly fee, starting from p_month.
create function public.assign_batch_fees(p_group uuid, p_month date)
returns int language plpgsql security definer set search_path = public as $$
declare v_fee numeric; n int;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  select default_fee into v_fee from groups where id = p_group;
  if v_fee is null then raise exception 'no_default_fee'; end if;
  with ins as (
    insert into student_fees (student_id, group_id, monthly_fee, start_month)
      select gm.student_id, p_group, v_fee, date_trunc('month', p_month)::date
      from group_members gm join profiles p on p.id = gm.student_id
      where gm.group_id = p_group and gm.left_at is null and p.status = 'active'
      on conflict (student_id, group_id) do nothing
      returning 1)
  select count(*) into n from ins;
  return n;
end $$;

-- Months charged: from the start month through the current month (Dhaka) or the end month, whichever is earlier.
create function public.fee_months(p_start date, p_end date, p_today date default (now() at time zone 'Asia/Dhaka')::date)
returns int language sql immutable as $$
  select greatest(0,
    (extract(year from least(date_trunc('month', p_today)::date, coalesce(p_end, date '9999-01-01')))::int * 12
     + extract(month from least(date_trunc('month', p_today)::date, coalesce(p_end, date '9999-01-01')))::int)
    - (extract(year from p_start)::int * 12 + extract(month from p_start)::int) + 1);
$$;

-- Charged = (net monthly fee) x (months from start to the current month, or the end month). Outstanding = charged - valid payments.
create function public.fee_dues(p_group uuid default null)
returns table (student_id uuid, group_id uuid, net_fee numeric, months int, charged numeric, paid numeric, outstanding numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  return query
    select f.student_id, f.group_id, greatest(f.monthly_fee - f.discount, 0),
           m.n, greatest(f.monthly_fee - f.discount, 0) * m.n,
           coalesce(pp.s, 0), greatest(f.monthly_fee - f.discount, 0) * m.n - coalesce(pp.s, 0)
    from student_fees f
    cross join lateral (select public.fee_months(f.start_month, f.end_month) as n) m
    left join lateral (select sum(p.amount) s from payments p where p.student_id = f.student_id and p.group_id = f.group_id and p.voided_at is null) pp on true
    where p_group is null or f.group_id = p_group;
end $$;

-- Same numbers for the logged-in student only (reads through RLS, so no teacher check needed).
create function public.my_fee_summary()
returns table (group_id uuid, net_fee numeric, months int, charged numeric, paid numeric, outstanding numeric)
language sql stable set search_path = public as $$
  select f.group_id, greatest(f.monthly_fee - f.discount, 0), m.n, greatest(f.monthly_fee - f.discount, 0) * m.n,
         coalesce(pp.s, 0), greatest(f.monthly_fee - f.discount, 0) * m.n - coalesce(pp.s, 0)
  from student_fees f
  cross join lateral (select public.fee_months(f.start_month, f.end_month) as n) m
  left join lateral (select sum(p.amount) s from payments p where p.student_id = f.student_id and p.group_id = f.group_id and p.voided_at is null) pp on true
  where f.student_id = auth.uid();
$$;

revoke execute on function public.record_payment(uuid, uuid, numeric, text, text, date, text), public.void_payment(uuid, text),
  public.assign_batch_fees(uuid, date), public.fee_dues(uuid), public.my_fee_summary(), public.fee_months(date, date, date) from anon, public;
grant execute on function public.record_payment(uuid, uuid, numeric, text, text, date, text), public.void_payment(uuid, text),
  public.assign_batch_fees(uuid, date), public.fee_dues(uuid), public.my_fee_summary(), public.fee_months(date, date, date) to authenticated;
alter function public.fee_months(date, date, date) set search_path = public, pg_temp;
-- Phase 5: question bank (teacher-only) and homework marks / rubric / late tracking.

create table public.bank_questions (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 1 and 4000),
  statements text[] not null default '{}' check (coalesce(array_length(statements, 1), 0) <= 8),
  options text[] not null check (array_length(options, 1) between 2 and 8),
  correct int not null check (correct >= 0),
  marks numeric(6,2) not null default 1 check (marks > 0),
  explanation text,
  label_style text not null default 'en' check (label_style in ('en', 'bn')),
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  subject text,
  chapter text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  check (correct < array_length(options, 1))
);
create index bank_questions_subject_idx on public.bank_questions (subject);
create index bank_questions_difficulty_idx on public.bank_questions (difficulty);
alter table public.bank_questions enable row level security;
create policy teacher_all on public.bank_questions for all to authenticated using (public.is_teacher()) with check (public.is_teacher());

alter table public.homework
  add column max_marks numeric(6,2) check (max_marks is null or max_marks > 0),
  add column rubric jsonb not null default '[]'::jsonb check (jsonb_typeof(rubric) = 'array' and jsonb_array_length(rubric) <= 12),
  add column allow_late boolean not null default false;

alter table public.homework_submissions
  add column marks numeric(6,2) check (marks is null or marks >= 0),
  add column rubric_scores jsonb check (rubric_scores is null or jsonb_typeof(rubric_scores) = 'array'),
  add column is_late boolean not null default false;

-- Same as before, plus: late submissions are accepted only when the homework allows them, and are flagged.
create or replace function public.submit_homework(p_homework uuid, p_body text, p_images text[], p_drive_url text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h public.homework; uid uuid := auth.uid(); v_last public.homework_submissions; v_id uuid; v_late boolean;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into h from public.homework where id = p_homework;
  if not found or not public.assigned_to_me(p_homework => p_homework) then raise exception 'not_allowed'; end if;
  v_late := h.deadline is not null and now() > h.deadline;
  if v_late and not h.allow_late then raise exception 'deadline_passed'; end if;
  if coalesce(trim(p_body), '') = '' and coalesce(array_length(p_images, 1), 0) = 0 and coalesce(trim(p_drive_url), '') = '' then
    raise exception 'empty_submission';
  end if;
  if not h.allow_images and coalesce(array_length(p_images, 1), 0) > 0 then raise exception 'images_not_allowed'; end if;
  if coalesce(array_length(p_images, 1), 0) > 0 and exists (
       select 1 from unnest(p_images) x where split_part(x, '/', 1) <> uid::text) then
    raise exception 'bad_image_path';
  end if;

  select * into v_last from public.homework_submissions where homework_id = p_homework and student_id = uid
   order by attempt_no desc limit 1;
  if found and not h.allow_resubmit then raise exception 'resubmit_not_allowed'; end if;

  insert into public.homework_submissions (homework_id, student_id, attempt_no, body, image_paths, drive_url, is_late)
  values (p_homework, uid, coalesce(v_last.attempt_no, 0) + 1, nullif(trim(p_body), ''), coalesce(p_images, '{}'),
          nullif(trim(p_drive_url), ''), v_late)
  returning id into v_id;
  return v_id;
end $$;
-- Phase 6: a student's own bookmarks, topic notes and revision flags. Strictly private to the student (the teacher does not read them).

create table public.bookmarks (
  student_id uuid not null references public.profiles(id) on delete cascade,
  resource_id uuid not null references public.resources(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (student_id, resource_id)
);
create table public.student_topic_notes (
  student_id uuid not null references public.profiles(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  note text check (note is null or char_length(note) <= 2000),
  needs_revision boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (student_id, topic_id)
);
create index bookmarks_resource_idx on public.bookmarks (resource_id);
create index student_topic_notes_topic_idx on public.student_topic_notes (topic_id);

alter table public.bookmarks enable row level security;
alter table public.student_topic_notes enable row level security;

-- Students can only bookmark resources / note topics they are allowed to see (resources and topics have their own RLS).
create policy own_bookmarks_read on public.bookmarks for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));
create policy own_bookmarks_insert on public.bookmarks for insert to authenticated
  with check (public.is_active_student() and student_id = (select auth.uid()) and resource_id in (select id from public.resources));
create policy own_bookmarks_delete on public.bookmarks for delete to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));

create policy own_notes_read on public.student_topic_notes for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));
create policy own_notes_insert on public.student_topic_notes for insert to authenticated
  with check (public.is_active_student() and student_id = (select auth.uid()) and topic_id in (select id from public.topics));
create policy own_notes_update on public.student_topic_notes for update to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()))
  with check (public.is_active_student() and student_id = (select auth.uid()) and topic_id in (select id from public.topics));
create policy own_notes_delete on public.student_topic_notes for delete to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));
-- Teaching Calendar: one row per day the teacher conducted classes.
-- Deliberately simple. The older attendance/session tables are kept untouched (history preserved).
create table public.teaching_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  teaching_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, teaching_date)
);

alter table public.teaching_days enable row level security;

create policy teaching_days_select on public.teaching_days for select to authenticated
  using (public.is_teacher() and user_id = (select auth.uid()));
create policy teaching_days_insert on public.teaching_days for insert to authenticated
  with check (public.is_teacher() and user_id = (select auth.uid()));
create policy teaching_days_delete on public.teaching_days for delete to authenticated
  using (public.is_teacher() and user_id = (select auth.uid()));

grant select, insert, delete on public.teaching_days to authenticated;
-- Quiz mode is removed: every exam is an exam. The column stays (old rows, backups) but is always 'exam'.
update public.exams set kind = 'exam' where kind <> 'exam';
alter table public.exams alter column kind set default 'exam';
-- Students who forgot their password ask from the login page (Student ID + registered phone).
-- The teacher sees the open requests and sets a new password. No SMS provider is needed.
create table public.password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  ip text,
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create index password_reset_requests_open_idx on public.password_reset_requests (status, created_at desc);
create index password_reset_requests_student_idx on public.password_reset_requests (student_id, created_at desc);

alter table public.password_reset_requests enable row level security;
create policy password_reset_requests_select on public.password_reset_requests for select to authenticated using (public.is_teacher());
create policy password_reset_requests_update on public.password_reset_requests for update to authenticated using (public.is_teacher()) with check (public.is_teacher());
grant select, update on public.password_reset_requests to authenticated;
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
-- Optional recovery email per student, and one-time codes for "forgot password" by email.
alter table public.profiles add column recovery_email text
  check (recovery_email is null or recovery_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- Codes are stored hashed and only ever touched by the server (service role). RLS is on with no policies, so no client can read them.
create table public.password_reset_codes (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  code_hash text not null,
  salt text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.password_reset_codes enable row level security;
-- Web push: every row inserted into public.notifications is also pushed to the user's devices.
do $$ begin
  create extension if not exists pg_net with schema extensions;
exception when others then
  raise notice 'pg_net not available (%). Push notifications will not be sent until it is enabled.', sqlerrm;
end $$;

-- Device subscriptions (one row per browser/phone).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy own_push_select on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy own_push_insert on public.push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
create policy own_push_delete on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.push_subscriptions to authenticated;

-- Which kinds of notification a user does NOT want pushed (the in-app list always shows everything).
create table public.push_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  muted_kinds text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.push_prefs enable row level security;
create policy own_prefs_select on public.push_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy own_prefs_insert on public.push_prefs for insert to authenticated with check (user_id = (select auth.uid()));
create policy own_prefs_update on public.push_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.push_prefs to authenticated;

-- Single-row server config (site URL, shared secret, VAPID keys). Created by the app on first use.
-- RLS on, no policies: only the service role and the trigger below can read it.
create table public.push_config (
  id int primary key default 1 check (id = 1),
  site_url text,
  shared_secret text not null,
  vapid_public text not null,
  vapid_private text not null,
  created_at timestamptz not null default now()
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;

create or replace function public.trg_push_notification() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.site_url is not null and exists (select 1 from public.push_subscriptions where user_id = new.user_id) then
    perform net.http_post(
      url := c.site_url || '/api/push/send',
      headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', c.shared_secret),
      body := jsonb_build_object('id', new.id),
      timeout_milliseconds := 5000);
  end if;
  return new;
exception when others then
  return new; -- a push problem must never block the notification itself
end $$;
create trigger push_on_notification after insert on public.notifications
  for each row execute function public.trg_push_notification();
revoke all on function public.trg_push_notification() from public, anon, authenticated;
-- Notification Center upgrade: idempotent events, priority, preferences, delivery log, reminders, analytics.

-- 1) notifications: event key (dedupe), priority, template params; users may delete their own.
alter table public.notifications
  add column event_key text,
  add column priority text not null default 'normal' check (priority in ('urgent', 'normal', 'low')),
  add column params jsonb;
create unique index notifications_event_key_uq on public.notifications (user_id, event_key) where event_key is not null;
create index notifications_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;
create policy own_notifications_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

-- 2) push preferences
alter table public.push_prefs
  add column enabled boolean not null default true,
  add column sound boolean not null default true,
  add column vibrate boolean not null default true,
  add column min_priority text not null default 'low' check (min_priority in ('low', 'normal', 'urgent')),
  add column quiet_enabled boolean not null default false,
  add column quiet_start time not null default '22:00',
  add column quiet_end time not null default '07:00',
  add column tz text not null default 'Asia/Dhaka',
  add column exam_remind_30m boolean not null default true,
  add column exam_remind_1d boolean not null default false,
  add column hw_remind_24h boolean not null default true,
  add column hw_remind_1h boolean not null default false,
  add column lang text not null default 'en' check (lang in ('en', 'bn'));

alter table public.push_subscriptions
  add column fail_count int not null default 0,
  add column last_error text;

-- 3) delivery log (no user ids, no payload text; separate from notifications)
create table public.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete set null,
  subscription_id uuid references public.push_subscriptions(id) on delete set null,
  kind text,
  status text not null check (status in ('pending', 'sent', 'failed', 'expired', 'retry', 'skipped')),
  reason text,
  http_status int,
  attempt int not null default 0,
  next_retry_at timestamptz,
  clicked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index push_deliveries_once_uq on public.push_deliveries (notification_id, coalesce(subscription_id, '00000000-0000-0000-0000-000000000000'::uuid)) where notification_id is not null;
create index push_deliveries_due_idx on public.push_deliveries (next_retry_at) where status in ('retry', 'pending');
create index push_deliveries_created_idx on public.push_deliveries (created_at);
alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from anon, authenticated;

-- 4) notify_teacher with event key / params / priority (old 3-argument calls still work)
drop function public.notify_teacher(text, text, text);
create or replace function public.notify_teacher(p_kind text, p_title text, p_link text, p_key text default null, p_params jsonb default null, p_priority text default 'normal') returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
  select id, p_kind, p_title, p_link, p_key, p_params, p_priority from public.profiles where role = 'teacher'
  on conflict (user_id, event_key) where event_key is not null do nothing;
$$;
revoke all on function public.notify_teacher(text, text, text, text, jsonb, text) from public, anon, authenticated;

-- 5) triggers: same behaviour, now with event keys and params
create or replace function public.trg_notify_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text; v_kind text; v_link text; v_item uuid; v_name text; v_prio text := 'normal';
begin
  if new.resource_id is not null then
    select 'New note: ' || title, title into v_title, v_name from public.resources where id = new.resource_id;
    v_kind := 'resource'; v_link := '/student/library'; v_item := new.resource_id; v_prio := 'low';
  elsif new.homework_id is not null then
    select 'New homework: ' || title, title into v_title, v_name from public.homework where id = new.homework_id;
    v_kind := 'homework'; v_link := '/student/homework/' || new.homework_id; v_item := new.homework_id;
  elsif new.notice_id is not null then
    select 'New notice: ' || title, title into v_title, v_name from public.notices where id = new.notice_id and publish_at <= now();
    v_kind := 'notice'; v_link := '/student/notices'; v_item := new.notice_id;
  else
    return new; -- exams notify when published
  end if;
  if v_title is null then return new; end if;
  insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
  select r, v_kind, v_title, v_link, v_kind || ':' || v_item, jsonb_build_object('item', v_name), v_prio
  from public.assignment_recipients(new) r
  on conflict (user_id, event_key) where event_key is not null do nothing;
  return new;
end $$;

create or replace function public.trg_notify_exam_published() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
    select distinct r, 'exam', 'New ' || new.kind || ': ' || new.title, '/student/exams/' || new.id,
      'exam-pub:' || new.id || ':' || floor(extract(epoch from now()) / 3600)::bigint,
      jsonb_build_object('item', new.title, 'type', new.kind), 'normal'
    from public.assignments a, lateral public.assignment_recipients(a) r
    where a.exam_id = new.id
    on conflict (user_id, event_key) where event_key is not null do nothing;
  end if;
  return new;
end $$;

create or replace function public.trg_problem_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select full_name into v_name from public.profiles where id = new.student_id;
  perform public.notify_teacher('problem', 'New question from ' || coalesce(v_name, 'a student'), '/teacher/problems/' || new.id,
    'problem:' || new.id, jsonb_build_object('name', coalesce(v_name, '')), 'normal');
  perform public.log_activity(new.student_id, 'problem', coalesce(v_name, 'A student') || ' asked a question', '/teacher/problems/' || new.id);
  return new;
end $$;

create or replace function public.trg_problem_replied() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_student uuid;
begin
  update public.problems set status = 'answered', answered_at = now() where id = new.problem_id
    returning student_id into v_student;
  if v_student is not null then
    insert into public.notifications (user_id, kind, title, link, event_key, priority)
    values (v_student, 'reply', 'Your question was answered', '/student/problems/' || new.problem_id, 'reply:' || new.id, 'normal')
    on conflict (user_id, event_key) where event_key is not null do nothing;
  end if;
  return new;
end $$;

create or replace function public.trg_homework_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_title text;
begin
  select full_name into v_name from public.profiles where id = new.student_id;
  select title into v_title from public.homework where id = new.homework_id;
  perform public.notify_teacher('homework', coalesce(v_name, 'A student') || ' submitted ' || v_title, '/teacher/homework/' || new.homework_id,
    'hwsub:' || new.id, jsonb_build_object('name', coalesce(v_name, ''), 'item', v_title), 'normal');
  perform public.log_activity(new.student_id, 'homework', coalesce(v_name, 'A student') || ' submitted ' || v_title, '/teacher/homework/' || new.homework_id);
  return new;
end $$;

create or replace function public.trg_homework_reviewed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text;
begin
  if new.status = 'reviewed' and old.status <> 'reviewed' then
    select title into v_title from public.homework where id = new.homework_id;
    insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
    values (new.student_id, 'feedback', 'Feedback on ' || v_title, '/student/homework/' || new.homework_id, 'review:' || new.id,
      jsonb_build_object('item', v_title), 'low')
    on conflict (user_id, event_key) where event_key is not null do nothing;
  end if;
  return new;
end $$;

-- 6) reminders: pure SQL, idempotent through event_key. The key contains the scheduled time, so a
-- rescheduled exam/homework gets a fresh reminder and the old one is never repeated. Only students
-- who are still eligible (assigned, not finished) and only while the reminder is still useful.
create or replace function public.generate_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; c int;
begin
  -- exams (window_start is the scheduled start)
  insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
  select distinct rcp, 'exam_reminder',
    case w.tag when '30m' then 'Starts in 30 minutes: ' else 'Tomorrow: ' end || e.title,
    '/student/exams/' || e.id,
    'exam-rem:' || e.id || ':' || w.tag || ':' || extract(epoch from e.window_start)::bigint,
    jsonb_build_object('item', e.title, 'when', w.tag, 'type', e.kind),
    case w.tag when '30m' then 'urgent' else 'normal' end
  from public.exams e
  cross join (values ('30m', interval '30 minutes', interval '15 minutes'), ('1d', interval '1 day', interval '1 hour')) as w(tag, lead, grace)
  join public.assignments a on a.exam_id = e.id
  cross join lateral public.assignment_recipients(a) rcp
  left join public.push_prefs pp on pp.user_id = rcp
  where e.status = 'published' and e.window_start is not null
    and now() >= e.window_start - w.lead and now() < least(e.window_start, e.window_start - w.lead + w.grace)
    and case w.tag when '30m' then coalesce(pp.exam_remind_30m, true) else coalesce(pp.exam_remind_1d, false) end
    and not exists (select 1 from public.attempts t where t.exam_id = e.id and t.student_id = rcp and t.status = 'submitted')
  on conflict (user_id, event_key) where event_key is not null do nothing;
  get diagnostics c = row_count; n := n + c;

  -- homework deadlines
  insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
  select distinct rcp, 'homework_reminder',
    case w.tag when '1h' then 'Due in 1 hour: ' else 'Due tomorrow: ' end || h.title,
    '/student/homework/' || h.id,
    'hw-rem:' || h.id || ':' || w.tag || ':' || extract(epoch from h.deadline)::bigint,
    jsonb_build_object('item', h.title, 'when', w.tag),
    case w.tag when '1h' then 'urgent' else 'normal' end
  from public.homework h
  cross join (values ('24h', interval '24 hours', interval '2 hours'), ('1h', interval '1 hour', interval '20 minutes')) as w(tag, lead, grace)
  join public.assignments a on a.homework_id = h.id
  cross join lateral public.assignment_recipients(a) rcp
  left join public.push_prefs pp on pp.user_id = rcp
  where h.deadline is not null
    and now() >= h.deadline - w.lead and now() < least(h.deadline, h.deadline - w.lead + w.grace)
    and case w.tag when '24h' then coalesce(pp.hw_remind_24h, true) else coalesce(pp.hw_remind_1h, false) end
    and not exists (select 1 from public.homework_submissions s where s.homework_id = h.id and s.student_id = rcp)
  on conflict (user_id, event_key) where event_key is not null do nothing;
  get diagnostics c = row_count; n := n + c;
  return n;
end $$;
revoke all on function public.generate_reminders() from public, anon, authenticated;

-- 7) retry tick: wakes the Worker only when a retry or an unfinished delivery is due
create or replace function public.push_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.site_url is null then return; end if;
  if exists (select 1 from public.push_deliveries where status in ('retry', 'pending') and coalesce(next_retry_at, created_at + interval '3 minutes') <= now()) then
    perform net.http_post(url := c.site_url || '/api/push/cron',
      headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', c.shared_secret),
      body := '{}'::jsonb, timeout_milliseconds := 5000);
  end if;
exception when others then
  null;
end $$;
revoke all on function public.push_tick() from public, anon, authenticated;

do $$
begin
  perform cron.schedule('tutorly-reminders', '*/5 * * * *', 'select public.generate_reminders()');
  perform cron.schedule('tutorly-push-tick', '*/2 * * * *', 'select public.push_tick()');
  perform cron.schedule('tutorly-push-cleanup', '23 3 * * *', 'delete from public.push_deliveries where created_at < now() - interval ''90 days''');
exception when others then
  raise notice 'pg_cron not available (%). Reminders and retries will not run automatically.', sqlerrm;
end $$;

-- 8) analytics for the teacher: aggregates only, no individual student data
create or replace function public.push_analytics(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; v_from timestamptz := p_from::timestamptz; v_to timestamptz := (p_to + 1)::timestamptz;
begin
  if not public.is_teacher() then raise exception 'Teacher only'; end if;
  select jsonb_build_object(
    'created', (select count(*) from notifications where created_at >= v_from and created_at < v_to),
    'read', (select count(*) from notifications where created_at >= v_from and created_at < v_to and read_at is not null),
    'by_kind', coalesce((select jsonb_object_agg(kind, c) from (select kind, count(*) c from notifications where created_at >= v_from and created_at < v_to group by kind) k), '{}'::jsonb),
    'attempts', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status <> 'skipped'),
    'sent', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status = 'sent'),
    'failed', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status = 'failed'),
    'expired', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status = 'expired'),
    'retried', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and attempt > 1),
    'skipped', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status = 'skipped'),
    'clicked', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and clicked_at is not null),
    'devices', (select count(*) from push_subscriptions)
  ) into r;
  return r;
end $$;
revoke all on function public.push_analytics(date, date) from public, anon;
grant execute on function public.push_analytics(date, date) to authenticated;
