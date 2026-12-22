-- Seed a batch with ten pending completions for a two-connection race test.
do $$
declare
  g uuid := 'cccccccc-0000-0000-0000-000000000012';
  s11 uuid := 'dddddddd-0000-0000-0000-000000000101';
  s12 uuid := 'dddddddd-0000-0000-0000-000000000102';
begin
  insert into public.groups(id, name, default_fee) values (g, 'Concurrent batch', 600);
  insert into public.group_members(group_id, student_id) values (g, tp.s3());
  insert into public.lecture_sessions(group_id, lecture_date, status, completed_at, completed_by)
    select g, date '2025-07-01' + i, 'held', now(), tp.t() from generate_series(0, 9) i;
  insert into public.batch_lecture_completions(group_id, session_id, completed_at, completed_by)
    select g, id, completed_at, completed_by from public.lecture_sessions
    where group_id = g and lecture_date between date '2025-07-01' and date '2025-07-10';
  update public.groups set fee_cycle_lectures = 10 where id = g;
  insert into public.lecture_sessions(id, group_id, lecture_date, status)
    values (s11, g, date '2025-07-11', 'scheduled'), (s12, g, date '2025-07-12', 'scheduled');
end $$;
