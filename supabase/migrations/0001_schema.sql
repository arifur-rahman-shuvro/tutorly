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
