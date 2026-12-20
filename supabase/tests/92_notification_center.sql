-- Notification Center: dedupe, ownership, reminders (idempotent, reschedule, eligibility), analytics access.
do $$
declare
  e uuid := 'eeeeeeee-0000-0000-0000-0000000000a1';
  h uuid := 'eeeeeeee-0000-0000-0000-0000000000b1';
  n int;
begin
  -- dedupe: same event twice -> one row; a different event is kept
  insert into public.notifications (user_id, kind, title, event_key) values (tp.s1(), 'exam', 'A', 'k:1') on conflict (user_id, event_key) where event_key is not null do nothing;
  insert into public.notifications (user_id, kind, title, event_key) values (tp.s1(), 'exam', 'A', 'k:1') on conflict (user_id, event_key) where event_key is not null do nothing;
  insert into public.notifications (user_id, kind, title, event_key) values (tp.s1(), 'exam', 'A again', 'k:2') on conflict (user_id, event_key) where event_key is not null do nothing;
  perform tp.ok(tp.count('select 1 from public.notifications where event_key like ''k:%''') = 2, 'duplicate event ignored, new event kept');

  -- own notifications only: read, delete
  perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.notifications where user_id = tp.s1()') = 0, 'student cannot read another student''s notifications');
  delete from public.notifications where user_id = tp.s1();
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where event_key like ''k:%''') = 2, 'student cannot delete another student''s notifications');
  perform tp.as_user(tp.s1());
  delete from public.notifications where event_key = 'k:2';
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where event_key = ''k:2''') = 0, 'student can delete own notification');

  -- exam reminder: 20 minutes before start -> one 30m reminder, none on a second run
  insert into public.exams (id, title, mode, status, duration_minutes, window_start, window_end)
    values (e, 'Remind me', 'group', 'published', 10, now() + interval '20 minutes', now() + interval '2 hours');
  insert into public.assignments (exam_id, target_type, student_id) values (e, 'student', tp.s1());
  perform tp.ok(public.generate_reminders() >= 1, 'exam reminder created');
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam_reminder'' and user_id = tp.s1() and priority = ''urgent''') = 1, '30m reminder is urgent and sent once');
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam_reminder'' and user_id = tp.s2()') = 0, 'untargeted student gets no reminder');
  perform public.generate_reminders();
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam_reminder'' and user_id = tp.s1()') = 1, 'no duplicate reminder on the next run');

  -- reschedule: new start time -> a fresh reminder; cancelled (draft) -> none
  update public.exams set window_start = now() + interval '25 minutes' where id = e;
  perform public.generate_reminders();
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam_reminder'' and user_id = tp.s1()') = 2, 'rescheduled exam gets a new reminder');
  delete from public.notifications where kind = 'exam_reminder';
  update public.exams set status = 'draft' where id = e;
  perform public.generate_reminders();
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam_reminder''') = 0, 'no reminder for an unpublished exam');
  update public.exams set status = 'published' where id = e;

  -- a student who already finished is skipped
  perform public.generate_reminders();
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam_reminder'' and user_id = tp.s1()') = 1, 'reminder back after republish');

  -- homework: 24h reminder window, skipped once submitted
  insert into public.homework (id, title, deadline) values (h, 'HW remind', now() + interval '23 hours');
  insert into public.assignments (homework_id, target_type, student_id) values (h, 'student', tp.s1());
  perform public.generate_reminders();
  perform tp.ok(tp.count('select 1 from public.notifications where event_key like ''hw-rem:eeeeeeee-0000-0000-0000-0000000000b1%'' and user_id = tp.s1()') = 1, 'homework reminder created');
  delete from public.notifications where event_key like 'hw-rem:eeeeeeee-0000-0000-0000-0000000000b1%';
  insert into public.homework_submissions (homework_id, student_id, attempt_no, body) values (h, tp.s1(), 1, 'done');
  perform public.generate_reminders();
  perform tp.ok(tp.count('select 1 from public.notifications where event_key like ''hw-rem:eeeeeeee-0000-0000-0000-0000000000b1%''') = 0, 'no homework reminder after submitting');

  -- opt-out of 30m exam reminders
  delete from public.notifications where kind = 'exam_reminder';
  update public.push_prefs set exam_remind_30m = false where user_id = tp.s1();
  perform public.generate_reminders();
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam_reminder''') = 0, 'reminder preference respected');

  -- delivery log is closed to clients; analytics is teacher-only
  perform tp.as_user(tp.s1());
  begin
    perform 1 from public.push_deliveries;
    raise exception 'FAIL: student read push_deliveries';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin
    perform public.push_analytics(current_date, current_date);
    raise exception 'FAIL: student ran analytics';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;
  perform tp.as_user(tp.t());
  perform tp.ok((public.push_analytics(current_date - 1, current_date) ->> 'created')::int >= 1, 'teacher can read analytics');
  reset role;
end $$;
