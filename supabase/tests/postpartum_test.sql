-- Postpartum plans start each session with pelvic floor work right after the warm-up; others don't.
do $$
declare me uuid := 'ffffffff-0000-4000-8000-000000000001'; n_pp int; n_sessions int; n_other int; r text := '';
begin
  insert into auth.users (id, email) values (me, 'pp@t.dev');
  update profiles set experience='new', days_per_week=3, minutes_pref=20, timezone='UTC', life_stage='postpartum' where id = me;
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';

  perform public.generate_plan(4);
  select count(*) into n_sessions from planned_workouts pw join user_plans up on up.id = pw.plan_id where up.user_id = me and up.is_active;
  select count(*) into n_pp from planned_exercises pe
    join planned_workouts pw on pw.id = pe.planned_workout_id join user_plans up on up.id = pw.plan_id
    join exercise_variations v on v.id = pe.variation_id join exercises e on e.id = v.exercise_id
   where up.user_id = me and up.is_active and e.category = 'pelvic_floor' and pe.position = 1;
  r := r || 'sessions=' || n_sessions || ' pelvic_floor_at_pos1=' || n_pp || ' (want equal); ';

  execute 'reset role';
  update profiles set life_stage = 'pre' where id = me;
  execute 'set local role authenticated';
  perform public.generate_plan(4);
  select count(*) into n_other from planned_exercises pe
    join planned_workouts pw on pw.id = pe.planned_workout_id join user_plans up on up.id = pw.plan_id
    join exercise_variations v on v.id = pe.variation_id join exercises e on e.id = v.exercise_id
   where up.user_id = me and up.is_active and e.category = 'pelvic_floor';
  r := r || 'not postpartum pelvic_floor=' || n_other || ' (want 0)';
  raise notice 'POSTPARTUM %  %', case when n_sessions > 0 and n_pp = n_sessions and n_other = 0 then 'PASS' else 'FAIL' end, r;
end $$;
