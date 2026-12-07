-- Weekly promises, comebacks, pauses; circles and their privacy; rewards and referrals.
do $$
declare a uuid := 'abababab-0000-4000-8000-000000000001'; b uuid := 'abababab-0000-4000-8000-000000000002';
  c uuid := 'abababab-0000-4000-8000-000000000003';
  r text := ''; ok boolean := true; st text; j jsonb; code text; cid uuid; n int; d date;
begin
  insert into auth.users (id, email) values (a, 'ea@t.dev'), (b, 'eb@t.dev'), (c, 'ec@t.dev');
  update profiles set timezone = 'UTC', weekly_target = 2, days_per_week = 2, display_name = 'Amara Johnson' where id = a;
  update profiles set timezone = 'UTC', weekly_target = 2, days_per_week = 2, display_name = 'Bea' where id = b;
  update profiles set timezone = 'UTC', weekly_target = 2, days_per_week = 2 where id = c;
  update profiles set created_at = '2027-02-01 08:00+00' where id in (a, b);
  update subscriptions set comp_until = now() + interval '60 days' where user_id in (a, b, c);

  -- A: kept, missed (pass), missed (at risk), comeback with 3, missed (pass), missed (at risk), this week open
  foreach d in array array['2027-02-02','2027-02-04','2027-02-23','2027-02-24','2027-02-25','2027-03-09']::date[] loop
    insert into workout_logs (user_id, started_at, finished_at) values (a, d + time '09:00', d + time '10:00');
  end loop;
  select string_agg(status || ':' || need, ',' order by week_start) into st from private.week_statuses(a, '2027-03-17');
  r := r || 'A=' || st || '; ';
  ok := ok and st = 'kept:2,passed:2,covered:2,comeback:3,passed:2,at_risk:2,open:3';

  -- B: kept, pass, broken (no comeback), missed, kept, paused, open
  foreach d in array array['2027-02-02','2027-02-03','2027-03-02','2027-03-03']::date[] loop
    insert into workout_logs (user_id, started_at, finished_at) values (b, d + time '09:00', d + time '10:00');
  end loop;
  insert into weekly_promises (user_id, week_start, days, paused, pause_reason) values (b, '2027-03-08', 2, true, 'unwell');
  select string_agg(status, ',' order by week_start) into st from private.week_statuses(b, '2027-03-17');
  r := r || 'B=' || st || '; ';
  ok := ok and st = 'kept,passed,broken,missed,kept,paused,open';

  -- A promise carries forward
  delete from weekly_promises where user_id = b;
  insert into weekly_promises (user_id, week_start, days) values (b, '2027-03-01', 4);
  select need into n from private.week_statuses(b, '2027-03-17') where week_start = '2027-03-08';
  r := r || 'carried=' || n || '; '; ok := ok and n = 4;
  delete from workout_logs where user_id in (a, b);
  delete from weekly_promises where user_id in (a, b);
  update profiles set created_at = now() where id in (a, b);

  -- make_promise / pause through the app's functions
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  execute 'set local role authenticated';
  j := public.make_promise(4);
  r := r || 'promise=' || (j ->> 'this_week_target') || '/' || (j ->> 'promised') || '; ';
  ok := ok and (j ->> 'this_week_target')::int = 4 and (j ->> 'promised')::boolean;
  j := public.pause_week('travel');
  ok := ok and (j ->> 'paused')::boolean; r := r || 'paused; ';
  j := public.unpause_week();
  ok := ok and not (j ->> 'paused')::boolean;
  j := public.my_streak();
  ok := ok and j ? 'best' and j ? 'at_risk';

  -- Circles
  j := public.create_circle('Gym girls');
  cid := (j ->> 'id')::uuid; code := j ->> 'code';
  perform set_config('request.jwt.claims', json_build_object('sub', b)::text, true);
  j := public.join_circle(lower(code));
  ok := ok and not (j ->> 'already')::boolean;
  j := public.circle_view(cid);
  r := r || 'members=' || jsonb_array_length(j -> 'members') || ' names=' ||
       (select string_agg(m ->> 'name', '/') from jsonb_array_elements(j -> 'members') m) || '; ';
  ok := ok and jsonb_array_length(j -> 'members') = 2 and (j -> 'members' -> 1 ->> 'name') = 'Amara';
  -- only the agreed fields
  ok := ok and (select bool_and(k in ('user_id','name','me','weeks','done','target','kept','paused','cheered_today'))
                  from jsonb_array_elements(j -> 'members') m, jsonb_object_keys(m) k);
  perform public.send_cheer(cid, a, 'cheer');
  begin perform public.send_cheer(cid, a, 'cheer'); ok := false; exception when others then r := r || 'cheer once a day; '; end;
  -- B cannot read A's promises or logs directly
  select count(*) into n from weekly_promises where user_id = a;
  ok := ok and n = 0;
  -- referral recorded (B is new and joined A's circle)
  execute 'reset role';
  ok := ok and (select referred_by from profiles where id = b) = a;

  -- C is not in the circle
  perform set_config('request.jwt.claims', json_build_object('sub', c)::text, true);
  execute 'set local role authenticated';
  begin perform public.circle_view(cid); ok := false; exception when others then r := r || 'outsider refused; '; end;
  select count(*) into n from circles; ok := ok and n = 0;
  begin perform public.join_circle('ZZZZZZ'); ok := false; exception when others then r := r || 'bad code refused; '; end;

  -- A sees B's cheer
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  j := public.unseen_cheers();
  ok := ok and jsonb_array_length(j) = 1 and j -> 0 ->> 'from' = 'Bea';
  perform public.mark_cheers_seen();
  ok := ok and jsonb_array_length(public.unseen_cheers()) = 0;
  j := public.my_circles();
  ok := ok and jsonb_array_length(j) = 1;

  -- B pays monthly: no reward. Then switches to yearly: 2 months queued for A (inviter) and B (invitee), once.
  execute 'reset role';
  update subscriptions set period_type = 'normal', product_id = 'allbody_monthly_1499', access_until = now() + interval '30 days' where user_id = b;
  select count(*) into n from referral_rewards where invitee = b; ok := ok and n = 0;
  update subscriptions set product_id = 'allbody_yearly_11999:yearly', access_until = now() + interval '365 days' where user_id = b;
  update subscriptions set access_until = now() + interval '366 days' where user_id = b;
  select count(*) into n from referral_rewards where invitee = b and status = 'pending' and days = 60;
  r := r || 'rewards queued=' || n || ' (' || (select string_agg(role, '+' order by role) from referral_rewards where invitee = b) || '); ';
  ok := ok and n = 2 and exists (select 1 from referral_rewards where invitee = b and user_id = a and role = 'inviter');

  -- Rewards
  insert into workout_logs (user_id, started_at, finished_at) values (a, now() - interval '1 hour', now());
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  execute 'set local role authenticated';
  j := public.my_rewards();
  r := r || 'points=' || (j ->> 'points') || ' level=' || (j ->> 'level_name') || '; ';
  ok := ok and (j ->> 'points')::int >= 210 and (j -> 'breakdown' ->> 'friends')::int = 1;
  begin perform public.set_share_theme('gold'); ok := false; exception when others then r := r || 'gold locked; '; end;
  perform public.set_share_theme('sunset');

  -- Leaving hands the circle to the next member
  perform public.leave_circle(cid);
  execute 'reset role';
  ok := ok and (select owner from circles where id = cid) = b;
  raise notice 'ENGAGEMENT %  %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
do $$
declare a uuid := 'abababab-0000-4000-8000-000000000009'; ok boolean := false;
begin
  insert into auth.users (id, email) values (a, 'eg@t.dev');
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  execute 'set local role authenticated';
  update profiles set display_name = 'Gia' where id = a;   -- ordinary edits still work
  begin update profiles set referred_by = 'abababab-0000-4000-8000-000000000001' where id = a;
  exception when others then ok := true; end;
  raise notice 'GUARD %', case when ok then 'PASS' else 'FAIL' end;
end $$;
-- Subscribed yearly first, joined the circle after: still rewarded
do $$
declare a uuid := 'abababab-0000-4000-8000-000000000021'; b uuid := 'abababab-0000-4000-8000-000000000022'; j jsonb; n int;
begin
  insert into auth.users (id, email) values (a, 'ra@t.dev'), (b, 'rb@t.dev');
  update profiles set timezone = 'UTC' where id in (a, b);
  update subscriptions set comp_until = now() + interval '30 days' where user_id = a;
  update subscriptions set period_type = 'normal', product_id = 'allbody_yearly_11999', access_until = now() + interval '365 days' where user_id = b;
  perform set_config('request.jwt.claims', json_build_object('sub', a)::text, true);
  execute 'set local role authenticated';
  j := public.create_circle('Late');
  perform set_config('request.jwt.claims', json_build_object('sub', b)::text, true);
  perform public.join_circle(j ->> 'code');
  execute 'reset role';
  select count(*) into n from referral_rewards where invitee = b;
  raise notice 'REFERRAL %  queued after join=%', case when n = 2 then 'PASS' else 'FAIL' end, n;
end $$;
