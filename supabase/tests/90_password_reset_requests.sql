-- Password reset requests: only the teacher can see and close them.
do $$
begin
  insert into public.password_reset_requests (student_id) values (tp.s1());
  perform tp.as_user(tp.t());
  perform tp.ok(tp.count('select 1 from public.password_reset_requests where status = ''open''') = 1, 'teacher sees the open request');
  update public.password_reset_requests set status = 'done', handled_at = now();
  perform tp.ok(tp.count('select 1 from public.password_reset_requests where status = ''done''') = 1, 'teacher can close it');
  reset role;

  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.password_reset_requests') = 0, 'student sees no requests');
  update public.password_reset_requests set status = 'open';
  reset role;
  perform tp.ok(tp.count('select 1 from public.password_reset_requests where status = ''done''') = 1, 'student cannot reopen');
  begin
    perform tp.as_user(tp.s1());
    insert into public.password_reset_requests (student_id) values (tp.s1());
    raise exception 'FAIL: student inserted a request';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;
end $$;
