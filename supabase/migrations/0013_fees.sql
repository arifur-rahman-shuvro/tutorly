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
