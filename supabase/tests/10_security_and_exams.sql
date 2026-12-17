-- Database test suite: RLS isolation, exam engine, deactivation, homework, problem box.
-- Every block raises on failure; run.sh stops at the first one.

create schema tp;
grant usage on schema tp to authenticated, anon;

create function tp.t()  returns uuid language sql immutable as $$ select 'aaaaaaaa-0000-0000-0000-000000000001'::uuid $$;
create function tp.s1() returns uuid language sql immutable as $$ select 'bbbbbbbb-0000-0000-0000-000000000001'::uuid $$;
create function tp.s2() returns uuid language sql immutable as $$ select 'bbbbbbbb-0000-0000-0000-000000000002'::uuid $$;
create function tp.s3() returns uuid language sql immutable as $$ select 'bbbbbbbb-0000-0000-0000-000000000003'::uuid $$;
create function tp.g1() returns uuid language sql immutable as $$ select 'cccccccc-0000-0000-0000-000000000001'::uuid $$;
create function tp.g2() returns uuid language sql immutable as $$ select 'cccccccc-0000-0000-0000-000000000002'::uuid $$;
create function tp.e1() returns uuid language sql immutable as $$ select 'dddddddd-0000-0000-0000-000000000001'::uuid $$;
grant execute on all functions in schema tp to authenticated, anon;

create function tp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
end $$;

create function tp.count(stmt text) returns bigint language plpgsql as $$
declare n bigint;
begin execute 'select count(*) from (' || stmt || ') x' into n; return n; end $$;

create function tp.raises(stmt text, expect text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm ilike '%' || expect || '%' then return; end if;
    raise exception 'FAIL: wrong error for [%]: got [%], wanted [%]', stmt, sqlerrm, expect;
  end;
  raise exception 'FAIL: expected error [%] from [%]', expect, stmt;
end $$;
grant execute on all functions in schema tp to authenticated, anon;

-- ------------------------------------------------------------------ setup (superuser)
insert into auth.users (id, email) values
  (tp.t(), 'teacher@example.com'), (tp.s1(), 's26-001@students'), (tp.s2(), 's26-002@students'), (tp.s3(), 's26-003@students');
insert into public.profiles (id, role, full_name, student_code) values
  (tp.t(), 'teacher', 'Teacher', null),
  (tp.s1(), 'student', 'Student One', 'S26-001'),
  (tp.s2(), 'student', 'Student Two', 'S26-002'),
  (tp.s3(), 'student', 'Student Three', 'S26-003');
insert into public.groups (id, name) values (tp.g1(), 'Batch A'), (tp.g2(), 'Batch B');
insert into public.group_members (group_id, student_id) values (tp.g1(), tp.s1()), (tp.g1(), tp.s3()), (tp.g2(), tp.s2());

-- ------------------------------------------------------------------ teacher builds a competitive exam
do $$
begin
  perform tp.as_user(tp.t());
  perform tp.ok(public.is_teacher(), 'teacher recognised');
  insert into public.exams (id, title, mode, status, duration_minutes, window_start, window_end, attempt_limit,
                            count_policy, negative_marks, result_visibility, results_after_close, leaderboard_visible)
  values (tp.e1(), 'Algebra Quiz', 'group', 'draft', 20, now() - interval '1 hour', now() + interval '1 hour',
          1, 'first', 0.25, 'full', true, true);
  perform public.save_exam_questions(tp.e1(), '[
    {"body":"2+2?","marks":2,"options":["3","4","5"],"correct":1},
    {"body":"3*3?","marks":2,"options":["6","9"],"correct":1},
    {"body":"10-3?","marks":1,"options":["7","8"],"correct":0}]'::jsonb);
  insert into public.assignments (exam_id, target_type, group_id) values (tp.e1(), 'group', tp.g1());
  update public.exams set status = 'published' where id = tp.e1();
  perform tp.raises($q$select public.save_exam_questions(tp.e1(), '[{"body":"x","options":["a"],"correct":0}]'::jsonb)$q$, 'at least 2 options');
  perform tp.raises($q$select public.save_exam_questions(tp.e1(), '[{"body":"x","options":["a","b"],"correct":5}]'::jsonb)$q$, 'valid correct');
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam''') = 2, 'exam publish notifies exactly the 2 group members');
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''exam'' and user_id = tp.s2()') = 0, 'non-member not notified');
end $$;

-- ------------------------------------------------------------------ isolation: what students can and cannot read
do $$
declare n int;
begin
  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.exams') = 1, 's1 sees only the assigned exam');
  perform tp.ok(tp.count('select 1 from public.questions') = 0, 'student cannot read questions directly');
  perform tp.ok(tp.count('select 1 from public.options') = 0, 'student cannot read options directly');
  perform tp.ok(tp.count('select 1 from public.question_keys') = 0, 'student cannot read answer keys');
  perform tp.ok(tp.count('select 1 from public.attempts') = 0, 'student cannot read attempts directly');
  perform tp.ok(tp.count('select 1 from public.profiles') = 1, 'student sees only own profile');
  perform tp.ok(tp.count('select 1 from public.group_members') = 1, 'student sees only own membership');
  perform tp.ok(tp.count('select 1 from public.activity_log') = 0, 'student cannot read activity log');
  perform tp.raises('insert into public.attempts (exam_id, version_id, student_id, mode) values (tp.e1(), gen_random_uuid(), tp.s1(), ''competitive'')', 'row-level security');
  update public.profiles set role = 'teacher' where id = tp.s1();
  get diagnostics n = row_count;
  perform tp.ok(n = 0, 'student cannot promote self');
  perform tp.raises('select public.finalize_attempt(gen_random_uuid())', 'permission denied');
  perform tp.raises('select public.save_exam_questions(tp.e1(), ''[]''::jsonb)', 'forbidden');
  perform tp.raises('select public.exam_roster(tp.e1())', 'forbidden');

  perform tp.as_user(tp.s2()) ; -- s2 is not assigned to the exam
  reset role; perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.exams') = 0, 's2 cannot see exam of another group');
  perform tp.raises('select public.start_attempt(tp.e1())', 'not_allowed');
  reset role;
end $$;

-- anon has no access at all
do $$
begin
  set local role anon;
  perform tp.ok(tp.count('select 1 from public.exams') = 0, 'anon reads nothing');
  perform tp.raises('select public.start_attempt(tp.e1())', 'permission denied');
  reset role;
end $$;

-- ------------------------------------------------------------------ competitive attempt, marking, secrecy
do $$
declare v_att uuid; v_paper jsonb; v_q jsonb; v_opts jsonb; r record;
begin
  perform tp.as_user(tp.s1());
  v_att := public.start_attempt(tp.e1());
  perform tp.ok(v_att = public.start_attempt(tp.e1()), 'starting again resumes the same attempt');
  v_paper := public.get_attempt_paper(v_att);
  perform tp.ok(jsonb_array_length(v_paper->'questions') = 3, 'paper has 3 questions');
  perform tp.ok(position('correct' in v_paper::text) = 0, 'paper leaks no answer key');
  perform tp.ok(v_paper->'attempt'->>'mode' = 'competitive', 'inside window = competitive');

  -- q1 correct (index 1), q2 wrong (index 0), q3 skipped
  v_q := v_paper->'questions'->0; v_opts := v_q->'options';
  perform tp.ok(public.save_answer(v_att, (v_q->>'id')::uuid, (v_opts->1->>'id')::uuid) = 'ok', 'save q1');
  v_q := v_paper->'questions'->1; v_opts := v_q->'options';
  perform tp.ok(public.save_answer(v_att, (v_q->>'id')::uuid, (v_opts->0->>'id')::uuid) = 'ok', 'save q2');
  -- changing an answer overwrites it
  perform public.save_answer(v_att, (v_q->>'id')::uuid, (v_opts->1->>'id')::uuid);
  perform public.save_answer(v_att, (v_q->>'id')::uuid, (v_opts->0->>'id')::uuid);
  -- option of a different question is rejected
  perform tp.raises(format('select public.save_answer(%L, %L, %L)', v_att, v_q->>'id', v_paper->'questions'->0->'options'->0->>'id'), 'bad_option');

  perform public.submit_attempt(v_att);
  select * into r from public.my_attempts(tp.e1()) limit 1;
  perform tp.ok(r.status = 'submitted', 'submitted');
  perform tp.ok(r.score is null and r.level = 'none', 'score hidden until the window closes');
  perform tp.raises('select public.start_attempt(tp.e1())', 'attempt_limit');
  perform tp.ok(jsonb_array_length(public.get_attempt_paper(v_att)->'questions') = 0, 'no questions served after submit');
  perform tp.ok(public.get_attempt_review(v_att)->>'level' = 'none', 'review blocked before close');
  reset role;

  select * into r from public.attempts where id = v_att;
  perform tp.ok(r.score = 1.5, format('score = 2 - 2*0.25 = 1.5, got %s', r.score));
  perform tp.ok(r.correct = 1 and r.wrong = 1 and r.skipped = 1, 'correct/wrong/skipped counts');

  -- s3 answers everything correctly
  perform tp.as_user(tp.s3());
  v_att := public.start_attempt(tp.e1());
  v_paper := public.get_attempt_paper(v_att);
  perform public.save_answer(v_att, (v_paper->'questions'->0->>'id')::uuid, (v_paper->'questions'->0->'options'->1->>'id')::uuid);
  perform public.save_answer(v_att, (v_paper->'questions'->1->>'id')::uuid, (v_paper->'questions'->1->'options'->1->>'id')::uuid);
  perform public.save_answer(v_att, (v_paper->'questions'->2->>'id')::uuid, (v_paper->'questions'->2->'options'->0->>'id')::uuid);
  perform public.submit_attempt(v_att);
  reset role;
  select * into r from public.attempts where id = v_att;
  perform tp.ok(r.score = 5 and r.correct = 3, 's3 scores 5');
end $$;

-- leaderboard hidden from students while the window is open; teacher always sees it
do $$
declare r record;
begin
  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.exam_leaderboard(tp.e1())') = 0, 'leaderboard hidden from students during window');
  reset role; perform tp.as_user(tp.t());
  perform tp.ok(tp.count('select 1 from public.exam_leaderboard(tp.e1())') = 2, 'teacher sees leaderboard');
  select * into r from public.exam_leaderboard(tp.e1()) order by rank limit 1;
  perform tp.ok(r.student_id = tp.s3() and r.rank = 1, 'highest score ranks first');
  perform tp.ok(tp.count('select 1 from public.exam_roster(tp.e1()) where submitted') = 2, 'roster: both submitted');
  reset role;
end $$;

-- ------------------------------------------------------------------ window closes: practice mode, immutable competitive result
do $$
declare v_att uuid; v_paper jsonb; r record; i int;
begin
  update public.exams set window_start = now() - interval '2 hours', window_end = now() - interval '1 hour' where id = tp.e1();

  perform tp.as_user(tp.s1());
  select * into r from public.my_attempts(tp.e1()) where mode = 'competitive';
  perform tp.ok(r.level = 'full' and r.score = 1.5 and r.correct = 1, 'after close the student sees full result');
  perform tp.ok(public.get_attempt_review(r.id)->>'level' = 'full', 'review opens after close');
  perform tp.ok(jsonb_array_length(public.get_attempt_review(r.id)->'questions') = 3, 'review has the 3 questions');
  perform tp.ok(tp.count('select 1 from public.exam_leaderboard(tp.e1())') = 2, 'leaderboard visible after close');
  perform tp.ok((select is_me from public.exam_leaderboard(tp.e1()) where student_id = tp.s1()), 'is_me flag set');

  v_att := public.start_attempt(tp.e1());
  v_paper := public.get_attempt_paper(v_att);
  perform tp.ok(v_paper->'attempt'->>'mode' = 'practice', 'after close = practice');
  for i in 0..2 loop
    perform public.save_answer(v_att, (v_paper->'questions'->i->>'id')::uuid, (v_paper->'questions'->i->'options'->(case i when 2 then 0 else 1 end)->>'id')::uuid);
  end loop;
  perform public.submit_attempt(v_att);
  -- practice can be repeated without limit
  v_att := public.start_attempt(tp.e1());
  perform public.submit_attempt(v_att);
  perform tp.ok((select score from public.exam_leaderboard(tp.e1()) where student_id = tp.s1()) = 1.5, 'practice never changes the competitive result');
  perform tp.ok(tp.count('select 1 from public.exam_leaderboard(tp.e1())') = 2, 'practice never adds leaderboard rows');
  reset role;

  perform tp.ok(tp.count('select 1 from public.attempts where mode = ''practice''') = 2, 'two practice attempts stored separately');

  -- another student cannot open s1's answer sheet
  select id into v_att from public.attempts where student_id = tp.s1() and mode = 'competitive';
  perform tp.as_user(tp.s3());
  perform tp.raises(format('select public.get_attempt_review(%L)', v_att), 'not_found');
  perform tp.ok(tp.count('select 1 from public.my_attempts()') = 1, 'my_attempts lists only own competitive attempt');
  reset role;
end $$;

-- ------------------------------------------------------------------ versioning: editing never rewrites history
do $$
declare v_att uuid; v_rev jsonb;
begin
  select id into v_att from public.attempts where student_id = tp.s1() and mode = 'competitive';
  perform tp.as_user(tp.t());
  perform public.save_exam_questions(tp.e1(), '[{"body":"Brand new?","marks":5,"options":["yes","no"],"correct":0}]'::jsonb);
  perform tp.ok((select current_version from public.exams where id = tp.e1()) = 2, 'edit after attempts creates version 2');
  v_rev := public.get_attempt_review(v_att);
  perform tp.ok(jsonb_array_length(v_rev->'questions') = 3, 'old attempt still shows its original 3 questions');
  perform tp.ok((v_rev->'attempt'->>'score')::numeric = 1.5, 'old score unchanged');
  perform tp.ok((v_rev->'attempt'->>'total_marks')::numeric = 5, 'old total marks unchanged');
  perform public.save_exam_questions(tp.e1(), '[{"body":"Brand new?","marks":5,"options":["yes","no"],"correct":0},{"body":"Again?","options":["a","b"],"correct":1}]'::jsonb);
  perform tp.ok((select current_version from public.exams where id = tp.e1()) = 2, 'edits without attempts stay in the same version');
  reset role;
end $$;

-- ------------------------------------------------------------------ individual self-paced exam and deadline enforcement
do $$
declare v_att uuid; v_paper jsonb; v_res text; r record;
begin
  perform tp.as_user(tp.t());
  insert into public.exams (id, title, mode, status, duration_minutes, attempt_limit, result_visibility)
  values ('dddddddd-0000-0000-0000-000000000002', 'Solo drill', 'individual', 'draft', 10, 2, 'full');
  perform public.save_exam_questions('dddddddd-0000-0000-0000-000000000002',
    '[{"body":"q1","options":["a","b"],"correct":0},{"body":"q2","options":["a","b"],"correct":0}]'::jsonb);
  insert into public.assignments (exam_id, target_type, student_id) values ('dddddddd-0000-0000-0000-000000000002', 'student', tp.s1());
  update public.exams set status = 'published' where id = 'dddddddd-0000-0000-0000-000000000002';
  reset role;

  perform tp.as_user(tp.s1());
  v_att := public.start_attempt('dddddddd-0000-0000-0000-000000000002');
  v_paper := public.get_attempt_paper(v_att);
  perform tp.ok(v_paper->'attempt'->>'mode' = 'selfpaced', 'individual exam = selfpaced');
  perform tp.ok(public.save_answer(v_att, (v_paper->'questions'->0->>'id')::uuid, (v_paper->'questions'->0->'options'->0->>'id')::uuid) = 'ok', 'answer inside the time');
  reset role;

  update public.attempts set deadline_at = now() - interval '1 minute' where id = v_att;  -- time runs out

  perform tp.as_user(tp.s1());
  v_res := public.save_answer(v_att, (v_paper->'questions'->1->>'id')::uuid, (v_paper->'questions'->1->'options'->0->>'id')::uuid);
  perform tp.ok(v_res = 'time_up', 'late answer is refused');
  reset role;
  select * into r from public.attempts where id = v_att;
  perform tp.ok(r.status = 'submitted' and r.correct = 1 and r.skipped = 1, 'attempt auto-finalized; late answer not counted');
  perform tp.ok(r.submitted_at <= r.deadline_at, 'submit time capped at the deadline');

  -- cron-style finalization of an abandoned attempt
  perform tp.as_user(tp.s1());
  v_att := public.start_attempt('dddddddd-0000-0000-0000-000000000002');
  reset role;
  update public.attempts set deadline_at = now() - interval '1 second' where id = v_att;
  perform tp.ok(public.finalize_expired_attempts() = 1, 'background job finalizes abandoned attempts');
  perform tp.as_user(tp.s1());
  perform tp.raises('select public.start_attempt(''dddddddd-0000-0000-0000-000000000002'')', 'attempt_limit');
  reset role;
  -- teacher override gives one more attempt
  insert into public.exam_overrides (exam_id, student_id, extra_attempts) values ('dddddddd-0000-0000-0000-000000000002', tp.s1(), 1);
  perform tp.as_user(tp.s1());
  perform tp.ok(public.start_attempt('dddddddd-0000-0000-0000-000000000002') is not null, 'per-student extra attempt works');
  reset role;
end $$;

-- attempts-left reflects limits and teacher exceptions
do $$
declare st jsonb;
begin
  perform tp.as_user(tp.s1());
  st := public.exam_status_for_me('dddddddd-0000-0000-0000-000000000002');
  perform tp.ok((st->>'attempts_left')::int = 0, format('s1 has used both attempts + the extra one is in progress/used, got %s', st));
  reset role; perform tp.as_user(tp.s2());
  perform tp.raises('select public.exam_status_for_me(''dddddddd-0000-0000-0000-000000000002'')', 'not_allowed');
  reset role;
end $$;

-- ------------------------------------------------------------------ first vs best counting, negative marking
do $$
declare v_att uuid; v_paper jsonb; r record;
  e3 constant uuid := 'dddddddd-0000-0000-0000-000000000003';
  e4 constant uuid := 'dddddddd-0000-0000-0000-000000000004';
begin
  perform tp.as_user(tp.t());
  insert into public.exams (id, title, mode, status, duration_minutes, window_start, window_end, attempt_limit, count_policy)
  values (e3, 'Best counts', 'group', 'draft', 5, now() - interval '1 hour', now() + interval '1 hour', 2, 'best'),
         (e4, 'First counts', 'group', 'draft', 5, now() - interval '1 hour', now() + interval '1 hour', 2, 'first');
  perform public.save_exam_questions(e3, '[{"body":"q","options":["a","b"],"correct":0}]'::jsonb);
  perform public.save_exam_questions(e4, '[{"body":"q","options":["a","b"],"correct":0}]'::jsonb);
  insert into public.assignments (exam_id, target_type, group_id) values (e3, 'group', tp.g1()), (e4, 'group', tp.g1());
  update public.exams set status = 'published' where id in (e3, e4);
  reset role;

  perform tp.as_user(tp.s1());
  -- attempt 1: wrong, attempt 2: right, on both exams
  for r in select unnest(array[e3, e4]) as ex loop
    v_att := public.start_attempt(r.ex);
    v_paper := public.get_attempt_paper(v_att);
    perform public.save_answer(v_att, (v_paper->'questions'->0->>'id')::uuid, (v_paper->'questions'->0->'options'->1->>'id')::uuid);
    perform public.submit_attempt(v_att);
    v_att := public.start_attempt(r.ex);
    v_paper := public.get_attempt_paper(v_att);
    perform public.save_answer(v_att, (v_paper->'questions'->0->>'id')::uuid, (v_paper->'questions'->0->'options'->0->>'id')::uuid);
    perform public.submit_attempt(v_att);
  end loop;
  reset role;

  perform tp.as_user(tp.t());
  perform tp.ok((select score from public.exam_leaderboard(e3)) = 1, 'best policy: the better attempt counts');
  perform tp.ok((select score from public.exam_leaderboard(e4)) = 0, 'first policy: the first attempt counts');
  reset role;
end $$;

-- ------------------------------------------------------------------ deactivation keeps history, blocks access
do $$
declare v_before bigint;
begin
  select count(*) into v_before from public.attempts where student_id = tp.s3();
  update public.profiles set status = 'inactive', deactivated_at = now() where id = tp.s3();

  perform tp.as_user(tp.s3());
  perform tp.ok(public.is_active_student() = false, 'inactive student is not active');
  perform tp.ok(tp.count('select 1 from public.exams') = 0, 'inactive student sees no exams');
  perform tp.ok(tp.count('select 1 from public.profiles') = 0, 'inactive student sees no profile');
  perform tp.ok(tp.count('select 1 from public.my_attempts()') = 0, 'inactive student sees no attempts');
  perform tp.raises('select public.start_attempt(tp.e1())', 'not_allowed');
  reset role;

  perform tp.as_user(tp.t());
  perform tp.ok(tp.count('select 1 from public.attempts where student_id = tp.s3()') = v_before, 'results preserved for inactive student');
  perform tp.ok(tp.count('select 1 from public.exam_leaderboard(tp.e1()) where student_id = tp.s3()') = 1, 'leaderboard keeps the inactive student');
  perform tp.ok(tp.count('select 1 from public.exam_roster(tp.e1()) where student_id = tp.s3()') = 0, 'inactive student leaves "not submitted" rosters');
  reset role;

  update public.profiles set status = 'active', deactivated_at = null where id = tp.s3();
  perform tp.as_user(tp.s3());
  perform tp.ok(tp.count('select 1 from public.exams') = 3, 'reactivated student sees assigned exams again');
  reset role;
end $$;

-- ------------------------------------------------------------------ assignments: all / group / student
do $$
declare r1 uuid := gen_random_uuid(); r2 uuid := gen_random_uuid(); n1 uuid := gen_random_uuid(); n2 uuid := gen_random_uuid();
begin
  perform tp.as_user(tp.t());
  insert into public.resources (id, title, drive_url) values (r1, 'For everyone', 'https://drive.google.com/file/d/abc/view'),
                                                              (r2, 'Batch B only', 'https://drive.google.com/file/d/def/view');
  insert into public.assignments (resource_id, target_type) values (r1, 'all');
  insert into public.assignments (resource_id, target_type, group_id) values (r2, 'group', tp.g2());
  insert into public.notices (id, title) values (n1, 'Visible now');
  insert into public.notices (id, title, publish_at) values (n2, 'Scheduled', now() + interval '1 day');
  insert into public.assignments (notice_id, target_type) values (n1, 'all'), (n2, 'all');
  reset role;

  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.resources') = 1, 's1: only the "all" resource');
  perform tp.ok(tp.count('select 1 from public.notices') = 1, 's1: scheduled notice stays hidden');
  reset role; perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.resources') = 2, 's2: all + own group resource');
  reset role;

  -- leaving a group removes access to its content, keeps history
  update public.group_members set left_at = now() where group_id = tp.g2() and student_id = tp.s2();
  perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.resources') = 1, 'left group: group content no longer visible');
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''resource'' and user_id = tp.s2()') = 2, 'notifications were sent on assignment');
end $$;

-- ------------------------------------------------------------------ homework rules
do $$
declare h1 uuid := gen_random_uuid(); h2 uuid := gen_random_uuid(); h3 uuid := gen_random_uuid(); sid uuid;
begin
  perform tp.as_user(tp.t());
  insert into public.homework (id, title, deadline, allow_resubmit) values (h1, 'HW one', now() + interval '1 day', false);
  insert into public.homework (id, title, deadline, allow_images, allow_resubmit) values (h2, 'HW two', now() + interval '1 day', true, true);
  insert into public.homework (id, title, deadline) values (h3, 'HW late', now() + interval '1 day');
  insert into public.assignments (homework_id, target_type, group_id) values (h1, 'group', tp.g1()), (h2, 'group', tp.g1()), (h3, 'group', tp.g1());
  reset role;

  perform tp.as_user(tp.s1());
  sid := public.submit_homework(h1, 'my answer', '{}', null);
  perform tp.raises(format('select public.submit_homework(%L, ''again'', ''{}'', null)', h1), 'resubmit_not_allowed');
  perform tp.raises(format('select public.submit_homework(%L, '''', ''{}'', null)', h2), 'empty_submission');
  perform tp.raises(format('select public.submit_homework(%L, ''x'', array[%L], null)', h2, tp.s3()::text || '/steal.jpg'), 'bad_image_path');
  perform public.submit_homework(h2, 'v1', array[tp.s1()::text || '/a.jpg'], null);
  perform public.submit_homework(h2, 'v2', '{}', null);
  perform tp.ok((select max(attempt_no) from public.homework_submissions where homework_id = h2) = 2, 'resubmission creates attempt 2');
  perform tp.raises(format('select public.submit_homework(%L, ''x'', array[%L], null)', h1, tp.s1()::text || '/a.jpg'), 'images_not_allowed');
  perform tp.ok(tp.count('select 1 from public.homework_submissions') = 3, 's1 sees own submissions');
  reset role;

  update public.homework set deadline = now() - interval '1 minute' where id = h3;
  perform tp.as_user(tp.s1());
  perform tp.raises(format('select public.submit_homework(%L, ''late'', ''{}'', null)', h3), 'deadline_passed');
  reset role;
  perform tp.as_user(tp.s2());
  perform tp.raises(format('select public.submit_homework(%L, ''x'', ''{}'', null)', h1), 'not_allowed');
  perform tp.ok(tp.count('select 1 from public.homework_submissions') = 0, 's2 sees no one else''s submissions');
  reset role;

  perform tp.as_user(tp.t());
  perform tp.ok(tp.count(format('select 1 from public.homework_roster(%L) where submission_id is null', h1)) = 1, 'roster lists the student who has not submitted');
  update public.homework_submissions set status = 'reviewed', feedback = 'Good' where id = sid;
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''feedback'' and user_id = tp.s1()') = 1, 'student notified of feedback');
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''homework'' and user_id = tp.t()') = 3, 'teacher notified of submissions');
end $$;

-- ------------------------------------------------------------------ problem box
do $$
declare p1 uuid := gen_random_uuid();
begin
  perform tp.as_user(tp.s1());
  insert into public.problems (id, student_id, subject, body) values (p1, tp.s1(), 'Math', 'How do I factor x^2-9?');
  perform tp.raises('insert into public.problems (student_id, body) values (tp.s2(), ''as someone else'')', 'row-level security');
  perform tp.raises('insert into public.problems (student_id, body, status) values (tp.s1(), ''sneaky'', ''answered'')', 'row-level security');
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''problem'' and user_id = tp.t()') = 1, 'teacher notified of the question');

  perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.problems') = 0, 's2 cannot read s1 questions');
  reset role;

  perform tp.as_user(tp.t());
  insert into public.problem_replies (problem_id, body) values (p1, '(x-3)(x+3)');
  perform tp.ok((select status from public.problems where id = p1) = 'answered', 'reply marks the question answered');
  reset role;

  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.problem_replies') = 1, 's1 sees the reply');
  reset role; perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.problem_replies') = 0, 's2 sees no replies');
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where kind = ''reply'' and user_id = tp.s1()') = 1, 'student notified of the reply');
end $$;

-- ------------------------------------------------------------------ lecture calendar, notifications, storage, stats
do $$
begin
  perform tp.as_user(tp.t());
  insert into public.lecture_sessions (group_id, lecture_date, topic) values (tp.g1(), current_date, 'Factoring'), (tp.g2(), current_date, 'Graphs');
  perform tp.raises('insert into public.lecture_sessions (group_id, lecture_date) values (tp.g1(), current_date)', 'duplicate key');
  perform tp.ok(tp.count('select 1 from public.exam_question_stats(''dddddddd-0000-0000-0000-000000000003'')') = 1, 'question stats work');
  perform tp.ok(public.next_student_code() ~ '^S[0-9]{2}-[0-9]{3}$', 'student code format');
  reset role;

  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.lecture_sessions') = 1, 's1 sees only own group lectures');
  update public.notifications set read_at = now() where user_id = tp.s1();
  perform tp.ok(tp.count('select 1 from public.notifications where read_at is not null') > 0, 'student can mark own notifications read');
  perform tp.ok(tp.count('select 1 from public.notifications where user_id <> tp.s1()') = 0, 'student cannot see others notifications');
  perform tp.raises('select public.next_student_code()', 'forbidden');
  -- storage: only inside own folder
  insert into storage.objects (bucket_id, name) values ('attachments', tp.s1()::text || '/ok.jpg');
  perform tp.raises('insert into storage.objects (bucket_id, name) values (''attachments'', tp.s2()::text || ''/nope.jpg'')', 'row-level security');
  perform tp.ok(tp.count('select 1 from storage.objects') = 1, 'student reads only own storage folder');
  reset role;
end $$;

-- ------------------------------------------------------------------ richer questions (0007)
do $$
declare v_att uuid; v_paper jsonb; v_rev jsonb; e2 uuid;
begin
  perform tp.as_user(tp.t());
  insert into public.exams (id, title, mode, status, attempt_limit, result_visibility, results_after_close)
  values ('dddddddd-0000-0000-0000-0000000000f7', 'Bangla MCQ', 'individual', 'draft', 1, 'full', false);
  perform public.save_exam_questions('dddddddd-0000-0000-0000-0000000000f7', '[
    {"body":"Which are true?","statements":["i. first","ii. second","iii. third"],"label_style":"bn",
     "options":["i ও ii","i ও iii","ii ও iii","i, ii ও iii","none"],"correct":3,"explanation":"All three hold.","marks":2},
    {"body":"Plain?","options":["a","b"],"correct":0}]'::jsonb);
  perform tp.ok((select count(*) from public.questions q join public.exam_versions v on v.id = q.version_id
                 where v.exam_id = 'dddddddd-0000-0000-0000-0000000000f7' and array_length(q.statements, 1) = 3
                   and q.label_style = 'bn' and q.explanation = 'All three hold.') = 1, 'statements, label style and explanation saved');
  perform tp.ok((select count(*) from public.options o join public.questions q on q.id = o.question_id
                 where q.body = 'Which are true?') = 5, 'five options stored');
  perform tp.raises($q$select public.save_exam_questions('dddddddd-0000-0000-0000-0000000000f7', '[{"body":"x","options":["1","2","3","4","5","6","7","8","9"],"correct":0}]'::jsonb)$q$, 'more than 8 options');
  perform tp.raises($q$select public.save_exam_questions('dddddddd-0000-0000-0000-0000000000f7', '[{"body":"x","options":["a","b"],"correct":0,"label_style":"zz"}]'::jsonb)$q$, 'label style');
  perform public.save_exam_questions('dddddddd-0000-0000-0000-0000000000f7', '[
    {"body":"Which are true?","statements":["i. first","ii. second","iii. third"],"label_style":"bn",
     "options":["i ও ii","i ও iii","ii ও iii","i, ii ও iii","none"],"correct":3,"explanation":"All three hold.","marks":2},
    {"body":"Plain?","options":["a","b"],"correct":0}]'::jsonb);
  insert into public.assignments (exam_id, target_type, student_id) values ('dddddddd-0000-0000-0000-0000000000f7', 'student', tp.s1());
  update public.exams set status = 'published' where id = 'dddddddd-0000-0000-0000-0000000000f7';
  e2 := public.duplicate_exam('dddddddd-0000-0000-0000-0000000000f7');
  perform tp.ok((select count(*) from public.questions q join public.exam_versions v on v.id = q.version_id
                 where v.exam_id = e2 and q.explanation is not null and q.label_style = 'bn') = 1, 'duplicate keeps the new fields');
  reset role;

  perform tp.as_user(tp.s1());
  v_att := public.start_attempt('dddddddd-0000-0000-0000-0000000000f7');
  v_paper := public.get_attempt_paper(v_att);
  perform tp.ok(v_paper->'questions'->0->'statements' is not null and jsonb_array_length(v_paper->'questions'->0->'statements') = 3, 'paper carries statements');
  perform tp.ok(v_paper->'questions'->0->>'label_style' = 'bn', 'paper carries label style');
  perform tp.ok(position('explanation' in v_paper::text) = 0, 'paper never carries explanations');
  perform tp.ok(position('All three hold' in v_paper::text) = 0, 'explanation text not in paper');
  perform public.submit_attempt(v_att);
  v_rev := public.get_attempt_review(v_att);
  perform tp.ok(v_rev->>'level' = 'full', 'review is full for this exam');
  perform tp.ok(v_rev->'questions'->0->>'explanation' = 'All three hold.', 'review shows the explanation');
  reset role;
end $$;
