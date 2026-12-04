-- Calories are estimated when a workout finishes, from the sets logged, the minutes and her body weight.
do $$
declare me uuid := 'eeeeeeee-0000-4000-8000-000000000001'; w uuid; w2 uuid; k int; known boolean; r text := '';
begin
  insert into auth.users (id, email) values (me, 'k@t.dev');
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';

  -- 1. No weight logged: 30 min of weighted strength at 90 kg default -> 5.0 * 90 * 0.5 = 225
  insert into workout_logs (user_id, source, title, started_at) values (me, 'single', 'A', now() - interval '30 minutes') returning id into w;
  insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir, logged_at)
  select me, w, v.id, s, 10, 5, 2, now() from exercise_variations v join exercises e on e.id = v.exercise_id, generate_series(1,3) s
   where e.name = 'Dumbbell lateral raise' and v.level = 2;
  perform public.finish_workout(w);
  select calories_kcal, calories_weight_known into k, known from workout_logs where id = w;
  r := r || 'default weight kcal=' || k || ' (want 225), known=' || known || ' (want false); ';

  -- 2. With 120 kg logged, same workout shape -> 5.0 * 120 * 0.5 = 300
  insert into body_logs (user_id, day, weight_kg) values (me, current_date, 120);
  insert into workout_logs (user_id, source, title, started_at) values (me, 'single', 'B', now() - interval '30 minutes') returning id into w2;
  insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir, logged_at)
  select me, w2, v.id, s, 10, 5, 2, now() from exercise_variations v join exercises e on e.id = v.exercise_id, generate_series(1,3) s
   where e.name = 'Dumbbell lateral raise' and v.level = 2;
  perform public.finish_workout(w2);
  select calories_kcal, calories_weight_known into k, known from workout_logs where id = w2;
  r := r || 'logged weight kcal=' || k || ' (want 300), known=' || known || ' (want true); ';

  -- 3. Stretching only is far lower per minute
  insert into workout_logs (user_id, source, title, started_at) values (me, 'single', 'C', now() - interval '30 minutes') returning id into w;
  insert into set_logs (user_id, workout_id, variation_id, set_no, reps, logged_at)
  select me, w, v.id, 1, 1, now() from exercise_variations v join exercises e on e.id = v.exercise_id
   where e.name = 'Doorway chest stretch' and v.level = 2;
  perform public.finish_workout(w);
  select calories_kcal into k from workout_logs where id = w;
  r := r || 'stretch-only kcal=' || k || ' (want 138); ';

  -- 4. Nothing logged -> no number
  insert into workout_logs (user_id, source, title, started_at) values (me, 'single', 'D', now() - interval '10 minutes') returning id into w;
  perform public.finish_workout(w);
  select calories_kcal into k from workout_logs where id = w;
  r := r || 'empty workout kcal=' || coalesce(k::text, 'null') || ' (want null)';
  raise exception 'KCAL %', r;
end $$;
