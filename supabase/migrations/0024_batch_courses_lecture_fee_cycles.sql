-- 0024: multi-course batches and immutable 12-lecture fee cycles.
-- The legacy groups.course_id column is intentionally retained as a compatibility pointer.

create table public.batch_courses (
  group_id uuid not null references public.groups(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (group_id, course_id)
);
create index batch_courses_course_idx on public.batch_courses(course_id, group_id);

-- Legacy course backfill runs after the compatibility trigger is installed.

alter table public.batch_courses enable row level security;
create policy teacher_all on public.batch_courses for all to authenticated
  using (public.is_teacher()) with check (public.is_teacher());
create policy student_read_batch_courses on public.batch_courses for select to authenticated
  using (public.is_active_student() and group_id in (select public.my_group_ids()));
revoke insert, update, delete on public.batch_courses from authenticated;

drop policy if exists student_read_courses on public.courses;
create policy student_read_courses on public.courses for select to authenticated
  using (
    public.is_active_student()
    and (
      id in (select course_id from public.groups where course_id is not null)
      or id in (select bc.course_id from public.batch_courses bc where bc.group_id in (select public.my_group_ids()))
    )
  );

drop policy if exists student_read_chapters on public.chapters;
create policy student_read_chapters on public.chapters for select to authenticated
  using (
    public.is_active_student()
    and course_id in (
      select c.id from public.courses c
      where c.id in (select g.course_id from public.groups g where g.course_id is not null)
         or c.id in (select bc.course_id from public.batch_courses bc where bc.group_id in (select public.my_group_ids()))
    )
  );

-- Keep a single legacy pointer for older code while the junction table is authoritative.
create or replace function public.set_batch_courses(p_group uuid, p_courses uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare n int; v_primary uuid;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  if p_courses is null then p_courses := '{}'::uuid[]; end if;
  if cardinality(p_courses) > 100 then raise exception 'too_many_courses'; end if;
  if exists (
    select 1 from unnest(p_courses) as u(course_id)
    left join public.courses c on c.id = u.course_id
    where c.id is null
  ) then raise exception 'course_not_found'; end if;
  select x into v_primary from unnest(p_courses) with ordinality u(x, ord) order by ord limit 1;
  delete from public.batch_courses where group_id = p_group;
  insert into public.batch_courses(group_id, course_id)
  select p_group, x from (select distinct unnest(p_courses) x) s;
  perform set_config('app.batch_courses_sync', 'on', true);
  update public.groups set course_id = v_primary where id = p_group;
  perform set_config('app.batch_courses_sync', 'off', true);
  get diagnostics n = row_count;
  return cardinality(p_courses);
end $$;
revoke all on function public.set_batch_courses(uuid, uuid[]) from public, anon;
grant execute on function public.set_batch_courses(uuid, uuid[]) to authenticated;

-- Keep old application versions compatible during a rolling deploy: a legacy single-course
-- update is mirrored into the junction table. The new RPC opts out while writing its primary pointer.
create or replace function public.sync_legacy_group_course() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.batch_courses_sync', true) = 'on' then return new; end if;
  if tg_op = 'UPDATE' then
    if new.course_id is not distinct from old.course_id then return new; end if;
  end if;
  delete from public.batch_courses where group_id = new.id;
  if new.course_id is not null then
    insert into public.batch_courses(group_id, course_id) values (new.id, new.course_id)
      on conflict (group_id, course_id) do nothing;
  end if;
  return new;
end $$;
create trigger groups_sync_legacy_course
  after insert or update of course_id on public.groups
  for each row execute function public.sync_legacy_group_course();
revoke execute on function public.sync_legacy_group_course() from public, anon, authenticated;
do $$
begin
  lock table public.groups in share mode;
  delete from public.batch_courses;
  insert into public.batch_courses(group_id, course_id)
    select id, course_id from public.groups where course_id is not null
    on conflict do nothing;
end $$;

-- A migration-time snapshot freezes the exact legacy net balance (including advance credit).
create table public.fee_opening_balances (
  student_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete restrict,
  opening_balance numeric(12,2) not null,
  payments_before_snapshot numeric(12,2) not null default 0,
  snapshotted_at timestamptz not null default now(),
  primary key (student_id, group_id)
);

-- New fee accounts start with zero legacy balance; pre-existing accounts are snapshotted below.
create or replace function public.trg_student_fee_opening_balance() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.fee_opening_balances(student_id, group_id, opening_balance, payments_before_snapshot)
    values (new.student_id, new.group_id, 0, 0)
    on conflict (student_id, group_id) do nothing;
  return new;
end $$;
create trigger student_fee_opening_balance
  after insert on public.student_fees
  for each row execute function public.trg_student_fee_opening_balance();
revoke execute on function public.trg_student_fee_opening_balance() from public, anon, authenticated;

do $$
begin
  lock table public.student_fees, public.payments in share mode;
  insert into public.fee_opening_balances(student_id, group_id, opening_balance, payments_before_snapshot)
  select f.student_id, f.group_id,
    round(
      greatest(f.monthly_fee - f.discount, 0) * public.fee_months(f.start_month, f.end_month)
      - coalesce((select sum(p.amount) from public.payments p
        where p.student_id = f.student_id and p.group_id = f.group_id and p.voided_at is null), 0),
      2
    ),
    coalesce((select sum(p.amount) from public.payments p
      where p.student_id = f.student_id and p.group_id = f.group_id and p.voided_at is null), 0)
  from public.student_fees f
  on conflict (student_id, group_id) do update set
    opening_balance = excluded.opening_balance,
    payments_before_snapshot = excluded.payments_before_snapshot,
    snapshotted_at = now();
end $$;

alter table public.groups
  add column fee_cycle_lectures integer not null default 0 check (fee_cycle_lectures between 0 and 11),
  add column fee_cycle_number integer not null default 1 check (fee_cycle_number > 0);

alter table public.lecture_sessions
  add column completed_at timestamptz,
  add column completed_by uuid references public.profiles(id) on delete set null;

create table public.batch_fee_cycles (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  cycle_number integer not null check (cycle_number > 0),
  completed_at timestamptz not null default now(),
  completed_by uuid references public.profiles(id) on delete set null,
  lecture_count integer not null default 12 check (lecture_count = 12),
  total_charge numeric(14,2) not null default 0,
  students_charged integer not null default 0,
  unique (group_id, cycle_number)
);
create index batch_fee_cycles_group_idx on public.batch_fee_cycles(group_id, completed_at desc);

create table public.batch_lecture_completions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  session_id uuid not null unique references public.lecture_sessions(id) on delete restrict,
  fee_cycle_id uuid references public.batch_fee_cycles(id) on delete restrict,
  completed_at timestamptz not null default now(),
  completed_by uuid references public.profiles(id) on delete set null
);
create index batch_lecture_completions_group_idx on public.batch_lecture_completions(group_id, completed_at desc);
create index batch_lecture_completions_cycle_idx on public.batch_lecture_completions(fee_cycle_id) where fee_cycle_id is not null;

create table public.fee_charges (
  id uuid primary key default gen_random_uuid(),
  fee_cycle_id uuid not null references public.batch_fee_cycles(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete restrict,
  amount numeric(12,2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (fee_cycle_id, student_id)
);
create index fee_charges_student_group_idx on public.fee_charges(student_id, group_id, created_at desc);
create index fee_charges_cycle_idx on public.fee_charges(fee_cycle_id);

alter table public.fee_opening_balances enable row level security;
alter table public.batch_fee_cycles enable row level security;
alter table public.batch_lecture_completions enable row level security;
alter table public.fee_charges enable row level security;

create policy teacher_all on public.fee_opening_balances for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy student_read_opening_balances on public.fee_opening_balances for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));
create policy teacher_all on public.batch_fee_cycles for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy student_read_fee_cycles on public.batch_fee_cycles for select to authenticated
  using (public.is_active_student() and exists (
    select 1 from public.fee_charges fc where fc.fee_cycle_id = public.batch_fee_cycles.id and fc.student_id = (select auth.uid())
  ));
create policy teacher_all on public.batch_lecture_completions for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy teacher_all on public.fee_charges for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
create policy student_read_fee_charges on public.fee_charges for select to authenticated
  using (public.is_active_student() and student_id = (select auth.uid()));

-- Fee charges and opening balances are append-only from application roles.
revoke insert, update, delete on public.fee_opening_balances, public.batch_fee_cycles,
  public.batch_lecture_completions, public.fee_charges from authenticated;

-- Replace the old monthly accrual calculation with frozen opening balance + immutable cycle charges.
create or replace function public.fee_dues(p_group uuid default null)
returns table (student_id uuid, group_id uuid, net_fee numeric, months int, charged numeric, paid numeric, outstanding numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  return query
    select f.student_id, f.group_id, greatest(f.monthly_fee - f.discount, 0),
      0,
      coalesce(ob.opening_balance, 0) + coalesce(ob.payments_before_snapshot, 0) + coalesce(ch.total, 0),
      coalesce(pp.s, 0),
      coalesce(ob.opening_balance, 0) + coalesce(ob.payments_before_snapshot, 0) + coalesce(ch.total, 0) - coalesce(pp.s, 0)
    from public.student_fees f
    left join public.fee_opening_balances ob on ob.student_id = f.student_id and ob.group_id = f.group_id
    left join lateral (
      select sum(fc.amount) total from public.fee_charges fc
      where fc.student_id = f.student_id and fc.group_id = f.group_id
    ) ch on true
    left join lateral (
      select sum(p.amount) s from public.payments p
      where p.student_id = f.student_id and p.group_id = f.group_id and p.voided_at is null
       
    ) pp on true
    where p_group is null or f.group_id = p_group;
end $$;

create or replace function public.my_fee_summary()
returns table (group_id uuid, net_fee numeric, months int, charged numeric, paid numeric, outstanding numeric)
language sql stable set search_path = public as $$
  select f.group_id, greatest(f.monthly_fee - f.discount, 0), 0,
    coalesce(ob.opening_balance, 0) + coalesce(ob.payments_before_snapshot, 0) + coalesce(ch.total, 0),
    coalesce(pp.s, 0),
    coalesce(ob.opening_balance, 0) + coalesce(ob.payments_before_snapshot, 0) + coalesce(ch.total, 0) - coalesce(pp.s, 0)
  from public.student_fees f
  left join public.fee_opening_balances ob on ob.student_id = f.student_id and ob.group_id = f.group_id
  left join lateral (
    select sum(fc.amount) total from public.fee_charges fc
    where fc.student_id = f.student_id and fc.group_id = f.group_id
  ) ch on true
  left join lateral (
    select sum(p.amount) s from public.payments p
    where p.student_id = f.student_id and p.group_id = f.group_id and p.voided_at is null

  ) pp on true
  where f.student_id = auth.uid();
$$;

create or replace function public.record_payment(p_student uuid, p_group uuid, p_amount numeric, p_method text, p_reference text, p_paid_on date, p_note text)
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

create or replace function public.complete_batch_lecture(p_session uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_group_id uuid;
  v_group public.groups%rowtype;
  v_session public.lecture_sessions%rowtype;
  v_count integer;
  v_cycle_id uuid;
  v_total numeric(14,2);
  v_students integer;
  v_notifications uuid[];
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  select group_id into v_group_id from public.lecture_sessions where id = p_session;
  if v_group_id is null then raise exception 'session_not_found'; end if;

  select * into v_group from public.groups where id = v_group_id for update;
  select * into v_session from public.lecture_sessions where id = p_session for update;
  if v_group.archived_at is not null then raise exception 'batch_archived'; end if;
  if v_session.status = 'cancelled' then raise exception 'lecture_cancelled'; end if;
  if v_session.lecture_date > (now() at time zone 'Asia/Dhaka')::date then raise exception 'lecture_in_future'; end if;

  select fee_cycle_id into v_cycle_id from public.batch_lecture_completions where session_id = p_session;
  if found then
    v_notifications := '{}'::uuid[];
    if v_cycle_id is not null then
      select coalesce(array_agg(n.id), '{}'::uuid[]) into v_notifications
        from public.notifications n
        where n.event_key like 'fee-cycle:' || v_cycle_id || ':%';
    end if;
    return jsonb_build_object('ok', true, 'already_completed', true, 'lectures', v_group.fee_cycle_lectures,
      'cycle_number', v_group.fee_cycle_number, 'notification_ids', v_notifications);
  end if;

  v_count := v_group.fee_cycle_lectures + 1;

  -- Validate every active member before changing any state on the 12th lecture.
  if v_count = 12 and exists (
    select 1
    from public.group_members gm
    join public.profiles p on p.id = gm.student_id and p.role = 'student' and p.status = 'active'
    left join public.student_fees f on f.student_id = gm.student_id and f.group_id = v_group_id
    where gm.group_id = v_group_id and gm.left_at is null
      and (case when f.id is not null then greatest(f.monthly_fee - f.discount, 0) else v_group.default_fee end) is null
  ) then
    raise exception 'fee_configuration_missing';
  end if;

  insert into public.batch_lecture_completions(group_id, session_id, completed_by)
    values (v_group_id, p_session, auth.uid());
  update public.lecture_sessions set completed_at = now(), completed_by = auth.uid(),
    status = case when status = 'scheduled' then 'held' else status end
    where id = p_session;

  if v_count < 12 then
    update public.groups set fee_cycle_lectures = v_count where id = v_group_id;
    return jsonb_build_object('ok', true, 'already_completed', false, 'cycle_started', false,
      'lectures', v_count, 'cycle_number', v_group.fee_cycle_number);
  end if;

  insert into public.batch_fee_cycles(group_id, cycle_number, completed_by, lecture_count)
    values (v_group_id, v_group.fee_cycle_number, auth.uid(), 12)
    returning id into v_cycle_id;

  -- Ensure every newly charged student has a fee account so existing payment workflows remain usable.
  insert into public.student_fees(student_id, group_id, monthly_fee, discount, start_month)
  select gm.student_id, v_group_id, v_group.default_fee, 0,
    date_trunc('month', (now() at time zone 'Asia/Dhaka'))::date
  from public.group_members gm
  join public.profiles p on p.id = gm.student_id and p.role = 'student' and p.status = 'active'
  where gm.group_id = v_group_id and gm.left_at is null and v_group.default_fee is not null
  on conflict (student_id, group_id) do nothing;

  insert into public.fee_charges(fee_cycle_id, student_id, group_id, amount)
  select v_cycle_id, gm.student_id, v_group_id,
    case when f.id is not null then greatest(f.monthly_fee - f.discount, 0) else v_group.default_fee end
  from public.group_members gm
  join public.profiles p on p.id = gm.student_id and p.role = 'student' and p.status = 'active'
  left join public.student_fees f on f.student_id = gm.student_id and f.group_id = v_group_id
  where gm.group_id = v_group_id and gm.left_at is null;

  update public.batch_lecture_completions
    set fee_cycle_id = v_cycle_id
    where group_id = v_group_id and fee_cycle_id is null;

  select coalesce(sum(amount), 0), count(*) into v_total, v_students
    from public.fee_charges where fee_cycle_id = v_cycle_id;

  update public.batch_fee_cycles set total_charge = v_total, students_charged = v_students where id = v_cycle_id;

  insert into public.notifications(user_id, kind, title, link, event_key, params, priority)
  select gm.student_id, 'fee_cycle', 'A new fee payment cycle has started',
    '/student/fees', 'fee-cycle:' || v_cycle_id || ':' || gm.student_id,
    jsonb_build_object('item', 'Your batch has successfully completed 12 lectures. A new fee payment cycle has started. Please complete your payment at your convenience.'),
    'normal'
  from public.group_members gm
  join public.profiles p on p.id = gm.student_id and p.role = 'student' and p.status = 'active'
  where gm.group_id = v_group_id and gm.left_at is null
  on conflict (user_id, event_key) where event_key is not null do nothing;

  select coalesce(array_agg(n.id), '{}'::uuid[]) into v_notifications
    from public.notifications n
    where n.event_key like 'fee-cycle:' || v_cycle_id || ':%';

  update public.groups set fee_cycle_lectures = 0, fee_cycle_number = fee_cycle_number + 1 where id = v_group_id;

  return jsonb_build_object('ok', true, 'already_completed', false, 'cycle_started', true,
    'cycle_id', v_cycle_id, 'lectures', 0, 'completed_cycle', v_group.fee_cycle_number,
    'total_charge', v_total, 'students_charged', v_students, 'notification_ids', v_notifications);
end $$;

revoke all on function public.complete_batch_lecture(uuid) from public, anon;
grant execute on function public.complete_batch_lecture(uuid) to authenticated;
revoke execute on function public.fee_dues(uuid), public.my_fee_summary() from public, anon;
grant execute on function public.fee_dues(uuid), public.my_fee_summary() to authenticated;
