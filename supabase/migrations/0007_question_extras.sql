-- Richer questions: optional explanation, statement lists (বহুপদী / multi-statement MCQs),
-- a label style (A B C D or ক খ গ ঘ) and up to 8 options. Still exactly one correct option per question.
-- The explanation is only ever returned by get_attempt_review, which already withholds it until the viewer may see answers.

alter table public.questions
  add column explanation text,
  add column statements text[] not null default '{}',
  add column label_style text not null default 'en' check (label_style in ('en', 'bn'));

create or replace function public.save_exam_questions(p_exam uuid, p_questions jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_cur int; v_ver uuid; v_used boolean;
  q jsonb; o text; v_qid uuid; v_oid uuid; v_correct_oid uuid;
  qpos int := 0; opos int; v_marks numeric; v_idx int;
  v_expl text; v_stmts text[]; v_style text;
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
    if jsonb_array_length(q->'options') > 8 then raise exception 'question % has more than 8 options', qpos; end if;
    v_idx := (q->>'correct')::int;
    if v_idx is null or v_idx < 0 or v_idx >= jsonb_array_length(q->'options') then
      raise exception 'question % has no valid correct option', qpos;
    end if;
    v_marks := coalesce((q->>'marks')::numeric, 1);
    if v_marks <= 0 then raise exception 'question % marks must be positive', qpos; end if;

    v_style := coalesce(nullif(trim(q->>'label_style'), ''), 'en');
    if v_style not in ('en', 'bn') then raise exception 'question % has an unknown label style', qpos; end if;
    v_expl := nullif(trim(coalesce(q->>'explanation', '')), '');
    v_stmts := '{}';
    if jsonb_typeof(q->'statements') = 'array' and jsonb_array_length(q->'statements') > 0 then
      if jsonb_array_length(q->'statements') > 8 then raise exception 'question % has more than 8 statements', qpos; end if;
      select array_agg(trim(s.v)) into v_stmts from jsonb_array_elements_text(q->'statements') as s(v);
      if exists (select 1 from unnest(v_stmts) x where x = '') then raise exception 'question % has an empty statement', qpos; end if;
    end if;

    insert into public.questions (version_id, position, body, marks, explanation, statements, label_style)
    values (v_ver, qpos, trim(q->>'body'), v_marks, v_expl, v_stmts, v_style) returning id into v_qid;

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
    insert into public.questions (version_id, position, body, marks, explanation, statements, label_style)
    values (v_ver, q.position, q.body, q.marks, q.explanation, q.statements, q.label_style) returning id into v_qid;
    select option_id into v_key from public.question_keys where question_id = q.id;
    for o in select * from public.options where question_id = q.id order by position loop
      insert into public.options (question_id, position, body) values (v_qid, o.position, o.body) returning id into v_oid;
      if o.id = v_key then insert into public.question_keys (question_id, option_id) values (v_qid, v_oid); end if;
    end loop;
  end loop;
  return v_new;
end $$;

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
      'statements', to_jsonb(q.statements), 'label_style', q.label_style,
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
      'explanation', q.explanation, 'statements', to_jsonb(q.statements), 'label_style', q.label_style,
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
