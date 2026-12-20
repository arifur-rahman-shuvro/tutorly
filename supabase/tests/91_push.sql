-- Push: users manage only their own devices and preferences; nobody but the server reads push_config.
do $$
begin
  perform tp.as_user(tp.s1());
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (tp.s1(), 'https://push.example/a', 'k', 'a');
  insert into public.push_prefs (user_id, muted_kinds) values (tp.s1(), '{exam}');
  reset role;

  perform tp.as_user(tp.s2());
  perform tp.ok(tp.count('select 1 from public.push_subscriptions') = 0, 'student cannot see another student''s devices');
  perform tp.ok(tp.count('select 1 from public.push_prefs') = 0, 'student cannot see another student''s prefs');
  begin
    insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (tp.s1(), 'https://push.example/b', 'k', 'a');
    raise exception 'FAIL: inserted a device for someone else';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;

  insert into public.push_config (id, site_url, shared_secret, vapid_public, vapid_private) values (1, 'https://x.example', 's', 'p', 'q');
  perform tp.as_user(tp.t());
  begin
    perform 1 from public.push_config;
    raise exception 'FAIL: teacher read push_config';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  reset role;

  -- the trigger must never block a notification, even when pg_net is missing or fails
  insert into public.notifications (user_id, kind, title) values (tp.s1(), 'exam', 'New exam: X');
  perform tp.ok(tp.count('select 1 from public.notifications where user_id = tp.s1() and kind = ''exam''') >= 1, 'notification insert survives push trigger');
end $$;
