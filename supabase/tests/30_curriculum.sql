-- Phase 2: curriculum RLS.
do $$
declare c1 uuid := 'eeeeeeee-0000-0000-0000-000000000001'; c2 uuid := 'eeeeeeee-0000-0000-0000-000000000002';
        ch1 uuid := 'eeeeeeee-0000-0000-0000-000000000011'; ch2 uuid := 'eeeeeeee-0000-0000-0000-000000000012';
        t1 uuid := 'eeeeeeee-0000-0000-0000-000000000021'; t2 uuid := 'eeeeeeee-0000-0000-0000-000000000022';
begin
  perform tp.as_user(tp.t());
  insert into public.courses (id, name) values (c1, 'Math 9'), (c2, 'Physics 10');
  insert into public.chapters (id, course_id, title) values (ch1, c1, 'Algebra'), (ch2, c2, 'Motion');
  insert into public.topics (id, chapter_id, title) values (t1, ch1, 'Factors'), (t2, ch2, 'Velocity');
  update public.groups set course_id = c1 where id = tp.g2();   -- s1 is in Batch B after the transfer test; s2 left it
  insert into public.topic_progress (group_id, topic_id) values (tp.g2(), t1);
  reset role;

  -- s1 (transferred into Batch B) sees only Math 9 and its progress
  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.courses') = 1, 'student sees only own batch course');
  perform tp.ok(tp.count('select 1 from public.chapters') = 1, 'student sees only own chapters');
  perform tp.ok(tp.count('select 1 from public.topics') = 1, 'student sees only own topics');
  perform tp.ok(tp.count('select 1 from public.topic_progress') = 1, 'student sees own batch progress');
  begin insert into public.topic_progress (group_id, topic_id) values (tp.g2(), t2); raise exception 'FAIL: student wrote progress'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin insert into public.courses (name) values ('x'); raise exception 'FAIL: student wrote course'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;

  -- s2 left Batch B: no live progress
  perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.topic_progress') = 0, 'former member sees no progress');
  reset role;

  -- student in no course-batch sees nothing
  perform tp.as_user(tp.s3());
  perform tp.ok(tp.count('select 1 from public.courses') = 0, 'unrelated student sees no course');
  perform tp.ok(tp.count('select 1 from public.topic_progress') = 0, 'unrelated student sees no progress');
  reset role;
end $$;
