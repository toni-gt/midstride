-- workout_calories
-- Estimated calories burned per workout, worked out when the workout is finished.
--
-- Method (standard MET formula): kcal = MET × body weight (kg) × hours.
-- MET is the average of the sets she actually logged, by exercise type (Compendium of Physical
-- Activities values, which already include normal rest between sets):
--   strength with a weight 5.0 · strength bodyweight/bands 3.5 · warm-up / cardio 3.5
--   balance 2.5 · mobility / stretch 2.3 · pelvic floor 1.8
-- Hard sets (0–1 reps in reserve) count 10% more. Duration is the workout's minutes (to the last
-- logged set, so pauses don't inflate it). Body weight is her latest logged weight; without one we
-- use 90 kg and mark the number as approximate.

alter table workout_logs
  add column calories_kcal smallint check (calories_kcal between 0 and 3000),
  add column calories_weight_known boolean;

create or replace function private.estimate_workout_kcal(p_workout uuid, p_user uuid, p_minutes int)
  returns table (kcal int, weight_known boolean)
  language sql stable set search_path = public as $$
  with w as (
    select weight_kg from body_logs
     where user_id = p_user and weight_kg is not null
     order by day desc limit 1
  ),
  sets as (
    select case
             when e.category = 'strength' and s.weight_kg is not null and s.weight_kg > 0 then 5.0
             when e.category = 'strength' then 3.5
             when e.category in ('warmup', 'cardio') then 3.5
             when e.category = 'balance' then 2.5
             when e.category in ('mobility', 'stretch') then 2.3
             when e.category = 'pelvic_floor' then 1.8
             else 3.0
           end * case when s.rir is not null and s.rir <= 1 then 1.1 else 1.0 end as met
      from set_logs s
      join exercise_variations v on v.id = s.variation_id
      join exercises e on e.id = v.exercise_id
     where s.workout_id = p_workout
  )
  select case when (select count(*) from sets) = 0 or coalesce(p_minutes, 0) <= 0 then null
              else round((select avg(met) from sets) * coalesce((select weight_kg from w), 90) * p_minutes / 60.0)::int
         end,
         exists (select 1 from w);
$$;

create or replace function private.set_workout_kcal()
  returns trigger language plpgsql set search_path = public as $$
declare v record;
begin
  if new.finished_at is not null and (old.finished_at is null or new.minutes is distinct from old.minutes) then
    select * into v from private.estimate_workout_kcal(new.id, new.user_id, new.minutes);
    new.calories_kcal := v.kcal;
    new.calories_weight_known := v.weight_known;
  end if;
  return new;
end $$;

create trigger workout_logs_kcal
  before update of finished_at, minutes on workout_logs
  for each row execute function private.set_workout_kcal();

-- Fill in workouts already finished.
update workout_logs wl
   set calories_kcal = (select e.kcal from private.estimate_workout_kcal(wl.id, wl.user_id, wl.minutes) e),
       calories_weight_known = (select e.weight_known from private.estimate_workout_kcal(wl.id, wl.user_id, wl.minutes) e)
 where wl.finished_at is not null and wl.calories_kcal is null;
