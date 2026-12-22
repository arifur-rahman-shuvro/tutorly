-- Multi-course batch relationships, compatibility pointer and student visibility.
do $$
declare c1 uuid := 'eeeeeeee-0000-0000-0000-000000000001'; c2 uuid := 'eeeeeeee-0000-0000-0000-000000000002'; t2 uuid := 'eeeeeeee-0000-0000-0000-000000000022';
begin
  update public.courses set subject = case id when c1 then 'Mathematics' when c2 then 'Physics' end where id in (c1, c2);
  perform tp.as_user(tp.t());
  perform tp.ok(public.set_batch_courses(tp.g2(), array[c1, c2]) = 2, 'batch accepts two courses');
  perform tp.ok(tp.count('select 1 from public.batch_courses where group_id = tp.g2()') = 2, 'junction table stores both courses');
  perform tp.ok((select course_id from public.groups where id = tp.g2()) = c1, 'legacy course pointer remains populated');
  update public.groups set course_id = c2 where id = tp.g2();
  perform tp.ok(tp.count('select 1 from public.batch_courses where group_id = tp.g2() and course_id = ''' || c2 || '''') = 1, 'legacy single-course updates synchronize the junction table');
  perform public.set_batch_courses(tp.g2(), array[c1, c2]);
  reset role;

  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.batch_courses where group_id = tp.g2()') = 2, 'student sees their batch course links');
  perform tp.ok(tp.count('select 1 from public.courses') = 2, 'student sees both assigned courses');
  perform tp.ok(tp.count('select 1 from public.courses where subject is not null') = 2, 'course subjects remain visible to students');
  perform tp.ok(tp.count('select 1 from public.chapters') = 2, 'student sees chapters from both courses');
  begin perform public.set_batch_courses(tp.g2(), array[c1]); raise exception 'FAIL: student changed batch courses'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;
  -- Restore the original single-course fixture so later isolation tests keep their assumptions.
  perform tp.as_user(tp.t());
  perform public.set_batch_courses(tp.g2(), array[c1]);
  perform tp.ok(tp.count('select 1 from public.batch_courses where group_id = tp.g2()') = 1, 'fixture restored to one batch course');
  reset role;
  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.courses') = 1, 'student course visibility returns to original scope');
  perform tp.ok(tp.count('select 1 from public.chapters') = 1, 'student chapter visibility returns to original scope');
  perform tp.ok(tp.count('select 1 from public.topics') = 1, 'student topic visibility returns to original scope');
  begin insert into public.student_topic_notes(student_id, topic_id, note) values (tp.s1(), t2, 'not a topic id'); raise exception 'FAIL: noted a topic from an unassigned course'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;
end $$;
