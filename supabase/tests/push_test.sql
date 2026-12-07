-- Pushes: cheers and joins queue a push for the right person, respecting her setting and the daily cap.
do $$
declare a uuid := 'cdcdcdcd-0000-4000-8000-000000000001'; b uuid := 'cdcdcdcd-0000-4000-8000-000000000002';
  c uuid := 'cdcdcdcd-0000-4000-8000-000000000003'; r text := ''; ok boolean := true; j jsonb; cid uuid; n int;
begin
  insert into auth.users (id, email) values (a, 'pa@t.dev'), (b, 'pb@t.dev'), (c, 'pc@t.dev');
  update profiles set timezone = 'UTC', display_name = 'Amara' where id = a;
  update profiles set timezone = 'UTC', display_name = 'Bea Lee' where id = b;
  update profiles set timezone = 'UTC', display_name = 'Cleo' where id = c;
  update subscriptions set comp_until = now() + interval '30 days' where user_id in (a, b, c);

  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  execute 'set local role authenticated';
  perform public.save_push_token('ExponentPushToken[aaa]', 'android');
  begin perform public.save_push_token('not-a-token', 'android'); ok := false; exception when others then r := r || 'bad token refused; '; end;
  j := public.create_circle('Crew'); cid := (j ->> 'id')::uuid;

  perform set_config('request.jwt.claims', json_build_object('sub', b)::text, true);
  perform public.save_push_token('ExponentPushToken[bbb]', 'android');
  select count(*) into n from push_tokens;   -- RLS: only her own
  ok := ok and n = 1;
  perform public.join_circle(j ->> 'code');
  perform public.send_cheer(cid, a, 'cheer');
  execute 'reset role';

  select count(*) into n from push_outbox where user_id = a;
  r := r || 'A pushes=' || n || ' (' || (select string_agg(title, ' | ' order by id) from push_outbox where user_id = a) || '); ';
  ok := ok and n = 2 and exists (select 1 from push_outbox where user_id = a and title = '🎉 Bea cheered you on' and data ->> 'url' = '/circle/' || cid);

  -- C has no phone registered: nothing queued when she would get one
  perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  execute 'set local role authenticated';
  perform public.join_circle(j ->> 'code');
  perform public.send_cheer(cid, b, 'nudge');
  -- B turns friend notifications off
  perform set_config('request.jwt.claims', json_build_object('sub', b)::text, true);
  perform public.set_notify_friends(false);
  perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  perform public.send_cheer(cid, b, 'cheer');
  execute 'reset role';
  select count(*) into n from push_outbox where user_id = b;
  r := r || 'B pushes=' || n || '; ';
  -- C joining and C's nudge arrived before she switched them off; the cheer after it did not
  ok := ok and n = 2 and not exists (select 1 from push_outbox where user_id = b and title like '🎉%');
  select count(*) into n from push_outbox where user_id = c;
  ok := ok and n = 0;

  -- Daily cap of 6
  for n in 1 .. 10 loop perform private.queue_push(a, 'x', 'y', '{}'); end loop;
  select count(*) into n from push_outbox where user_id = a and created_at > now() - interval '1 day';
  r := r || 'A capped=' || n || '; '; ok := ok and n = 6;
  raise notice 'PUSH %  %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
