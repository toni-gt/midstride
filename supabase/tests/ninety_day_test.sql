-- 13-week plans: lighter weeks 4, 8, 12 only; 6-week plans keep the last week light; 2-week plans none (no nulls).
do $$
declare me uuid := 'cdcdcdcd-0000-4000-8000-000000000001'; r text := ''; ok boolean := true; easy int[]; n_null int; lastw int; v_plan uuid;
begin
  insert into auth.users (id, email) values (me, 'ninety@t.dev');
  update profiles set experience='new', days_per_week=3, minutes_pref=20, timezone='UTC' where id = me;
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';

  v_plan := public.generate_plan();
  select max(week) into lastw from planned_workouts where plan_id = v_plan;
  select array_agg(distinct week order by week) into easy from planned_workouts where plan_id = v_plan and is_deload;
  r := r || 'default weeks=' || lastw || ' easy=' || easy::text || '; ';
  ok := ok and lastw = 13 and easy = array[4,8,12];

  v_plan := public.generate_plan(6);
  select array_agg(distinct week order by week) into easy from planned_workouts where plan_id = v_plan and is_deload;
  r := r || '6wk easy=' || coalesce(easy::text,'{}') || '; '; ok := ok and easy = array[6];

  v_plan := public.generate_plan(2);
  select count(*) filter (where is_deload is null), coalesce(array_agg(distinct week) filter (where is_deload), '{}') into n_null, easy from planned_workouts where plan_id = v_plan;
  r := r || '2wk nulls=' || n_null || ' easy=' || easy::text; ok := ok and n_null = 0 and easy = '{}';
  raise notice 'NINETY %  %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
