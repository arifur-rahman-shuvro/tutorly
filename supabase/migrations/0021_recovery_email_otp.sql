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
