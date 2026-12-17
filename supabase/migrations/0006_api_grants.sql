-- Newer Supabase projects do not auto-grant table access to the API roles. RLS still decides which rows are visible.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to service_role;
-- keep these internal
revoke all on public.login_attempts from authenticated, anon;
revoke execute on function
  public.finalize_attempt(uuid), public.finalize_expired_attempts(), public.finalize_my_expired(),
  public.log_activity(uuid, text, text, text), public.notify_teacher(text, text, text),
  public.assignment_recipients(public.assignments)
from authenticated, anon, public;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
