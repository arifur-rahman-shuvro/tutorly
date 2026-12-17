-- Phase 6: bookmarks and personal notes are private and limited to visible content.
do $$
declare r1 uuid := gen_random_uuid(); r2 uuid := gen_random_uuid();
begin
  perform tp.as_user(tp.t());
  insert into public.resources (id, title, drive_url) values (r1, 'Visible note', 'https://drive.google.com/file/d/abc/view'), (r2, 'Hidden note', 'https://drive.google.com/file/d/def/view');
  insert into public.assignments (resource_id, target_type, group_id) values (r1, 'group', tp.g2());
  reset role;

  -- s1 is in g2: may bookmark the assigned resource only
  perform tp.as_user(tp.s1());
  insert into public.bookmarks (student_id, resource_id) values (tp.s1(), r1);
  begin insert into public.bookmarks (student_id, resource_id) values (tp.s1(), r2); raise exception 'FAIL: bookmarked an unassigned resource'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  begin insert into public.bookmarks (student_id, resource_id) values (tp.s2(), r1); raise exception 'FAIL: bookmarked for someone else'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  insert into public.student_topic_notes (student_id, topic_id, note, needs_revision)
    values (tp.s1(), 'eeeeeeee-0000-0000-0000-000000000021', 'remember factors', true);
  begin insert into public.student_topic_notes (student_id, topic_id, note) values (tp.s1(), 'eeeeeeee-0000-0000-0000-000000000022', 'not my course'); raise exception 'FAIL: noted an invisible topic'; exception when others then
    if sqlerrm like 'FAIL%' then raise; end if; end;
  update public.student_topic_notes set needs_revision = false where student_id = tp.s1();
  perform tp.ok((select needs_revision from public.student_topic_notes) = false, 'own note can be updated');
  reset role;

  -- privacy: others and the teacher see nothing of these
  perform tp.as_user(tp.s3());
  perform tp.ok(tp.count('select 1 from public.bookmarks') = 0, 'other student sees no bookmarks');
  perform tp.ok(tp.count('select 1 from public.student_topic_notes') = 0, 'other student sees no notes');
  reset role;
  perform tp.as_user(tp.t());
  perform tp.ok(tp.count('select 1 from public.student_topic_notes') = 0, 'teacher does not read private notes');
  reset role;
end $$;
