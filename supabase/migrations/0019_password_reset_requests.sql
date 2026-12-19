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
