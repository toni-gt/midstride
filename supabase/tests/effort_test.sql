-- Cardio finisher, machine settings privacy, and easing off after two "too hard" sessions.
do $$
declare me uuid := 'efefefef-0000-4000-8000-000000000001'; other uuid := 'efefefef-0000-4000-8000-000000000002';
  r text := ''; ok boolean := true; v_plan uuid; n int; n2 int; sets_before int; sets_after int; rir_before int; rir_after int; w uuid; res jsonb; adj text;
begin
  insert into auth.users (id, email) values (me, 'effort@t.dev'), (other, 'effort2@t.dev');
  update profiles set experience='some', days_per_week=3, minutes_pref=45, timezone='UTC', cardio_finisher = true where id in (me, other);
  insert into gym_profiles (user_id, name, equipment, is_default) values (me, 'Gym', '{dumbbells,bands,kettlebell,bench,cable,machine}', true);
  update subscriptions set comp_until = now() + interval '30 days' where user_id in (me, other);
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';

  v_plan := public.generate_plan(4);
  select count(*), count(*) filter (where e.equipment && array['machine']) into n, n2
    from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
    join exercise_variations v on v.id = pe.variation_id join exercises e on e.id = v.exercise_id
   where pw.plan_id = v_plan and e.category = 'cardio';
  r := r || 'cardio sessions=' || n || ' on machines=' || n2 || '; ';
  ok := ok and n = 12 and n2 = 12;

  -- Machine settings are private
  insert into machine_settings (exercise_id, note) values ((select id from exercises where name = 'Leg press'), 'Seat 4');
  perform set_config('request.jwt.claims', json_build_object('sub', other)::text, true);
  select count(*) into n from machine_settings;
  r := r || 'other sees settings=' || n || '; '; ok := ok and n = 0;
  begin insert into machine_settings (user_id, exercise_id, note) values (me, (select id from exercises where name = 'Leg curl'), 'x'); ok := false;
  exception when others then r := r || 'spoof refused; '; end;
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);

  -- Two sessions rated too hard -> next 7 days ease off once
  select sum(pe.sets), sum(pe.target_rir) into sets_before, rir_before
    from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
    join exercise_variations v on v.id = pe.variation_id join exercises e on e.id = v.exercise_id
   where pw.plan_id = v_plan and pw.scheduled_on <= current_date + 6 and e.category in ('strength', 'balance');
  insert into workout_logs (user_id, started_at, finished_at, rating) values (me, now() - interval '2 days', now() - interval '2 days', 'too_hard');
  insert into workout_logs (user_id, started_at) values (me, now() - interval '1 hour') returning id into w;
  res := public.finish_workout(w, 'too_hard');
  select sum(pe.sets), sum(pe.target_rir) into sets_after, rir_after
    from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
    join exercise_variations v on v.id = pe.variation_id join exercises e on e.id = v.exercise_id
   where pw.plan_id = v_plan and pw.scheduled_on <= current_date + 6 and e.category in ('strength', 'balance');
  r := r || 'adjustment=' || coalesce(res->>'adjustment', 'null') || ' sets ' || sets_before || '->' || sets_after || ' rir ' || rir_before || '->' || rir_after || '; ';
  ok := ok and res->>'adjustment' = 'eased' and sets_after < sets_before and rir_after > rir_before;

  -- A third too-hard session the same week does not ease again
  insert into workout_logs (user_id, started_at) values (me, now()) returning id into w;
  res := public.finish_workout(w, 'too_hard');
  r := r || 'again=' || coalesce(res->>'adjustment', 'null'); ok := ok and res->>'adjustment' is null;
  raise notice 'EFFORT %  %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
