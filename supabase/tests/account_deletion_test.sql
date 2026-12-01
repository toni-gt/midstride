-- A fully used account is deleted completely; nobody else's data is touched.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
insert into auth.users values ('eeeeeeee-0000-4000-8000-000000000005','del@t.dev'), ('ffffffff-0000-4000-8000-000000000006','keep@t.dev');
insert into gym_profiles (user_id, name, equipment, is_default) values
  ('eeeeeeee-0000-4000-8000-000000000005','Home','{dumbbells}',true), ('ffffffff-0000-4000-8000-000000000006','Home','{dumbbells}',true);
set role authenticated;
do $$
declare u uuid; wl uuid;
begin
  foreach u in array array['eeeeeeee-0000-4000-8000-000000000005','ffffffff-0000-4000-8000-000000000006']::uuid[] loop
    perform set_config('request.jwt.claims', json_build_object('sub', u)::text, true);
    perform public.generate_plan(6);
    insert into workout_logs (user_id, source, title, started_at) values (u, 'single', 'Test', now() - interval '30 minutes') returning id into wl;
    insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir)
      select u, wl, v.id, 1, 10, 8, 2 from exercise_variations v join exercises e on e.id = v.exercise_id where e.name = 'Goblet squat' and v.level = 2;
    perform public.finish_workout(wl, 'just_right');
    insert into body_logs (user_id, day, weight_kg, waist_cm) values (u, current_date, 70, 80);
    insert into checkins (user_id, day, energy, sleep, symptoms) values (u, current_date, 3, 3, '{}');
    insert into progress_photos (user_id, taken_on, pose, storage_path) values (u, current_date, 'front', u::text || '/a.jpg');
    insert into custom_workouts (user_id, name) values (u, 'Mine');
    insert into exercise_prefs (user_id, exercise_id, pref) values (u, (select id from exercises limit 1), 'favorite');
  end loop;
end $$;
reset role;
create temp table owned as
select table_name from information_schema.columns
where table_schema = 'public' and column_name in ('user_id') and table_name not like 'pg_%'
  and table_name in (select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE');
grant select on owned to authenticated;
select 'tables holding member data: ' || count(*) from owned;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005"}', false);
select 'rows before (own): ' || (select count(*) from workout_logs) + (select count(*) from set_logs) + (select count(*) from planned_workouts) + (select count(*) from body_logs);
select public.delete_my_account();
reset role;
do $$
declare t text; n int; left_rows int := 0; kept int := 0;
begin
  for t in select table_name from owned loop
    execute format('select count(*) from public.%I where user_id = %L', t, 'eeeeeeee-0000-4000-8000-000000000005') into n;
    if n > 0 then raise notice 'LEFT BEHIND in %: % rows', t, n; end if;
    left_rows := left_rows + n;
    execute format('select count(*) from public.%I where user_id = %L', t, 'ffffffff-0000-4000-8000-000000000006') into n;
    kept := kept + n;
  end loop;
  raise notice 'deleted member rows left: % (want 0); other member rows kept: % (want > 0)', left_rows, kept;
  raise notice 'profile gone: %, auth user gone: %',
    not exists (select 1 from public.profiles where id = 'eeeeeeee-0000-4000-8000-000000000005'),
    not exists (select 1 from auth.users where id = 'eeeeeeee-0000-4000-8000-000000000005');
end $$;
-- anon cannot call it; a signed-out call does nothing harmful
do $$ begin
  set local role anon;
  perform public.delete_my_account();
  raise notice 'BAD: anon could call delete_my_account';
exception when insufficient_privilege then raise notice 'anon refused';
end $$;
