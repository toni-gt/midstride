-- Variety and programs:
--  * a 13-week gym plan uses many different exercises, rotates warm-ups and cool-downs,
--    keeps exercises within a phase and changes them between phases, and uses machines;
--  * each Library program builds its own sessions (titles and split), joint-kind uses no impact
--    and the easiest versions; rebuilding without a program keeps the one she chose;
--  * every main pattern has at least 2 options at home (dumbbells+bands) and in a gym.
do $$
declare me uuid := 'dededede-0000-4000-8000-000000000001'; r text := ''; ok boolean := true; v_plan uuid;
  n_main int; n_warm int; n_cool int; n_mach int; same1 int; diff12 int; t text; k text; n int; lvl int;
begin
  insert into auth.users (id, email) values (me, 'variety@t.dev');
  update profiles set experience='some', days_per_week=3, minutes_pref=45, timezone='UTC' where id = me;
  insert into gym_profiles (user_id, name, equipment, is_default) values (me, 'Gym', '{dumbbells,bands,kettlebell,bench,cable,machine}', true);
  perform set_config('request.jwt.claims', json_build_object('sub', me)::text, true);
  execute 'set local role authenticated';

  v_plan := public.generate_plan(13);
  select count(distinct e.id) filter (where e.category not in ('warmup', 'stretch')),
         count(distinct e.id) filter (where e.category = 'warmup'),
         count(distinct e.id) filter (where e.category = 'stretch'),
         count(distinct e.id) filter (where e.equipment && array['machine', 'cable'])
    into n_main, n_warm, n_cool, n_mach
    from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
    join exercise_variations v on v.id = pe.variation_id join exercises e on e.id = v.exercise_id
   where pw.plan_id = v_plan;
  r := r || 'main=' || n_main || ' warm=' || n_warm || ' cool=' || n_cool || ' machines=' || n_mach || '; ';
  ok := ok and n_main >= 25 and n_warm >= 5 and n_cool >= 5 and n_mach >= 5;

  -- Same day in weeks 1 and 2 (phase 1): identical main exercises. Weeks 1 and 5: mostly different.
  select count(*) into same1 from (
    select pe.position, pe.variation_id from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
     where pw.plan_id = v_plan and pw.sequence = 1 and pe.position > 0 and pe.reps_max < 45
    except
    select pe.position, pe.variation_id from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
     where pw.plan_id = v_plan and pw.sequence = 4 and pe.position > 0 and pe.reps_max < 45) x;
  select count(*) into diff12 from (
    select pe.position, pe.variation_id from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
     where pw.plan_id = v_plan and pw.sequence = 1 and pe.position > 0 and pe.reps_max < 45
    intersect
    select pe.position, pe.variation_id from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
     where pw.plan_id = v_plan and pw.sequence = 13 and pe.position > 0 and pe.reps_max < 45) x;
  r := r || 'phase1 changes=' || same1 || ' kept into phase2=' || diff12 || '; ';
  ok := ok and same1 = 0 and diff12 = 0;

  -- Programs build their own sessions
  foreach k in array array['ten-minute-start','strong-bones','muscle-keeper','joint-kind','upper-lower','push-pull-legs','machine-starter','gym-glutes','gym-strength'] loop
    v_plan := public.generate_plan(4, null, k);
    select string_agg(distinct title, '/') into t from planned_workouts where plan_id = v_plan;
    r := r || k || ':' || t || '; ';
    ok := ok and t is not null and (select program_key from user_plans where id = v_plan) = k;
  end loop;
  ok := ok and (select split from user_plans where id = v_plan) = 'full_body';

  -- Joint-kind: no impact, level 1 versions on main work
  v_plan := public.generate_plan(4, null, 'joint-kind');
  select count(*) filter (where e.impact_level > 0), min(v.level) filter (where pe.position > 0 and e.category = 'strength'),
         max(v.level) filter (where pe.position > 0 and e.category = 'strength')
    into n, lvl, same1
    from planned_exercises pe join planned_workouts pw on pw.id = pe.planned_workout_id
    join exercise_variations v on v.id = pe.variation_id join exercises e on e.id = v.exercise_id where pw.plan_id = v_plan;
  r := r || 'joint impact=' || n || ' levels=' || lvl || '-' || same1 || '; ';
  ok := ok and n = 0 and lvl = 1 and same1 = 1;

  -- Rebuild without a program keeps it
  v_plan := public.generate_plan(4);
  ok := ok and (select program_key from user_plans where id = v_plan) = 'joint-kind';
  r := r || 'kept=' || (select program_key from user_plans where id = v_plan) || '; ';

  begin perform public.generate_plan(4, null, 'nope'); ok := false; exception when others then r := r || 'unknown refused; '; end;
  raise notice 'VARIETY %  %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;

-- Coverage: main patterns have 2+ options at home and in a gym (no floor limit)
do $$
declare r text := ''; ok boolean := true; p text; eq text[]; n int;
begin
  foreach p in array array['squat','hinge','lunge','glute','hamstring','hips','push_h','push_v','pull_h','pull_v','core','arms','calf','carry','balance','warmup','stretch','mobility','quad'] loop
    foreach eq slice 1 in array array[array['dumbbells','bands','x','x','x','x'], array['dumbbells','bands','kettlebell','bench','cable','machine']] loop
      select count(*) into n from exercises e where e.pattern = p and e.equipment <@ (eq || array['chair','wall','mat']);
      if n < 2 then ok := false; r := r || p || '@' || eq[6] || '=' || n || ' '; end if;
    end loop;
  end loop;
  raise notice 'COVERAGE %  %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
