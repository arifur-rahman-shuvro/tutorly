-- Exam engine. Every rule that must not be bypassed (deadlines, attempt limits, marking,
-- ranking, answer-key secrecy) lives here, not in the browser.

-- ---------------------------------------------------------------- teacher: save questions (versioned)
-- p_questions: [{"body":"...","marks":1,"options":["a","b","c","d"],"correct":2}, ...]
-- If attempts already exist on the current version, a NEW version is created so history never changes.
create or replace function public.save_exam_questions(p_exam uuid, p_questions jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_cur int; v_ver uuid; v_used boolean;
  q jsonb; o text; v_qid uuid; v_oid uuid; v_correct_oid uuid;
  qpos int := 0; opos int; v_marks numeric; v_idx int;
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_questions) <> 'array' then raise exception 'questions must be an array'; end if;

  select current_version into v_cur from public.exams where id = p_exam for update;
  if not found then raise exception 'exam not found'; end if;

  select id into v_ver from public.exam_versions where exam_id = p_exam and version_no = v_cur;
  if v_ver is null then
    insert into public.exam_versions (exam_id, version_no) values (p_exam, v_cur) returning id into v_ver;
  end if;

  select exists (select 1 from public.attempts where version_id = v_ver) into v_used;
  if v_used then
    v_cur := v_cur + 1;
    insert into public.exam_versions (exam_id, version_no) values (p_exam, v_cur) returning id into v_ver;
    update public.exams set current_version = v_cur where id = p_exam;
  else
    delete from public.questions where version_id = v_ver;
  end if;

  for q in select * from jsonb_array_elements(p_questions) loop
    qpos := qpos + 1;
    if coalesce(trim(q->>'body'), '') = '' then raise exception 'question % has no text', qpos; end if;
    if jsonb_typeof(q->'options') <> 'array' or jsonb_array_length(q->'options') < 2 then
      raise exception 'question % needs at least 2 options', qpos;
    end if;
    v_idx := (q->>'correct')::int;
    if v_idx is null or v_idx < 0 or v_idx >= jsonb_array_length(q->'options') then
      raise exception 'question % has no valid correct option', qpos;
    end if;
    v_marks := coalesce((q->>'marks')::numeric, 1);
    if v_marks <= 0 then raise exception 'question % marks must be positive', qpos; end if;

    insert into public.questions (version_id, position, body, marks)
    values (v_ver, qpos, trim(q->>'body'), v_marks) returning id into v_qid;

    opos := 0;
    for o in select jsonb_array_elements_text(q->'options') loop
      if trim(o) = '' then raise exception 'question % has an empty option', qpos; end if;
      insert into public.options (question_id, position, body) values (v_qid, opos, trim(o)) returning id into v_oid;
      if opos = v_idx then v_correct_oid := v_oid; end if;
      opos := opos + 1;
    end loop;
    insert into public.question_keys (question_id, option_id) values (v_qid, v_correct_oid);
  end loop;
  return v_ver;
end $$;

-- Copy an exam (settings and current questions) into a fresh draft with no window and no assignments.
create or replace function public.duplicate_exam(p_exam uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e public.exams; v_new uuid; v_ver uuid; v_src uuid;
  q record; o record; v_qid uuid; v_oid uuid; v_key uuid;
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  select * into e from public.exams where id = p_exam;
  if not found then raise exception 'exam not found'; end if;

  insert into public.exams (title, kind, mode, subject, topic, instructions, status, duration_minutes,
    attempt_limit, count_policy, negative_marks, result_visibility, results_after_close, leaderboard_visible, shuffle)
  values (e.title || ' (copy)', e.kind, e.mode, e.subject, e.topic, e.instructions, 'draft', e.duration_minutes,
    e.attempt_limit, e.count_policy, e.negative_marks, e.result_visibility, e.results_after_close, e.leaderboard_visible, e.shuffle)
  returning id into v_new;

  insert into public.exam_versions (exam_id, version_no) values (v_new, 1) returning id into v_ver;
  select id into v_src from public.exam_versions where exam_id = p_exam and version_no = e.current_version;

  for q in select * from public.questions where version_id = v_src order by position loop
    insert into public.questions (version_id, position, body, marks) values (v_ver, q.position, q.body, q.marks) returning id into v_qid;
    select option_id into v_key from public.question_keys where question_id = q.id;
    for o in select * from public.options where question_id = q.id order by position loop
      insert into public.options (question_id, position, body) values (v_qid, o.position, o.body) returning id into v_oid;
      if o.id = v_key then insert into public.question_keys (question_id, option_id) values (v_qid, v_oid); end if;
    end loop;
  end loop;
  return v_new;
end $$;

-- ---------------------------------------------------------------- marking
create or replace function public.finalize_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.attempts; e public.exams; v_end timestamptz;
  v_score numeric; v_correct int; v_wrong int; v_skipped int; v_name text;
begin
  select * into a from public.attempts where id = p_attempt for update;
  if not found or a.status = 'submitted' then return; end if;
  select * into e from public.exams where id = a.exam_id;

  v_end := now();
  if a.deadline_at is not null and v_end > a.deadline_at then v_end := a.deadline_at; end if;

  select
    coalesce(sum(case
      when aa.option_id = qk.option_id then q.marks
      when aa.option_id is not null then -q.marks * e.negative_marks
      else 0 end), 0),
    count(*) filter (where aa.option_id = qk.option_id),
    count(*) filter (where aa.option_id is not null and aa.option_id <> qk.option_id),
    count(*) filter (where aa.option_id is null)
  into v_score, v_correct, v_wrong, v_skipped
  from public.questions q
  join public.question_keys qk on qk.question_id = q.id
  left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
  where q.version_id = a.version_id;

  update public.attempts set
    status = 'submitted', submitted_at = v_end, score = v_score,
    correct = v_correct, wrong = v_wrong, skipped = v_skipped,
    time_taken_s = greatest(0, extract(epoch from (v_end - a.started_at))::int)
  where id = a.id;

  select full_name into v_name from public.profiles where id = a.student_id;
  perform public.log_activity(a.student_id, 'exam',
    coalesce(v_name, 'A student') || ' finished ' || e.title || case a.mode when 'practice' then ' (practice)' else '' end,
    '/teacher/exams/' || e.id || '/results');
end $$;

create or replace function public.finalize_expired_attempts() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from public.attempts where status = 'in_progress' and deadline_at is not null and deadline_at < now() loop
    perform public.finalize_attempt(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.finalize_my_expired() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.attempts
           where student_id = auth.uid() and status = 'in_progress' and deadline_at is not null and deadline_at < now() loop
    perform public.finalize_attempt(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------- student: start / answer / submit
create or replace function public.start_attempt(p_exam uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e public.exams; ov public.exam_overrides; uid uuid := auth.uid();
  v_mode text; v_end timestamptz; v_used int; v_limit int; v_ver uuid;
  v_deadline timestamptz; v_id uuid; v_order uuid[];
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into e from public.exams where id = p_exam and status = 'published';
  if not found or not public.assigned_to_me(p_exam => p_exam) then raise exception 'not_allowed'; end if;

  perform public.finalize_my_expired();

  select id into v_id from public.attempts
   where exam_id = p_exam and student_id = uid and status = 'in_progress'
   order by started_at desc limit 1;
  if v_id is not null then return v_id; end if;

  select * into ov from public.exam_overrides where exam_id = p_exam and student_id = uid;
  v_end := greatest(e.window_end, ov.window_end);

  if e.window_start is not null and now() < e.window_start then raise exception 'not_started'; end if;
  if v_end is not null and now() > v_end then
    v_mode := 'practice';
  elsif e.mode = 'group' then
    v_mode := 'competitive';
  else
    v_mode := 'selfpaced';
  end if;

  if v_mode <> 'practice' then
    select count(*) into v_used from public.attempts where exam_id = p_exam and student_id = uid and mode = v_mode;
    v_limit := e.attempt_limit + coalesce(ov.extra_attempts, 0);
    if v_used >= v_limit then raise exception 'attempt_limit'; end if;
  end if;

  select id into v_ver from public.exam_versions where exam_id = p_exam and version_no = e.current_version;
  if v_ver is null or not exists (select 1 from public.questions where version_id = v_ver) then
    raise exception 'no_questions';
  end if;

  if e.duration_minutes is not null then v_deadline := clock_timestamp() + make_interval(mins => e.duration_minutes); end if;
  if v_mode <> 'practice' and v_end is not null then
    v_deadline := least(coalesce(v_deadline, v_end), v_end);
  end if;

  select array_agg(id order by case when e.shuffle then random() else position end)
    into v_order from public.questions where version_id = v_ver;

  insert into public.attempts (exam_id, version_id, student_id, mode, started_at, deadline_at, question_order)
  values (p_exam, v_ver, uid, v_mode, clock_timestamp(), v_deadline, v_order) returning id into v_id;
  return v_id;
end $$;

-- Returns 'ok' or 'time_up' (the attempt is finalized at the deadline; late answers are never stored).
create or replace function public.save_answer(p_attempt uuid, p_question uuid, p_option uuid) returns text
language plpgsql security definer set search_path = public as $$
declare a public.attempts;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into a from public.attempts where id = p_attempt and student_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
  if a.status <> 'in_progress' then return 'time_up'; end if;
  if a.deadline_at is not null and now() > a.deadline_at then
    perform public.finalize_attempt(a.id);
    return 'time_up';
  end if;
  if not exists (select 1 from public.questions where id = p_question and version_id = a.version_id) then
    raise exception 'bad_question';
  end if;
  if p_option is not null and not exists (select 1 from public.options where id = p_option and question_id = p_question) then
    raise exception 'bad_option';
  end if;
  insert into public.attempt_answers (attempt_id, question_id, option_id)
  values (p_attempt, p_question, p_option)
  on conflict (attempt_id, question_id) do update set option_id = excluded.option_id, answered_at = now();
  return 'ok';
end $$;

create or replace function public.submit_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.attempts where id = p_attempt and student_id = auth.uid()) then
    raise exception 'not_found';
  end if;
  perform public.finalize_attempt(p_attempt);
end $$;

-- ---------------------------------------------------------------- student: reading papers and results
-- Questions without answer keys, only while the attempt is in progress.
create or replace function public.get_attempt_paper(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.attempts; e public.exams; v_questions jsonb;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into a from public.attempts where id = p_attempt and student_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
  if a.status = 'in_progress' and a.deadline_at is not null and now() > a.deadline_at then
    perform public.finalize_attempt(a.id);
    select * into a from public.attempts where id = p_attempt;
  end if;
  select * into e from public.exams where id = a.exam_id;

  if a.status = 'in_progress' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'body', q.body, 'marks', q.marks,
      'selected', aa.option_id,
      'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position)
                  from public.options o where o.question_id = q.id)
    ) order by array_position(a.question_order, q.id)), '[]'::jsonb)
    into v_questions
    from public.questions q
    left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
    where q.version_id = a.version_id;
  else
    v_questions := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'attempt', jsonb_build_object('id', a.id, 'exam_id', a.exam_id, 'mode', a.mode, 'status', a.status,
                                  'started_at', a.started_at, 'deadline_at', a.deadline_at),
    'exam', jsonb_build_object('title', e.title, 'instructions', e.instructions, 'kind', e.kind),
    'questions', v_questions);
end $$;

-- What a viewer may see of a finished attempt: 'none' | 'score' | 'full'
create or replace function public.result_level(a public.attempts) returns text
language plpgsql stable security definer set search_path = public as $$
declare e public.exams;
begin
  if public.is_teacher() then return 'full'; end if;
  select * into e from public.exams where id = a.exam_id;
  if a.status <> 'submitted' then return 'none'; end if;
  if a.mode = 'practice' then return 'full'; end if;
  if e.result_visibility = 'hidden' then return 'none'; end if;
  if a.mode = 'competitive' and e.results_after_close and e.window_end is not null and now() <= e.window_end then
    return 'none';
  end if;
  return e.result_visibility;
end $$;

create or replace function public.my_attempts(p_exam uuid default null)
returns table (
  id uuid, exam_id uuid, exam_title text, mode text, status text, started_at timestamptz,
  submitted_at timestamptz, time_taken_s int, score numeric, correct int, wrong int, skipped int,
  total_marks numeric, level text
)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_student() then return; end if;
  perform public.finalize_my_expired();
  return query
  select a.id, a.exam_id, e.title, a.mode, a.status, a.started_at, a.submitted_at,
    case when lvl.l <> 'none' then a.time_taken_s end,
    case when lvl.l <> 'none' then a.score end,
    case when lvl.l = 'full' then a.correct end,
    case when lvl.l = 'full' then a.wrong end,
    case when lvl.l = 'full' then a.skipped end,
    (select coalesce(sum(q.marks), 0) from public.questions q where q.version_id = a.version_id),
    lvl.l
  from public.attempts a
  join public.exams e on e.id = a.exam_id
  cross join lateral (select public.result_level(a) as l) lvl
  where a.student_id = auth.uid() and (p_exam is null or a.exam_id = p_exam)
  order by a.started_at desc;
end $$;

-- Full answer sheet (teacher: any attempt; student: own attempt, if the exam's visibility rules allow).
create or replace function public.get_attempt_review(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.attempts; e public.exams; v_level text; v_name text; v_questions jsonb; v_total numeric;
begin
  select * into a from public.attempts where id = p_attempt;
  if not found then raise exception 'not_found'; end if;
  if not public.is_teacher() and (not public.is_active_student() or a.student_id <> auth.uid()) then
    raise exception 'not_found';
  end if;
  if a.status = 'in_progress' and a.deadline_at is not null and now() > a.deadline_at then
    perform public.finalize_attempt(a.id);
    select * into a from public.attempts where id = p_attempt;
  end if;
  select * into e from public.exams where id = a.exam_id;
  select full_name into v_name from public.profiles where id = a.student_id;
  v_level := public.result_level(a);
  select coalesce(sum(marks), 0) into v_total from public.questions where version_id = a.version_id;

  if v_level = 'full' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'position', q.position, 'body', q.body, 'marks', q.marks,
      'selected', aa.option_id, 'correct', qk.option_id,
      'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position)
                  from public.options o where o.question_id = q.id)
    ) order by array_position(a.question_order, q.id)), '[]'::jsonb)
    into v_questions
    from public.questions q
    join public.question_keys qk on qk.question_id = q.id
    left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = q.id
    where q.version_id = a.version_id;
  else
    v_questions := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'level', v_level,
    'exam', jsonb_build_object('id', e.id, 'title', e.title, 'negative_marks', e.negative_marks),
    'student', case when public.is_teacher() then jsonb_build_object('id', a.student_id, 'name', v_name) end,
    'attempt', jsonb_build_object(
      'id', a.id, 'mode', a.mode, 'status', a.status, 'started_at', a.started_at, 'submitted_at', a.submitted_at,
      'time_taken_s', case when v_level <> 'none' then a.time_taken_s end,
      'score', case when v_level <> 'none' then a.score end,
      'correct', case when v_level = 'full' then a.correct end,
      'wrong', case when v_level = 'full' then a.wrong end,
      'skipped', case when v_level = 'full' then a.skipped end,
      'total_marks', v_total),
    'questions', v_questions);
end $$;

-- ---------------------------------------------------------------- leaderboard (competitive attempts only)
create or replace function public.exam_leaderboard(p_exam uuid)
returns table (
  rank bigint, student_id uuid, student_name text, score numeric, time_taken_s int,
  attempt_id uuid, total_marks numeric, is_me boolean
)
language plpgsql security definer set search_path = public as $$
declare e public.exams; v_teacher boolean := public.is_teacher();
begin
  select * into e from public.exams where id = p_exam;
  if not found then return; end if;
  if not v_teacher then
    if not public.is_active_student() or e.status <> 'published' or not public.assigned_to_me(p_exam => p_exam) then return; end if;
    if e.mode <> 'group' or not e.leaderboard_visible or e.result_visibility = 'hidden' then return; end if;
    if e.results_after_close and (e.window_end is null or now() <= e.window_end) then return; end if;
  end if;

  return query
  with chosen as (
    select distinct on (a.student_id) a.*
    from public.attempts a
    where a.exam_id = p_exam and a.mode = 'competitive' and a.status = 'submitted'
    order by a.student_id,
      case when e.count_policy = 'first' then extract(epoch from a.started_at) end asc nulls last,
      a.score desc, a.time_taken_s asc
  )
  select rank() over (order by c.score desc, c.time_taken_s asc), c.student_id, p.full_name, c.score, c.time_taken_s,
    c.id, (select coalesce(sum(q.marks), 0) from public.questions q where q.version_id = c.version_id),
    (c.student_id = auth.uid())
  from chosen c join public.profiles p on p.id = c.student_id
  order by 1, c.time_taken_s, p.full_name;
end $$;

-- ---------------------------------------------------------------- teacher reports
create or replace function public.exam_roster(p_exam uuid)
returns table (student_id uuid, full_name text, student_code text, submitted boolean, in_progress boolean, practice_attempts bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  return query
  select distinct p.id, p.full_name, p.student_code,
    exists (select 1 from public.attempts a where a.exam_id = p_exam and a.student_id = p.id
            and a.mode in ('competitive', 'selfpaced') and a.status = 'submitted'),
    exists (select 1 from public.attempts a where a.exam_id = p_exam and a.student_id = p.id and a.status = 'in_progress'),
    (select count(*) from public.attempts a where a.exam_id = p_exam and a.student_id = p.id and a.mode = 'practice')
  from public.assignments s, lateral public.assignment_recipients(s) r
  join public.profiles p on p.id = r
  where s.exam_id = p_exam
  order by p.full_name;
end $$;

create or replace function public.homework_roster(p_homework uuid)
returns table (student_id uuid, full_name text, student_code text, submission_id uuid, status text, submitted_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  return query
  select distinct on (p.id) p.id, p.full_name, p.student_code, hs.id, hs.status, hs.created_at
  from public.assignments s, lateral public.assignment_recipients(s) r
  join public.profiles p on p.id = r
  left join lateral (select x.* from public.homework_submissions x
                      where x.homework_id = p_homework and x.student_id = p.id order by x.attempt_no desc limit 1) hs on true
  where s.homework_id = p_homework
  order by p.id;
end $$;

create or replace function public.exam_question_stats(p_exam uuid)
returns table (qpos int, body text, attempts bigint, correct bigint, wrong bigint, skipped bigint)
language plpgsql security definer set search_path = public as $$
declare v_ver uuid;
begin
  if not public.is_teacher() then raise exception 'forbidden'; end if;
  select a.version_id into v_ver from public.attempts a
   where a.exam_id = p_exam and a.status = 'submitted' and a.mode <> 'practice'
   order by a.started_at desc limit 1;
  if v_ver is null then return; end if;
  return query
  select q.position, q.body,
    (select count(*) from public.attempts a where a.version_id = v_ver and a.status = 'submitted' and a.mode <> 'practice'),
    count(aa.attempt_id) filter (where aa.option_id = qk.option_id),
    count(aa.attempt_id) filter (where aa.option_id is not null and aa.option_id <> qk.option_id),
    (select count(*) from public.attempts a where a.version_id = v_ver and a.status = 'submitted' and a.mode <> 'practice')
      - count(aa.attempt_id) filter (where aa.option_id is not null)
  from public.questions q
  join public.question_keys qk on qk.question_id = q.id
  left join public.attempt_answers aa on aa.question_id = q.id
    and aa.attempt_id in (select a.id from public.attempts a where a.version_id = v_ver and a.status = 'submitted' and a.mode <> 'practice')
  where q.version_id = v_ver
  group by q.id, q.position, q.body, qk.option_id
  order by q.position;
end $$;

-- ---------------------------------------------------------------- homework submission (deadline + resubmission rules)
create or replace function public.submit_homework(p_homework uuid, p_body text, p_images text[], p_drive_url text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h public.homework; uid uuid := auth.uid(); v_last public.homework_submissions; v_id uuid;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into h from public.homework where id = p_homework;
  if not found or not public.assigned_to_me(p_homework => p_homework) then raise exception 'not_allowed'; end if;
  if h.deadline is not null and now() > h.deadline then raise exception 'deadline_passed'; end if;
  if coalesce(trim(p_body), '') = '' and coalesce(array_length(p_images, 1), 0) = 0 and coalesce(trim(p_drive_url), '') = '' then
    raise exception 'empty_submission';
  end if;
  if not h.allow_images and coalesce(array_length(p_images, 1), 0) > 0 then raise exception 'images_not_allowed'; end if;
  if coalesce(array_length(p_images, 1), 0) > 0 and exists (
       select 1 from unnest(p_images) x where split_part(x, '/', 1) <> uid::text) then
    raise exception 'bad_image_path';
  end if;

  select * into v_last from public.homework_submissions where homework_id = p_homework and student_id = uid
   order by attempt_no desc limit 1;
  if found and not h.allow_resubmit then raise exception 'resubmit_not_allowed'; end if;

  insert into public.homework_submissions (homework_id, student_id, attempt_no, body, image_paths, drive_url)
  values (p_homework, uid, coalesce(v_last.attempt_no, 0) + 1, nullif(trim(p_body), ''), coalesce(p_images, '{}'),
          nullif(trim(p_drive_url), ''))
  returning id into v_id;
  return v_id;
end $$;

-- Attempts left and the effective closing time for the calling student (teacher exceptions included).
create or replace function public.exam_status_for_me(p_exam uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.exams; ov public.exam_overrides; v_end timestamptz; v_mode text; v_used int;
begin
  if not public.is_active_student() then raise exception 'not_allowed'; end if;
  select * into e from public.exams where id = p_exam and status = 'published';
  if not found or not public.assigned_to_me(p_exam => p_exam) then raise exception 'not_allowed'; end if;
  select * into ov from public.exam_overrides where exam_id = p_exam and student_id = auth.uid();
  v_end := greatest(e.window_end, ov.window_end);
  v_mode := case e.mode when 'group' then 'competitive' else 'selfpaced' end;
  select count(*) into v_used from public.attempts where exam_id = p_exam and student_id = auth.uid() and mode = v_mode;
  return jsonb_build_object(
    'attempts_left', greatest(0, e.attempt_limit + coalesce(ov.extra_attempts, 0) - v_used),
    'effective_end', v_end);
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function
  public.finalize_attempt(uuid), public.finalize_expired_attempts(), public.finalize_my_expired(),
  public.log_activity(uuid, text, text, text), public.notify_teacher(text, text, text),
  public.assignment_recipients(public.assignments)
from authenticated;

-- ---------------------------------------------------------------- background job (Supabase has pg_cron)
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('tutorly-finalize-attempts', '* * * * *', 'select public.finalize_expired_attempts()');
exception when others then
  raise notice 'pg_cron not available (%). Expired attempts are still finalized on read.', sqlerrm;
end $$;
