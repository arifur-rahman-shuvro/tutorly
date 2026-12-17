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
