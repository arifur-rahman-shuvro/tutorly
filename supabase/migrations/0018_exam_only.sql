-- Quiz mode is removed: every exam is an exam. The column stays (old rows, backups) but is always 'exam'.
update public.exams set kind = 'exam' where kind <> 'exam';
alter table public.exams alter column kind set default 'exam';
