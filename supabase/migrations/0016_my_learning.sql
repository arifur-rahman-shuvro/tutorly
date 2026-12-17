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
