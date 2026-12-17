-- Phase 5: question bank privacy, homework late tracking and marks.
do $$
declare hl uuid := gen_random_uuid(); hn uuid := gen_random_uuid(); sid uuid;
begin
  perform tp.as_user(tp.t());
  insert into public.bank_questions (body, options, correct, difficulty, subject) values ('2+2?', array['3','4'], 1, 'easy', 'Math');
  begin insert into public.bank_questions (body, options, correct) values ('bad', array['a','b'], 5); raise exception 'FAIL: correct out of range accepted'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin insert into public.bank_questions (body, options, correct, difficulty) values ('bad', array['a','b'], 0, 'impossible'); raise exception 'FAIL: bad difficulty'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  perform tp.ok(tp.count('select 1 from public.bank_questions') = 1, 'teacher reads bank');
  insert into public.homework (id, title, deadline, allow_late, max_marks, rubric) values (hl, 'Late ok', now() - interval '1 hour', true, 10, '[{"criterion":"Method","max":6},{"criterion":"Answer","max":4}]');
  insert into public.homework (id, title, deadline) values (hn, 'No late', now() - interval '1 hour');
  insert into public.assignments (homework_id, target_type, group_id) values (hl, 'group', tp.g1()), (hn, 'group', tp.g1());
  reset role;

  perform tp.as_user(tp.s3());
  perform tp.ok(tp.count('select 1 from public.bank_questions') = 0, 'student cannot read the question bank');
  begin insert into public.bank_questions (body, options, correct) values ('x', array['a','b'], 0); raise exception 'FAIL: student wrote bank'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  perform tp.raises(format('select public.submit_homework(%L, ''late'', ''{}'', null)', hn), 'deadline_passed');
  sid := public.submit_homework(hl, 'late but allowed', '{}', null);
  perform tp.ok((select is_late from public.homework_submissions where id = sid), 'late submission is flagged');
  reset role;

  perform tp.as_user(tp.t());
  update public.homework_submissions set marks = 7.5, rubric_scores = '[4, 3.5]', status = 'reviewed', reviewed_at = now() where id = sid;
  reset role;
  perform tp.as_user(tp.s3());
  perform tp.ok((select marks from public.homework_submissions where id = sid) = 7.5, 'student sees own marks');
  begin update public.homework_submissions set marks = 10 where id = sid; perform tp.ok((select marks from public.homework_submissions where id = sid) = 7.5, 'student cannot change marks'); end;
  reset role;
end $$;
