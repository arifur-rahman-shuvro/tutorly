-- Phase 3: sessions, attendance RLS, audited corrections, schedule generation.
do $$
declare s1 uuid := 'ffffffff-0000-0000-0000-000000000001'; s2 uuid := 'ffffffff-0000-0000-0000-000000000002';
        sx uuid := 'ffffffff-0000-0000-0000-000000000003'; n int;
begin
  perform tp.as_user(tp.t());
  insert into public.lecture_sessions (id, group_id, lecture_date, status) values (s1, tp.g2(), '2031-03-03', 'held'), (s2, tp.g2(), '2031-03-04', 'held');
  insert into public.lecture_sessions (id, group_id, lecture_date, status) values (sx, tp.g1(), '2031-03-03', 'held');
  insert into public.session_summaries (session_id, body, published) values (s1, 'Covered factors', true), (s2, 'Draft notes', false);
  -- tp.s1 is in g2; mark attendance
  n := public.save_attendance(s1, '[{"student_id":"bbbbbbbb-0000-0000-0000-000000000001","status":"present"}]'::jsonb);
  perform tp.ok(n = 1, 'attendance saved');
  perform public.save_attendance(s2, '[{"student_id":"bbbbbbbb-0000-0000-0000-000000000001","status":"absent"}]'::jsonb);
  -- not a member is rejected
  begin perform public.save_attendance(s1, '[{"student_id":"bbbbbbbb-0000-0000-0000-000000000003","status":"present"}]'::jsonb); raise exception 'FAIL: non-member marked'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.save_attendance(s1, '[{"student_id":"bbbbbbbb-0000-0000-0000-000000000001","status":"maybe"}]'::jsonb); raise exception 'FAIL: bad status'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  -- a correction is audited, a same-status resave is not
  perform public.save_attendance(s1, '[{"student_id":"bbbbbbbb-0000-0000-0000-000000000001","status":"present"}]'::jsonb);
  perform tp.ok(tp.count('select 1 from public.audit_logs where action = ''attendance.corrected''') = 0, 'no audit without a change');
  perform public.save_attendance(s1, '[{"student_id":"bbbbbbbb-0000-0000-0000-000000000001","status":"late"}]'::jsonb);
  perform tp.ok(tp.count('select 1 from public.audit_logs where action = ''attendance.corrected''') = 1, 'correction audited');
  -- summary
  perform tp.ok((select present + late from public.attendance_summary(tp.g2(), '2031-03-01', '2031-03-31') where student_id = tp.s1()) = 1, 'summary counts late as attended');
  perform tp.ok((select absent from public.attendance_summary(tp.g2(), '2031-03-01', '2031-03-31') where student_id = tp.s1()) = 1, 'summary counts absent');
  -- schedule generation (2031-03-03 is a Monday => dow 1)
  insert into public.class_schedules (group_id, weekday, start_time) values (tp.g2(), 1, '17:00');
  n := public.generate_sessions(tp.g2(), '2031-03-10', '2031-03-24');
  perform tp.ok(n = 3, 'three Mondays generated');
  n := public.generate_sessions(tp.g2(), '2031-03-10', '2031-03-24');
  perform tp.ok(n = 0, 'generation is idempotent');
  begin perform public.generate_sessions(tp.g2(), '2031-01-01', '2031-12-31'); raise exception 'FAIL: huge range'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;

  -- student s1 (in g2): own attendance only, published summaries only, own batch sessions only
  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.attendance') = 2, 'student sees own attendance');
  perform tp.ok(tp.count('select 1 from public.session_summaries') = 1, 'student sees only published summaries');
  perform tp.ok(tp.count('select 1 from public.lecture_sessions where id = ''ffffffff-0000-0000-0000-000000000003''') = 0, 'student cannot see another batch session');
  perform tp.ok(tp.count('select 1 from public.class_schedules') = 1, 'student sees own batch schedule');
  begin update public.attendance set status = 'present'; raise exception 'FAIL: student edited attendance'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.save_attendance(s1, '[]'::jsonb); raise exception 'FAIL: student called save_attendance'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.attendance_summary(tp.g2(), '2031-03-01', '2031-03-31'); raise exception 'FAIL: student read summary'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;

  -- unrelated student sees none of it
  perform tp.as_user(tp.s3());
  perform tp.ok(tp.count('select 1 from public.attendance') = 0, 'other student sees no attendance');
  perform tp.ok(tp.count('select 1 from public.session_summaries') = 0, 'other student sees no summaries');
  reset role;
end $$;
