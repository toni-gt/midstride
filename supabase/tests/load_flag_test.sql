do $$
declare me uuid := 'dddddddd-0000-4000-8000-000000000001'; n int; r text := '';
begin
  insert into auth.users (id, email) values (me, 'd@t.dev');
  update profiles set mobility_limits = '{knee,back}', experience = 'new', days_per_week = 3, minutes_pref = 30 where id = me;
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';
  insert into gym_profiles (user_id, name, equipment, is_default) values (me, 'Home', '{dumbbells,bands,bench}', true);
  perform public.generate_plan(6);
  select count(*) into n from planned_exercises pe join exercise_variations v on v.id = pe.variation_id
   where not v.uses_load and pe.target_weight_kg is not null;
  r := r || 'bodyweight versions with a weight target=' || n || ' (want 0); ';
  select count(*) into n from planned_exercises pe join exercise_variations v on v.id = pe.variation_id
   where v.uses_load and pe.target_weight_kg is not null;
  r := r || 'loaded versions with a weight target=' || n || ' (want >0)';
  raise exception 'LOADFLAG %', r;
end $$;
