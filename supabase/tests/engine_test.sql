\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
-- Seed member A (beginner, sore knee, 3 days, 30 min) and B
insert into auth.users values ('aaaaaaaa-0000-4000-8000-000000000001','a@t.dev'),('bbbbbbbb-0000-4000-8000-000000000002','b@t.dev');
update profiles set experience='new', days_per_week=3, minutes_pref=30, mobility_limits='{knee}', weekly_target=3, timezone='UTC'
 where id='aaaaaaaa-0000-4000-8000-000000000001';
update profiles set experience='experienced', days_per_week=4, minutes_pref=45, timezone='UTC' where id='bbbbbbbb-0000-4000-8000-000000000002';
-- Night shift for A ending on the 2nd preferred training day of week 1 (should be avoided)
insert into shifts (user_id, starts_at, ends_at, kind)
select 'aaaaaaaa-0000-4000-8000-000000000001', d - interval '9 hours', d + interval '7 hours', 'night'
from (select (current_date + i)::timestamp at time zone 'UTC' as d from generate_series(0,6) i
      where extract(isodow from current_date + i) = 3 limit 1) x;

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001"}', false);
insert into gym_profiles (user_id, name, equipment, is_default) values ('aaaaaaaa-0000-4000-8000-000000000001','Home','{dumbbells,bands}',true);

\echo '== T1 generate_plan for A (beginner, knee limit, home dumbbells+bands) =='
select 'plan created' from (select public.generate_plan(6)) x;
select 'split=' || split || ' weeks=' || weeks || ' deload_week=' || deload_week from user_plans where is_active;
select 'workouts=' || count(*) || ' (want 18)' from planned_workouts;
select 'night-shift Wednesday avoided: ' || (not exists (select 1 from planned_workouts pw join shifts s on (s.ends_at at time zone 'UTC')::date = pw.scheduled_on))::text;
\echo '-- first session --'
select pw.scheduled_on || ' ' || pw.title from planned_workouts pw order by sequence limit 1;
select pe.position || '. ' || e.name || ' [' || v.kind || '] ' || pe.sets || 'x' || pe.reps_min || '-' || pe.reps_max
       || coalesce(' @ ' || pe.target_weight_kg || ' kg', '') || ' RIR ' || pe.target_rir
from planned_exercises pe join exercise_variations v on v.id=pe.variation_id join exercises e on e.id=v.exercise_id
where pe.planned_workout_id = (select id from planned_workouts order by sequence limit 1) order by pe.position;
select 'knee exercises in easier version: ' || bool_and(v.level = 1)::text
from planned_exercises pe join exercise_variations v on v.id=pe.variation_id join exercises e on e.id=v.exercise_id
where 'knee' = any(e.loads_joints) and pe.position > 0;
select 'equipment respected: ' || bool_and(e.equipment <@ array['dumbbells','bands','chair','wall','mat'])::text
from planned_exercises pe join exercise_variations v on v.id=pe.variation_id join exercises e on e.id=v.exercise_id;
select 'deload week sets lower: ' || ((select avg(sets) from planned_exercises pe join planned_workouts pw on pw.id=pe.planned_workout_id where pw.is_deload and pe.position>0)
  < (select avg(sets) from planned_exercises pe join planned_workouts pw on pw.id=pe.planned_workout_id where not pw.is_deload and pe.position>0))::text;
select 'variety across sessions A/B/C: ' || count(distinct e.name) || ' different exercises in week 1'
from planned_exercises pe join planned_workouts pw on pw.id=pe.planned_workout_id join exercise_variations v on v.id=pe.variation_id join exercises e on e.id=v.exercise_id where pw.week=1;

\echo '== T2 finish workout 1: all reps hit, easy (RIR 4) -> weights go up =='
insert into workout_logs (id, user_id, planned_workout_id)
select 'd0000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', id from planned_workouts order by sequence limit 1;
insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir)
select 'aaaaaaaa-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001', pe.variation_id, s, pe.reps_max, pe.target_weight_kg, 4
from planned_exercises pe cross join generate_series(1, 3) s
where pe.planned_workout_id = (select id from planned_workouts order by sequence limit 1) and pe.position > 0 and s <= pe.sets;
select jsonb_pretty(public.finish_workout('d0000000-0000-4000-8000-000000000001'));
select 'future targets raised: ' || count(*) from planned_exercises pe join exercise_progress ep on ep.variation_id=pe.variation_id
 join planned_workouts pw on pw.id=pe.planned_workout_id where pw.status='scheduled' and not pw.is_deload and pe.target_weight_kg = ep.working_weight_kg and ep.working_weight_kg is not null;

\echo '== T3 finishing twice is refused =='
do $$ begin perform public.finish_workout('d0000000-0000-4000-8000-000000000001'); raise notice 'FAIL'; exception when others then raise notice 'refused: %', sqlerrm; end $$;

\echo '== T4 heavier workout -> new personal record + first_pr badge =='
insert into workout_logs (id, user_id) values ('d0000000-0000-4000-8000-000000000002','aaaaaaaa-0000-4000-8000-000000000001');
insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir)
select 'aaaaaaaa-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002', ep.variation_id, 1, 10, ep.working_weight_kg, 2
from exercise_progress ep where ep.working_weight_kg is not null order by ep.working_weight_kg desc limit 1;
select public.finish_workout('d0000000-0000-4000-8000-000000000002') ->> 'new_prs';
select 'badges: ' || string_agg(code, ', ' order by code) from user_achievements;

\echo '== T5 two struggling sessions -> weight comes down 10% =='
do $$
declare v uuid; w numeric; i int;
begin
  select variation_id, working_weight_kg into v, w from exercise_progress where working_weight_kg is not null order by working_weight_kg desc limit 1;
  for i in 1..2 loop
    insert into workout_logs (id, user_id) values (('d0000000-0000-4000-8000-00000000001' || i)::uuid, 'aaaaaaaa-0000-4000-8000-000000000001');
    insert into set_logs (user_id, workout_id, variation_id, set_no, reps, weight_kg, rir)
    values ('aaaaaaaa-0000-4000-8000-000000000001', ('d0000000-0000-4000-8000-00000000001' || i)::uuid, v, 1, 5, w, 0);
    raise notice 'session %: %', i, public.finish_workout(('d0000000-0000-4000-8000-00000000001' || i)::uuid) -> 'changes';
  end loop;
end $$;

\echo '== T6 missed sessions slide forward =='
update planned_workouts set scheduled_on = current_date - 3 where sequence = 2;
select 'moved=' || public.resequence_missed();
select 'scheduled in the past now: ' || count(*) from planned_workouts where status='scheduled' and scheduled_on < current_date;
select 'order kept: ' || (select bool_and(ok) from (select scheduled_on >= lag(scheduled_on) over (order by sequence) as ok from planned_workouts where status='scheduled') t where ok is not null)::text;

\echo '== T7 tired + sore knee check-in adapts today''s session =='
update planned_workouts set scheduled_on = current_date where sequence = (select min(sequence) from planned_workouts where status='scheduled');
select 'before: ' || sum(sets) || ' sets' from planned_exercises where planned_workout_id = (select id from planned_workouts where scheduled_on=current_date and status='scheduled' order by sequence limit 1);
insert into checkins (user_id, energy, sleep, symptoms) values ('aaaaaaaa-0000-4000-8000-000000000001', 2, 3, '{joint_pain}');
select public.adapt_today();
select 'after: ' || sum(sets) || ' sets' from planned_exercises where planned_workout_id = (select id from planned_workouts where scheduled_on=current_date and status='scheduled' order by sequence limit 1);
select 'second call: ' || public.adapt_today()::text;

\echo '== T8 swap options for first exercise of next session =='
select e || ' [' || k || ']' from (select exercise e, kind k from public.swap_options((select pe.id from planned_exercises pe join planned_workouts pw on pw.id=pe.planned_workout_id where pw.status='scheduled' and pe.position=1 order by pw.sequence limit 1)) limit 5) s;

\echo '== T9 member B: experienced, 4 days, 45 min, no equipment =='
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002"}', false);
select 'B plan id created: ' || (public.generate_plan(6) is not null)::text;
select 'B plan split: ' || split || ', ' || minutes || ' min' from user_plans where is_active;
select 'B sees A workouts: ' || count(*) from planned_workouts where user_id='aaaaaaaa-0000-4000-8000-000000000001';
select 'B workouts=' || count(*) || ' (want 24)' from planned_workouts;
select 'B harder versions chosen: ' || count(*) filter (where v.level=3) || ' of ' || count(*) from planned_exercises pe join exercise_variations v on v.id=pe.variation_id where pe.position>0;
do $$ begin perform public.finish_workout('d0000000-0000-4000-8000-000000000001'); raise notice 'FAIL B finished A workout'; exception when others then raise notice 'B finishing A workout refused: %', sqlerrm; end $$;

\echo '== T10 logged-out visitor =='
reset role; set role anon;
do $$ begin perform public.generate_plan(6); raise notice 'FAIL anon'; exception when others then raise notice 'anon refused: %', sqlerrm; end $$;
\echo '== T11 B first session (experienced, no equipment, 45 min) =='
reset role; set role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002"}', false);
select pe.position || '. ' || e.name || ' [' || v.kind || '] ' || pe.sets || 'x' || pe.reps_min || '-' || pe.reps_max || ' RIR ' || pe.target_rir
from planned_exercises pe join exercise_variations v on v.id=pe.variation_id join exercises e on e.id=v.exercise_id
where pe.planned_workout_id = (select id from planned_workouts order by sequence limit 1) order by pe.position;
