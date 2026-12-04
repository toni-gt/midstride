-- Weekly streak, the once-a-month pass, and the feeling fields.
do $$
declare me uuid := 'efefefef-0000-4000-8000-000000000001'; r text := ''; ok boolean := true;
  s jsonb; wk date; bad boolean := false;
  procedure_log text;
begin
  insert into auth.users (id, email) values (me, 'streak@t.dev');
  update profiles set weekly_target = 3, timezone = 'UTC', created_at = now() - interval '20 weeks' where id = me;
  wk := date_trunc('week', (now() at time zone 'UTC')::date)::date;

  -- A: three full weeks before this one, one workout so far this week.
  insert into workout_logs (user_id, started_at, finished_at)
  select me, d, d + interval '30 minutes'
  from (select (wk - 7 * w + dd)::timestamp at time zone 'UTC' + interval '9 hours' as d
        from generate_series(1, 3) w, generate_series(0, 2) dd) x;
  insert into workout_logs (user_id, started_at, finished_at)
  values (me, (wk::timestamp at time zone 'UTC') + interval '1 hour', (wk::timestamp at time zone 'UTC') + interval '90 minutes');

  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';
  s := public.my_streak();
  r := r || 'A weeks=' || (s->>'weeks') || ' this=' || (s->>'this_week_done') || '/' || (s->>'this_week_target') || '; ';
  ok := ok and (s->>'weeks')::int = 3 and (s->>'this_week_done')::int = 1 and (s->>'this_week_target')::int = 3;

  -- B: drop week -2 entirely; the pass covers it (week -3 is done), so the streak is weeks -1 and -3.
  execute 'reset role';
  delete from workout_logs where user_id = me and (finished_at at time zone 'UTC')::date >= wk - 14 and (finished_at at time zone 'UTC')::date < wk - 7;
  execute 'set local role authenticated';
  s := public.my_streak();
  r := r || 'B weeks=' || (s->>'weeks') || ' used=' || (s->>'passes_used') || '; ';
  ok := ok and (s->>'weeks')::int = 2 and jsonb_array_length(s->'passes_used') = 1;

  -- C: also miss week -3: two of three missed weeks share a month, so the streak stops at week -1.
  execute 'reset role';
  delete from workout_logs where user_id = me and (finished_at at time zone 'UTC')::date >= wk - 21 and (finished_at at time zone 'UTC')::date < wk - 14;
  insert into workout_logs (user_id, started_at, finished_at)
  select me, d, d + interval '30 minutes'
  from (select (wk - 35 + dd)::timestamp at time zone 'UTC' + interval '9 hours' as d from generate_series(0, 2) dd) x;
  delete from workout_logs where user_id = me and (finished_at at time zone 'UTC')::date >= wk - 28 and (finished_at at time zone 'UTC')::date < wk - 21;
  execute 'set local role authenticated';
  s := public.my_streak();
  r := r || 'C weeks=' || (s->>'weeks') || '; ';
  ok := ok and (s->>'weeks')::int = 1;

  -- D: feelings are stored; a third feeling goal is refused.
  update workout_logs set mood_before = 'stressed', mood_after = 'calm' where user_id = me;
  update profiles set feeling_goals = array['confident', 'calm'] where id = me;
  begin
    update profiles set feeling_goals = array['confident', 'calm', 'proud'] where id = me;
  exception when check_violation then bad := true;
  end;
  r := r || 'D moods=' || (select count(*) from workout_logs where user_id = me and mood_after = 'calm') || ' third_goal_refused=' || bad;
  ok := ok and bad;
  raise notice 'STREAK %  %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
