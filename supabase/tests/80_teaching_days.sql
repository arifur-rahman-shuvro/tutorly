-- Teaching Calendar: mark/unmark, uniqueness, isolation.
do $$
declare n int;
begin
  perform tp.as_user(tp.t());
  insert into public.teaching_days (teaching_date) values ('2031-05-01'), ('2031-05-03'), ('2031-06-02');
  perform tp.ok(tp.count('select 1 from public.teaching_days') = 3, 'teacher sees own days');
  perform tp.ok(tp.count('select 1 from public.teaching_days where teaching_date between ''2031-05-01'' and ''2031-05-31''') = 2, 'monthly count is 2');
  -- duplicate date is rejected
  begin insert into public.teaching_days (teaching_date) values ('2031-05-01'); raise exception 'FAIL: duplicate allowed';
  exception when unique_violation then null; end;
  -- cannot insert for someone else
  begin insert into public.teaching_days (user_id, teaching_date) values (tp.s1(), '2031-05-09'); raise exception 'FAIL: inserted for another user';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  -- unmark
  delete from public.teaching_days where teaching_date = '2031-05-03';
  perform tp.ok(tp.count('select 1 from public.teaching_days where teaching_date = ''2031-05-03''') = 0, 'unmark works');
  reset role;

  -- a student sees nothing and cannot write or delete
  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.teaching_days') = 0, 'student sees no teaching days');
  begin insert into public.teaching_days (teaching_date) values ('2031-05-20'); raise exception 'FAIL: student inserted';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  delete from public.teaching_days;
  reset role;
  perform tp.ok(tp.count('select 1 from public.teaching_days') = 2, 'student delete affected nothing');
end $$;
