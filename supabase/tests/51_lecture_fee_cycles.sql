-- Batch lecture counters and immutable 12-lecture fee cycles.
do $$
declare
  g3 uuid := 'cccccccc-0000-0000-0000-000000000010';
  g4 uuid := 'cccccccc-0000-0000-0000-000000000011';
  cycle_id uuid;
  sid uuid;
  result jsonb;
  d record;
begin
  -- Seed the existing batch's opening balance snapshot before switching to the teacher role.
  insert into public.fee_opening_balances(student_id, group_id, opening_balance, payments_before_snapshot)
    values (tp.s1(), tp.g2(), 100, 300.5)
    on conflict (student_id, group_id) do update
      set opening_balance = excluded.opening_balance,
          payments_before_snapshot = excluded.payments_before_snapshot;

  perform tp.as_user(tp.t());
  -- Batch B already has an individual fee of 1000 less 200 discount and one valid historic payment.
  insert into public.lecture_sessions (group_id, lecture_date, status)
    select tp.g2(), date '2025-04-01' + i, 'scheduled' from generate_series(0, 11) i;
  for sid in
    select id from public.lecture_sessions where group_id = tp.g2()
      and lecture_date between date '2025-04-01' and date '2025-04-11' order by lecture_date
  loop
    result := public.complete_batch_lecture(sid);
  end loop;
  perform tp.ok((select fee_cycle_lectures from public.groups where id = tp.g2()) = 11, 'first eleven lectures remain in the open cycle');
  perform tp.ok(tp.count('select 1 from public.batch_fee_cycles where group_id = tp.g2()') = 0, 'no fee cycle is generated before lecture twelve');
  perform tp.ok(tp.count('select 1 from public.fee_charges where group_id = tp.g2()') = 0, 'no student charge is generated before lecture twelve');
  select id into sid from public.lecture_sessions where group_id = tp.g2() and lecture_date = date '2025-04-12';
  result := public.complete_batch_lecture(sid);
  perform tp.ok((select fee_cycle_lectures from public.groups where id = tp.g2()) = 0, 'twelfth lecture resets only its own counter');
  perform tp.ok((select fee_cycle_number from public.groups where id = tp.g2()) = 2, 'completed cycle advances cycle number');
  perform tp.ok(tp.count('select 1 from public.batch_fee_cycles where group_id = tp.g2() and cycle_number = 1') = 1, 'one historical cycle recorded');
  select id into cycle_id from public.batch_fee_cycles where group_id = tp.g2() and cycle_number = 1;
  perform tp.ok(tp.count('select 1 from public.batch_lecture_completions where fee_cycle_id = ''' || cycle_id || '''') = 12, 'cycle retains all twelve lecture records');
  perform tp.ok(tp.count('select 1 from public.fee_charges where fee_cycle_id = ''' || cycle_id || ''' and student_id = tp.s1() and amount = 800') = 1, 'individual fee minus discount used');
  select * into d from public.fee_dues(tp.g2()) where student_id = tp.s1();
  perform tp.ok(d.charged = 1200.5 and d.paid = 300.5 and d.outstanding = 900, 'new charge adds to exact opening balance without erasing payments');

  -- Retrying the same lecture is idempotent.
  result := public.complete_batch_lecture(sid);
  perform tp.ok((result->>'already_completed')::boolean, 'duplicate lecture completion is harmless');
  perform tp.ok(tp.count('select 1 from public.fee_charges where fee_cycle_id = ''' || cycle_id || '''') = 1, 'retry cannot duplicate a fee charge');
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where user_id = tp.s1() and kind = ''fee_cycle''') = 1, 'retry cannot duplicate the in-app notification');
  perform tp.as_user(tp.t());

  -- A second batch keeps an independent counter, even while the first has completed a cycle.
  insert into public.groups(id, name, default_fee) values (g3, 'Independent batch', 700);
  insert into public.group_members(group_id, student_id) values (g3, tp.s3());
  insert into public.lecture_sessions(group_id, lecture_date, status)
    select g3, date '2025-05-01' + i, 'scheduled' from generate_series(0, 6) i;
  for sid in
    select id from public.lecture_sessions where group_id = g3 order by lecture_date
  loop
    perform public.complete_batch_lecture(sid);
  end loop;
  perform tp.ok((select fee_cycle_lectures from public.groups where id = g3) = 7, 'second batch independently remains at seven lectures');
  perform tp.ok((select fee_cycle_lectures from public.groups where id = tp.g2()) = 0, 'first batch remains at zero after second batch advances');

  -- Finish the second batch's cycle: no individual fee exists, so its default fee is used.
  insert into public.lecture_sessions(group_id, lecture_date, status)
    select g3, date '2025-05-08' + i, 'scheduled' from generate_series(0, 4) i;
  for sid in
    select id from public.lecture_sessions where group_id = g3 and lecture_date >= date '2025-05-08' order by lecture_date
  loop
    perform public.complete_batch_lecture(sid);
  end loop;
  select id into cycle_id from public.batch_fee_cycles where group_id = g3 and cycle_number = 1;
  perform tp.ok((select fee_cycle_lectures from public.groups where id = g3) = 0, 'second batch resets after its own twelfth lecture');
  perform tp.ok(tp.count('select 1 from public.fee_charges where fee_cycle_id = ''' || cycle_id || ''' and student_id = tp.s3() and amount = 700') = 1, 'batch default fee used when individual fee is absent');
  reset role;
  perform tp.ok(tp.count('select 1 from public.notifications where user_id = tp.s3() and kind = ''fee_cycle''') = 1, 'new cycle notification created once');
  perform tp.as_user(tp.t());
  perform tp.ok(tp.count('select 1 from public.attendance a join public.lecture_sessions ls on ls.id = a.session_id where ls.group_id = ''' || g3 || '''') = 0, 'lecture counting does not depend on attendance');

  -- Missing fee configuration blocks the twelfth lecture atomically.
  insert into public.groups(id, name) values (g4, 'Missing fee batch');
  insert into public.group_members(group_id, student_id) values (g4, tp.s2());
  insert into public.lecture_sessions(group_id, lecture_date, status)
    select g4, date '2025-06-01' + i, 'scheduled' from generate_series(0, 11) i;
  for sid in
    select id from public.lecture_sessions where group_id = g4 and lecture_date < date '2025-06-12' order by lecture_date
  loop
    perform public.complete_batch_lecture(sid);
  end loop;
  select id into sid from public.lecture_sessions where group_id = g4 and lecture_date = date '2025-06-12';
  begin
    perform public.complete_batch_lecture(sid);
    raise exception 'FAIL: missing fee configuration allowed cycle completion';
  exception when others then
    if sqlerrm not like '%fee_configuration_missing%' and sqlerrm not like 'FAIL:%' then raise; end if;
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  perform tp.ok((select fee_cycle_lectures from public.groups where id = g4) = 11, 'failed twelfth lecture leaves counter unchanged');
  perform tp.ok((select completed_at from public.lecture_sessions where id = sid) is null, 'failed twelfth lecture is not marked complete');
  perform tp.ok(tp.count('select 1 from public.batch_fee_cycles where group_id = ''' || g4 || '''') = 0, 'no incomplete fee cycle is written');
  reset role;
end $$;
