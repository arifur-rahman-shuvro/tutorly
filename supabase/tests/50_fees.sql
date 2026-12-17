-- Phase 4: fees, payments, dues, privacy.
do $$
declare p1 uuid; n int; d record;
begin
  -- month arithmetic
  perform tp.ok(public.fee_months('2031-01-01', null, '2031-03-15') = 3, 'Jan..Mar = 3 months');
  perform tp.ok(public.fee_months('2031-03-01', null, '2031-03-31') = 1, 'same month = 1');
  perform tp.ok(public.fee_months('2031-05-01', null, '2031-03-31') = 0, 'future start = 0');
  perform tp.ok(public.fee_months('2030-11-01', '2031-01-01', '2031-06-01') = 3, 'end month caps (Nov..Jan = 3)');
  perform tp.ok(public.fee_months('2030-12-01', null, '2031-02-10') = 3, 'across year end');

  perform tp.as_user(tp.t());
  update public.groups set default_fee = 1000 where id = tp.g2();
  n := public.assign_batch_fees(tp.g2(), '2031-01-20');   -- s1 is the only active member of g2
  perform tp.ok(n = 1, 'default fee assigned to members without one');
  perform tp.ok(public.assign_batch_fees(tp.g2(), '2031-01-20') = 0, 'assign is idempotent');
  perform tp.ok(exists (select 1 from public.student_fees where student_id = tp.s1() and start_month = '2031-01-01'), 'start month normalised');
  update public.student_fees set discount = 200 where student_id = tp.s1();
  perform tp.ok(exists (select 1 from public.audit_logs where action = 'fee.changed'), 'fee change audited');

  -- payments
  p1 := public.record_payment(tp.s1(), tp.g2(), 500, 'bkash', 'TX123', current_date, 'first');
  perform public.record_payment(tp.s1(), tp.g2(), 300.5, 'cash', null, current_date, null);
  begin perform public.record_payment(tp.s1(), tp.g2(), 0, 'cash', null, current_date, null); raise exception 'FAIL: zero amount'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.record_payment(tp.s1(), tp.g2(), 10, 'crypto', null, current_date, null); raise exception 'FAIL: bad method'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.record_payment(tp.s3(), tp.g2(), 10, 'cash', null, current_date, null); raise exception 'FAIL: no fee assigned'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin delete from public.payments; raise exception 'FAIL: payment deleted'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin update public.payments set amount = 1; raise exception 'FAIL: payment edited'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.void_payment(p1, ' '); raise exception 'FAIL: void without reason'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  select * into d from public.fee_dues(tp.g2()) where student_id = tp.s1();
  perform tp.ok(d.net_fee = 800, 'net fee = fee - discount');
  perform tp.ok(d.paid = 800.5, 'paid sums valid payments');
  perform tp.ok(d.charged = d.net_fee * d.months and d.outstanding = d.charged - d.paid, 'outstanding = charged - paid');
  perform public.void_payment(p1, 'entered by mistake');
  select * into d from public.fee_dues(tp.g2()) where student_id = tp.s1();
  perform tp.ok(d.paid = 300.5, 'voided payment excluded from paid');
  perform tp.ok(exists (select 1 from public.payments where id = p1 and voided_at is not null), 'voided payment is kept');
  begin perform public.void_payment(p1, 'again'); raise exception 'FAIL: double void'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  perform tp.ok(exists (select 1 from public.audit_logs where action = 'payment.voided'), 'void audited');
  perform tp.ok(exists (select 1 from public.audit_logs where action = 'payment.recorded'), 'payment audited');
  reset role;

  -- the student sees only their own fees and payments
  perform tp.as_user(tp.s1());
  perform tp.ok(tp.count('select 1 from public.payments') = 2, 'student sees own payments (incl. voided)');
  perform tp.ok(tp.count('select 1 from public.student_fees') = 1, 'student sees own fee');
  perform tp.ok((select paid from public.my_fee_summary()) = 300.5, 'my_fee_summary matches');
  begin perform public.fee_dues(null); raise exception 'FAIL: student read dues'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.record_payment(tp.s1(), tp.g2(), 1, 'cash', null, current_date, null); raise exception 'FAIL: student recorded payment'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  update public.student_fees set monthly_fee = 0;   -- RLS filters it to zero rows
  perform tp.ok((select monthly_fee from public.student_fees) = 1000, 'student cannot edit fee');
  reset role;

  perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.payments') = 0, 'other student sees no payments');
  perform tp.ok(tp.count('select 1 from public.student_fees') = 0, 'other student sees no fees');
  reset role;
end $$;
