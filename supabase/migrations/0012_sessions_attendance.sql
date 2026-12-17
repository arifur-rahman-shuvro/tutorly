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
