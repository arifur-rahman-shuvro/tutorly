-- Notification Center upgrade: idempotent events, priority, preferences, delivery log, reminders, analytics.

-- 1) notifications: event key (dedupe), priority, template params; users may delete their own.
alter table public.notifications
  add column event_key text,
  add column priority text not null default 'normal' check (priority in ('urgent', 'normal', 'low')),
  add column params jsonb;
create unique index notifications_event_key_uq on public.notifications (user_id, event_key) where event_key is not null;
create index notifications_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;
create policy own_notifications_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

-- 2) push preferences
alter table public.push_prefs
  add column enabled boolean not null default true,
  add column sound boolean not null default true,
  add column vibrate boolean not null default true,
  add column min_priority text not null default 'low' check (min_priority in ('low', 'normal', 'urgent')),
  add column quiet_enabled boolean not null default false,
  add column quiet_start time not null default '22:00',
  add column quiet_end time not null default '07:00',
  add column tz text not null default 'Asia/Dhaka',
  add column exam_remind_30m boolean not null default true,
  add column exam_remind_1d boolean not null default false,
  add column hw_remind_24h boolean not null default true,
  add column hw_remind_1h boolean not null default false,
  add column lang text not null default 'en' check (lang in ('en', 'bn'));

alter table public.push_subscriptions
  add column fail_count int not null default 0,
  add column last_error text;

-- 3) delivery log (no user ids, no payload text; separate from notifications)
create table public.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete set null,
  subscription_id uuid references public.push_subscriptions(id) on delete set null,
  kind text,
  status text not null check (status in ('pending', 'sent', 'failed', 'expired', 'retry', 'skipped')),
  reason text,
  http_status int,
  attempt int not null default 0,
  next_retry_at timestamptz,
  clicked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index push_deliveries_once_uq on public.push_deliveries (notification_id, coalesce(subscription_id, '00000000-0000-0000-0000-000000000000'::uuid)) where notification_id is not null;
create index push_deliveries_due_idx on public.push_deliveries (next_retry_at) where status in ('retry', 'pending');
create index push_deliveries_created_idx on public.push_deliveries (created_at);
alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from anon, authenticated;

-- 4) notify_teacher with event key / params / priority (old 3-argument calls still work)
drop function public.notify_teacher(text, text, text);
create or replace function public.notify_teacher(p_kind text, p_title text, p_link text, p_key text default null, p_params jsonb default null, p_priority text default 'normal') returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
  select id, p_kind, p_title, p_link, p_key, p_params, p_priority from public.profiles where role = 'teacher'
  on conflict (user_id, event_key) where event_key is not null do nothing;
$$;
revoke all on function public.notify_teacher(text, text, text, text, jsonb, text) from public, anon, authenticated;

-- 5) triggers: same behaviour, now with event keys and params
create or replace function public.trg_notify_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text; v_kind text; v_link text; v_item uuid; v_name text; v_prio text := 'normal';
begin
  if new.resource_id is not null then
    select 'New note: ' || title, title into v_title, v_name from public.resources where id = new.resource_id;
    v_kind := 'resource'; v_link := '/student/library'; v_item := new.resource_id; v_prio := 'low';
  elsif new.homework_id is not null then
    select 'New homework: ' || title, title into v_title, v_name from public.homework where id = new.homework_id;
    v_kind := 'homework'; v_link := '/student/homework/' || new.homework_id; v_item := new.homework_id;
  elsif new.notice_id is not null then
    select 'New notice: ' || title, title into v_title, v_name from public.notices where id = new.notice_id and publish_at <= now();
    v_kind := 'notice'; v_link := '/student/notices'; v_item := new.notice_id;
  else
    return new; -- exams notify when published
  end if;
  if v_title is null then return new; end if;
  insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
  select r, v_kind, v_title, v_link, v_kind || ':' || v_item, jsonb_build_object('item', v_name), v_prio
  from public.assignment_recipients(new) r
  on conflict (user_id, event_key) where event_key is not null do nothing;
  return new;
end $$;

create or replace function public.trg_notify_exam_published() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
    select distinct r, 'exam', 'New ' || new.kind || ': ' || new.title, '/student/exams/' || new.id,
      'exam-pub:' || new.id || ':' || floor(extract(epoch from now()) / 3600)::bigint,
      jsonb_build_object('item', new.title, 'type', new.kind), 'normal'
    from public.assignments a, lateral public.assignment_recipients(a) r
    where a.exam_id = new.id
    on conflict (user_id, event_key) where event_key is not null do nothing;
  end if;
  return new;
end $$;

create or replace function public.trg_problem_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select full_name into v_name from public.profiles where id = new.student_id;
  perform public.notify_teacher('problem', 'New question from ' || coalesce(v_name, 'a student'), '/teacher/problems/' || new.id,
    'problem:' || new.id, jsonb_build_object('name', coalesce(v_name, '')), 'normal');
  perform public.log_activity(new.student_id, 'problem', coalesce(v_name, 'A student') || ' asked a question', '/teacher/problems/' || new.id);
  return new;
end $$;

create or replace function public.trg_problem_replied() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_student uuid;
begin
  update public.problems set status = 'answered', answered_at = now() where id = new.problem_id
    returning student_id into v_student;
  if v_student is not null then
    insert into public.notifications (user_id, kind, title, link, event_key, priority)
    values (v_student, 'reply', 'Your question was answered', '/student/problems/' || new.problem_id, 'reply:' || new.id, 'normal')
    on conflict (user_id, event_key) where event_key is not null do nothing;
  end if;
  return new;
end $$;

create or replace function public.trg_homework_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_title text;
begin
  select full_name into v_name from public.profiles where id = new.student_id;
  select title into v_title from public.homework where id = new.homework_id;
  perform public.notify_teacher('homework', coalesce(v_name, 'A student') || ' submitted ' || v_title, '/teacher/homework/' || new.homework_id,
    'hwsub:' || new.id, jsonb_build_object('name', coalesce(v_name, ''), 'item', v_title), 'normal');
  perform public.log_activity(new.student_id, 'homework', coalesce(v_name, 'A student') || ' submitted ' || v_title, '/teacher/homework/' || new.homework_id);
  return new;
end $$;

create or replace function public.trg_homework_reviewed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text;
begin
  if new.status = 'reviewed' and old.status <> 'reviewed' then
    select title into v_title from public.homework where id = new.homework_id;
    insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
    values (new.student_id, 'feedback', 'Feedback on ' || v_title, '/student/homework/' || new.homework_id, 'review:' || new.id,
      jsonb_build_object('item', v_title), 'low')
    on conflict (user_id, event_key) where event_key is not null do nothing;
  end if;
  return new;
end $$;

-- 6) reminders: pure SQL, idempotent through event_key. The key contains the scheduled time, so a
-- rescheduled exam/homework gets a fresh reminder and the old one is never repeated. Only students
-- who are still eligible (assigned, not finished) and only while the reminder is still useful.
create or replace function public.generate_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; c int;
begin
  -- exams (window_start is the scheduled start)
  insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
  select distinct rcp, 'exam_reminder',
    case w.tag when '30m' then 'Starts in 30 minutes: ' else 'Tomorrow: ' end || e.title,
    '/student/exams/' || e.id,
    'exam-rem:' || e.id || ':' || w.tag || ':' || extract(epoch from e.window_start)::bigint,
    jsonb_build_object('item', e.title, 'when', w.tag, 'type', e.kind),
    case w.tag when '30m' then 'urgent' else 'normal' end
  from public.exams e
  cross join (values ('30m', interval '30 minutes', interval '15 minutes'), ('1d', interval '1 day', interval '1 hour')) as w(tag, lead, grace)
  join public.assignments a on a.exam_id = e.id
  cross join lateral public.assignment_recipients(a) rcp
  left join public.push_prefs pp on pp.user_id = rcp
  where e.status = 'published' and e.window_start is not null
    and now() >= e.window_start - w.lead and now() < least(e.window_start, e.window_start - w.lead + w.grace)
    and case w.tag when '30m' then coalesce(pp.exam_remind_30m, true) else coalesce(pp.exam_remind_1d, false) end
    and not exists (select 1 from public.attempts t where t.exam_id = e.id and t.student_id = rcp and t.status = 'submitted')
  on conflict (user_id, event_key) where event_key is not null do nothing;
  get diagnostics c = row_count; n := n + c;

  -- homework deadlines
  insert into public.notifications (user_id, kind, title, link, event_key, params, priority)
  select distinct rcp, 'homework_reminder',
    case w.tag when '1h' then 'Due in 1 hour: ' else 'Due tomorrow: ' end || h.title,
    '/student/homework/' || h.id,
    'hw-rem:' || h.id || ':' || w.tag || ':' || extract(epoch from h.deadline)::bigint,
    jsonb_build_object('item', h.title, 'when', w.tag),
    case w.tag when '1h' then 'urgent' else 'normal' end
  from public.homework h
  cross join (values ('24h', interval '24 hours', interval '2 hours'), ('1h', interval '1 hour', interval '20 minutes')) as w(tag, lead, grace)
  join public.assignments a on a.homework_id = h.id
  cross join lateral public.assignment_recipients(a) rcp
  left join public.push_prefs pp on pp.user_id = rcp
  where h.deadline is not null
    and now() >= h.deadline - w.lead and now() < least(h.deadline, h.deadline - w.lead + w.grace)
    and case w.tag when '24h' then coalesce(pp.hw_remind_24h, true) else coalesce(pp.hw_remind_1h, false) end
    and not exists (select 1 from public.homework_submissions s where s.homework_id = h.id and s.student_id = rcp)
  on conflict (user_id, event_key) where event_key is not null do nothing;
  get diagnostics c = row_count; n := n + c;
  return n;
end $$;
revoke all on function public.generate_reminders() from public, anon, authenticated;

-- 7) retry tick: wakes the Worker only when a retry or an unfinished delivery is due
create or replace function public.push_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.site_url is null then return; end if;
  if exists (select 1 from public.push_deliveries where status in ('retry', 'pending') and coalesce(next_retry_at, created_at + interval '3 minutes') <= now()) then
    perform net.http_post(url := c.site_url || '/api/push/cron',
      headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', c.shared_secret),
      body := '{}'::jsonb, timeout_milliseconds := 5000);
  end if;
exception when others then
  null;
end $$;
revoke all on function public.push_tick() from public, anon, authenticated;

do $$
begin
  perform cron.schedule('tutorly-reminders', '*/5 * * * *', 'select public.generate_reminders()');
  perform cron.schedule('tutorly-push-tick', '*/2 * * * *', 'select public.push_tick()');
  perform cron.schedule('tutorly-push-cleanup', '23 3 * * *', 'delete from public.push_deliveries where created_at < now() - interval ''90 days''');
exception when others then
  raise notice 'pg_cron not available (%). Reminders and retries will not run automatically.', sqlerrm;
end $$;

-- 8) analytics for the teacher: aggregates only, no individual student data
create or replace function public.push_analytics(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; v_from timestamptz := p_from::timestamptz; v_to timestamptz := (p_to + 1)::timestamptz;
begin
  if not public.is_teacher() then raise exception 'Teacher only'; end if;
  select jsonb_build_object(
    'created', (select count(*) from notifications where created_at >= v_from and created_at < v_to),
    'read', (select count(*) from notifications where created_at >= v_from and created_at < v_to and read_at is not null),
    'by_kind', coalesce((select jsonb_object_agg(kind, c) from (select kind, count(*) c from notifications where created_at >= v_from and created_at < v_to group by kind) k), '{}'::jsonb),
    'attempts', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status <> 'skipped'),
    'sent', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status = 'sent'),
    'failed', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status = 'failed'),
    'expired', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status = 'expired'),
    'retried', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and attempt > 1),
    'skipped', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and status = 'skipped'),
    'clicked', (select count(*) from push_deliveries where created_at >= v_from and created_at < v_to and clicked_at is not null),
    'devices', (select count(*) from push_subscriptions)
  ) into r;
  return r;
end $$;
revoke all on function public.push_analytics(date, date) from public, anon;
grant execute on function public.push_analytics(date, date) to authenticated;
