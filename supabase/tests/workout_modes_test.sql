-- Tests for single workouts, custom workouts and target-aware progression.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('cccccccc-0000-4000-8000-000000000003','c@t.dev'), ('dddddddd-0000-4000-8000-000000000004','d@t.dev');
update profiles set experience='some', minutes_pref=30, mobility_limits='{knee,no_floor}', timezone='UTC' where id='cccccccc-0000-4000-8000-000000000003';
insert into gym_profiles (user_id, name, equipment, is_default) values
  ('cccccccc-0000-4000-8000-000000000003','Home','{dumbbells,bands}',true),
  ('dddddddd-0000-4000-8000-000000000004','Gym','{dumbbells,bench,machine,cable}',true);
insert into exercise_prefs values ('cccccccc-0000-4000-8000-000000000003',(select id from exercises where name='Banded seated row'),'excluded');

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003"}', false);

\echo '== W1 single workouts for every focus and length =='
select f || ' ' || m || 'min: ' || jsonb_array_length(w->'items') || ' items, title=' || (w->>'title')
from (select f, m, public.build_single_workout(f, m) w
      from unnest(array['full_body','upper','lower','core_balance','gentle']) f, unnest(array[10,30,60]) m) x
order by f, m;

\echo '-- rules respected across 50 random builds --'
create temp table builds as
select (i->>'variation_id')::uuid variation_id, (i->>'target_weight_kg')::numeric w
from generate_series(1,50) g, unnest(array['full_body','upper','lower','core_balance','gentle']) f,
     jsonb_array_elements(public.build_single_workout(f, 45)->'items') i;
select 'equipment respected: ' || bool_and(e.equipment <@ array['dumbbells','bands','chair','wall','mat'])::text from builds b join exercise_variations v on v.id=b.variation_id join exercises e on e.id=v.exercise_id;
select 'no floor work: ' || (not bool_or(e.is_floor))::text from builds b join exercise_variations v on v.id=b.variation_id join exercises e on e.id=v.exercise_id;
select 'excluded never picked: ' || (not bool_or(e.name = 'Banded seated row'))::text from builds b join exercise_variations v on v.id=b.variation_id join exercises e on e.id=v.exercise_id;
select 'knee exercises easier: ' || bool_and(v.level = 1)::text from builds b join exercise_variations v on v.id=b.variation_id join exercises e on e.id=v.exercise_id where 'knee' = any(e.loads_joints) and e.category='strength';
select 'bodyweight versions get no weight: ' || coalesce(bool_and(b.w is null)::text, 'none picked') from builds b join exercise_variations v on v.id=b.variation_id where not v.uses_load;
select 'variety (distinct exercises): ' || count(distinct v.exercise_id) from builds b join exercise_variations v on v.id=b.variation_id;
do $$ begin perform public.build_single_workout('legs', 20); raise notice 'BAD: unknown focus accepted';
exception when others then raise notice 'unknown focus refused'; end $$;
do $$ begin perform public.build_single_workout('upper', 25); raise notice 'BAD: odd length accepted';
exception when others then raise notice 'odd length refused'; end $$;

\echo '== W2 suggested weights =='
select 'goblet squat std suggested kg: ' || weight_kg from public.suggested_weights(array[(select v.id from exercise_variations v join exercises e on e.id=v.exercise_id where e.name='Goblet squat' and v.level=2)]);

\echo '== W3 custom workout, private to its owner =='
insert into custom_workouts (user_id, name) values ('cccccccc-0000-4000-8000-000000000003', 'Arms day');
insert into custom_workout_exercises (user_id, custom_workout_id, position, variation_id, sets, reps_min, reps_max)
select 'cccccccc-0000-4000-8000-000000000003', (select id from custom_workouts), n - 1, v.id, 3, 5, 8
from (select v.id, row_number() over (order by e.name) n from exercise_variations v join exercises e on e.id=v.exercise_id
      where e.name in ('Dumbbell biceps curl','Overhead triceps extension') and v.level=2) v;
select 'custom exercises saved: ' || count(*) from custom_workout_exercises;
-- reorder in one statement thanks to the deferred unique key
update custom_workout_exercises set position = 1 - position;
select 'reorder ok: ' || string_agg(position::text, ',' order by position) from custom_workout_exercises;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004"}', false);
select 'other member sees custom workouts: ' || count(*) || ' (want 0)' from custom_workouts;
select 'other member sees custom exercises: ' || count(*) || ' (want 0)' from custom_workout_exercises;
do $$ begin
  insert into custom_workout_exercises (user_id, custom_workout_id, position, variation_id)
  values ('dddddddd-0000-4000-8000-000000000004', (select id from custom_workouts limit 1), 9, (select id from exercise_variations limit 1));
  raise notice 'BAD: attached to another member''s workout';
exception when others then raise notice 'attach to other member''s workout refused';
end $$;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003"}', false);

\echo '== W4 custom workout logged with 5-8 rep targets: 8 reps at RIR 2 -> weight goes up =='
insert into workout_logs (user_id, source, title, started_at) values ('cccccccc-0000-4000-8000-000000000003', 'custom', 'Arms day', now() - interval '25 minutes');
insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir, target_reps_min, target_reps_max, target_rir)
select 'cccccccc-0000-4000-8000-000000000003', (select id from workout_logs where source='custom'), cwe.variation_id, s, 8, 6, 2, 5, 8, 2
from custom_workout_exercises cwe, generate_series(1,3) s;
select 'finish: ' || (r->'changes')::text from (select public.finish_workout((select id from workout_logs where source='custom')) r) x;
select 'logged as: ' || source || ' / ' || title || ', finished=' || (finished_at is not null)::text from workout_logs where source='custom';

\echo '== W5 single workout without targets falls back to 8-12 (8 reps -> hold) =='
insert into workout_logs (user_id, source, title) values ('cccccccc-0000-4000-8000-000000000003', 'single', 'Upper body');
insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir)
select 'cccccccc-0000-4000-8000-000000000003', (select id from workout_logs where source='single'), v.id, s, 8, 4, 2
from exercise_variations v join exercises e on e.id=v.exercise_id, generate_series(1,2) s where e.name='Dumbbell lateral raise' and v.level=2;
select 'finish: ' || (r->'changes'->0->>'action') || ' (want hold)' from (select public.finish_workout((select id from workout_logs where source='single')) r) x;
do $$ begin
  insert into workout_logs (user_id, source) values ('cccccccc-0000-4000-8000-000000000003', 'other');
  raise notice 'BAD: unknown source accepted';
exception when check_violation then raise notice 'unknown source refused';
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003"}', false);
\echo '== W6 workout paused for 2 days, then finished: saves with sensible minutes =='
insert into workout_logs (user_id, source, title, started_at) values ('cccccccc-0000-4000-8000-000000000003', 'single', 'Paused', now() - interval '2 days');
insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir, logged_at)
select 'cccccccc-0000-4000-8000-000000000003', (select id from workout_logs where title='Paused'), v.id, 1, 10, 5, 2, now() - interval '2 days' + interval '18 minutes'
from exercise_variations v join exercises e on e.id=v.exercise_id where e.name='Dumbbell lateral raise' and v.level=2;
select 'paused workout finished: ' || ((public.finish_workout((select id from workout_logs where title='Paused')))->>'volume_kg' is not null)::text;
select 'paused workout minutes=' || minutes || ' (want 18)' from workout_logs where title='Paused';
reset role;
