-- Phase 1: enrollment history, transfer, audit log. Runs after 10_*.sql (reuses its fixtures).
do $$
begin
  -- history was written by triggers for the fixtures
  perform tp.ok((select count(*) from public.batch_enrollments where event = 'joined') >= 3, 'joins are logged');
  perform tp.ok((select count(*) from public.batch_enrollments where group_id = tp.g2() and student_id = tp.s2() and event = 'left') = 1, 'leave is logged');

  -- teacher transfers s1 from Batch A to Batch B
  perform tp.as_user(tp.t());
  perform public.transfer_student(tp.s1(), tp.g1(), tp.g2());
  reset role;
  perform tp.ok(exists (select 1 from public.group_members where group_id = tp.g2() and student_id = tp.s1() and left_at is null), 'transfer joins target');
  perform tp.ok(exists (select 1 from public.group_members where group_id = tp.g1() and student_id = tp.s1() and left_at is not null), 'transfer leaves source');
  perform tp.ok((select count(*) from public.batch_enrollments where student_id = tp.s1() and event = 'transferred_out') = 1, 'transferred_out logged');
  perform tp.ok((select count(*) from public.batch_enrollments where student_id = tp.s1() and event = 'transferred_in') = 1, 'transferred_in logged');
  perform tp.ok(exists (select 1 from public.audit_logs where action = 'batch.student_transferred' and entity_id = tp.s1()), 'transfer audited');

  -- a student cannot transfer, log audit, or read audit / others' history
  perform tp.as_user(tp.s2());
  begin perform public.transfer_student(tp.s2(), tp.g2(), tp.g1()); raise exception 'FAIL: student transferred'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.log_audit('x', 'y', null); raise exception 'FAIL: student wrote audit'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  perform tp.ok(tp.count('select 1 from public.audit_logs') = 0, 'student sees no audit logs');
  perform tp.ok(tp.count('select 1 from public.batch_enrollments where student_id <> tp.s2()') = 0, 'student sees only own enrollment history');
  perform tp.ok(tp.count('select 1 from public.batch_enrollments') >= 1, 'student sees own enrollment history');
  begin delete from public.batch_enrollments; raise exception 'FAIL: student deleted history'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;

  -- teacher cannot edit/delete history or audit through the API role either (append-only)
  perform tp.as_user(tp.t());
  begin delete from public.audit_logs; raise exception 'FAIL: audit deleted'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin update public.batch_enrollments set note = 'x'; raise exception 'FAIL: history edited'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  perform public.log_audit('password.reset', 'student', tp.s3(), '{"by":"teacher"}');
  perform tp.ok(tp.count('select 1 from public.audit_logs where action = ''password.reset''') = 1, 'teacher can log and read audit');
  update public.groups set archived_at = now() where id = tp.g1();
  perform tp.ok(tp.count('select 1 from public.audit_logs where action = ''batch.archived''') = 1, 'archive audited');
  update public.groups set archived_at = null where id = tp.g1();
  reset role;

  -- deactivation is audited
  update public.profiles set status = 'inactive' where id = tp.s3();
  perform tp.ok(exists (select 1 from public.audit_logs where action = 'student.status_changed' and entity_id = tp.s3()), 'status change audited');
  update public.profiles set status = 'active' where id = tp.s3();

  -- a student sees past batches they were in, but never batches they were never in
  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.groups where id = tp.g1()') = 1, 'student sees past batch');
  reset role;
  perform tp.as_user(tp.s3());
  perform tp.ok(tp.count('select 1 from public.groups where id = tp.g2()') = 0, 'student cannot see unrelated batch');
  reset role;

  -- hard delete of a student must cascade to enrollment history (migration 0010)
  perform tp.ok((select confdeltype from pg_constraint where conname = 'batch_enrollments_student_id_fkey') = 'c', 'enrollment history cascades on student erase');
end $$;
