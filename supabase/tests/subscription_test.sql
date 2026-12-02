-- Without an active subscription or trial she can build and preview a plan, but not use the app.
do $$
declare me uuid := 'abababab-0000-4000-8000-000000000001'; r text := ''; ok boolean := true; n int; a jsonb; w uuid; blocked boolean;
begin
  insert into auth.users (id, email) values (me, 'nosub@t.dev');
  update profiles set experience='new', days_per_week=3, minutes_pref=20, timezone='UTC' where id = me;
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';

  a := public.my_access();
  r := r || 'access=' || (a->>'active') || ' (want false); '; ok := ok and (a->>'active')::boolean = false;

  perform public.generate_plan(4);
  select count(*) into n from planned_workouts where user_id = me;
  r := r || 'plan preview sessions=' || n || ' (want >0); '; ok := ok and n > 0;

  begin
    insert into workout_logs (user_id, source, title, started_at) values (me, 'single', 'X', now());
    r := r || 'log workout ALLOWED (bad); '; ok := false;
  exception when insufficient_privilege then r := r || 'log workout refused; ';
  end;

  begin
    perform public.build_single_workout('full_body', 20);
    r := r || 'single workout ALLOWED (bad); '; ok := false;
  exception when raise_exception then r := r || 'single workout refused; ';
  end;

  begin
    insert into checkins (user_id, day, energy) values (me, current_date, 3);
    r := r || 'check-in ALLOWED (bad); '; ok := false;
  exception when insufficient_privilege then r := r || 'check-in refused; ';
  end;

  -- Trial starts (webhook writes as service role)
  execute 'reset role';
  update subscriptions set access_until = now() + interval '14 days', period_type = 'trial', status = 'trialing' where user_id = me;
  execute 'set local role authenticated';
  a := public.my_access();
  r := r || 'trial access=' || (a->>'active') || '; '; ok := ok and (a->>'active')::boolean;
  insert into workout_logs (user_id, source, title, started_at) values (me, 'single', 'Y', now() - interval '20 minutes') returning id into w;
  perform public.finish_workout(w);
  r := r || 'trial can log+finish; ';

  -- Trial ends unpaid
  execute 'reset role';
  update subscriptions set access_until = now() - interval '1 minute', status = 'expired' where user_id = me;
  execute 'set local role authenticated';
  a := public.my_access();
  r := r || 'after expiry access=' || (a->>'active') || '; '; ok := ok and (a->>'active')::boolean = false;
  select count(*) into n from workout_logs where user_id = me;
  r := r || 'history visible=' || n || ' (want 0); '; ok := ok and n = 0;
  blocked := false;
  begin perform public.finish_workout(w); exception when raise_exception then blocked := true; end;
  r := r || 'finish refused=' || blocked || '; '; ok := ok and blocked;

  -- She cannot grant herself access
  update subscriptions set access_until = now() + interval '1 year' where user_id = me;
  a := public.my_access();
  r := r || 'self-grant access=' || (a->>'active') || ' (want false); '; ok := ok and (a->>'active')::boolean = false;

  -- She can still delete her account
  perform public.delete_my_account();
  execute 'reset role';
  r := r || 'account deleted=' || not exists (select 1 from auth.users where id = me);
  ok := ok and not exists (select 1 from auth.users where id = me);
  raise notice 'SUBSCRIPTION %  %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
