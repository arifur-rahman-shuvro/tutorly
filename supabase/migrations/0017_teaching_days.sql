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
