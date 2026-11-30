\pset format unaligned
\pset tuples_only on
insert into auth.users values ('cccccccc-0000-4000-8000-000000000003','c@t.dev');
update profiles set days_per_week=3, minutes_pref=20, timezone='Pacific/Kiritimati' where id='cccccccc-0000-4000-8000-000000000003';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003"}', false);
\echo '== T12 local date: member in UTC+14 =='
select 'UTC date=' || current_date || ' her local date=' || private.local_today('cccccccc-0000-4000-8000-000000000003');
select 'plan built: ' || (public.generate_plan(6) is not null)::text;
select 'plan starts on her local date: ' || (starts_on = private.local_today('cccccccc-0000-4000-8000-000000000003'))::text from user_plans where is_active;
\echo '== T13 trained today + one missed -> missed goes to a later day, not today =='
update planned_workouts set status='done', scheduled_on = private.local_today('cccccccc-0000-4000-8000-000000000003') where sequence=1;
update planned_workouts set scheduled_on = private.local_today('cccccccc-0000-4000-8000-000000000003') - 2 where sequence=2;
select 'moved=' || public.resequence_missed();
select 'sessions on her local today: ' || count(*) || ' (want 1, the done one)' from planned_workouts where scheduled_on = private.local_today('cccccccc-0000-4000-8000-000000000003');
select 'missed session now on: ' || scheduled_on || ' (after today: ' || (scheduled_on > private.local_today('cccccccc-0000-4000-8000-000000000003'))::text || ')' from planned_workouts where sequence=2;
