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
