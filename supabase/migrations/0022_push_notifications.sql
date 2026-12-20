-- Web push: every row inserted into public.notifications is also pushed to the user's devices.
do $$ begin
  create extension if not exists pg_net with schema extensions;
exception when others then
  raise notice 'pg_net not available (%). Push notifications will not be sent until it is enabled.', sqlerrm;
end $$;

-- Device subscriptions (one row per browser/phone).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy own_push_select on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy own_push_insert on public.push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
create policy own_push_delete on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.push_subscriptions to authenticated;

-- Which kinds of notification a user does NOT want pushed (the in-app list always shows everything).
create table public.push_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  muted_kinds text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.push_prefs enable row level security;
create policy own_prefs_select on public.push_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy own_prefs_insert on public.push_prefs for insert to authenticated with check (user_id = (select auth.uid()));
create policy own_prefs_update on public.push_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.push_prefs to authenticated;

-- Single-row server config (site URL, shared secret, VAPID keys). Created by the app on first use.
-- RLS on, no policies: only the service role and the trigger below can read it.
create table public.push_config (
  id int primary key default 1 check (id = 1),
  site_url text,
  shared_secret text not null,
  vapid_public text not null,
  vapid_private text not null,
  created_at timestamptz not null default now()
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;

create or replace function public.trg_push_notification() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.site_url is not null and exists (select 1 from public.push_subscriptions where user_id = new.user_id) then
    perform net.http_post(
      url := c.site_url || '/api/push/send',
      headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', c.shared_secret),
      body := jsonb_build_object('id', new.id),
      timeout_milliseconds := 5000);
  end if;
  return new;
exception when others then
  return new; -- a push problem must never block the notification itself
end $$;
create trigger push_on_notification after insert on public.notifications
  for each row execute function public.trg_push_notification();
revoke all on function public.trg_push_notification() from public, anon, authenticated;
