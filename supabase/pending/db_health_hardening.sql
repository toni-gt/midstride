-- Migration 11: db_health_hardening
-- Fixes from the full database health check (Nov 30, 2026).

-- 1. Members can read and edit their profile, but not delete it (account deletion goes through Supabase Auth)
drop policy own_profile on profiles;
create policy read_own_profile on profiles for select using (id = (select auth.uid()));
create policy update_own_profile on profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- 2. A finished workout stays finished (stops progression being counted twice)
create function private.lock_finished_workout() returns trigger
  language plpgsql set search_path = public as $$
begin
  if old.finished_at is not null and new.finished_at is distinct from old.finished_at then
    raise exception 'A finished workout cannot be reopened';
  end if;
  return new;
end $$;
revoke all on function private.lock_finished_workout() from public, anon, authenticated;
create trigger lock_finished_workout before update on workout_logs
  for each row execute function private.lock_finished_workout();

-- 3. Logged-out visitors get no table access at all (Row Level Security already returned nothing; this is a second lock)
revoke all on all tables in schema public from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;

-- 4. Sensible limits so typos can't save impossible values
alter table set_logs
  add constraint set_logs_reps_range check (reps between 0 and 500),
  add constraint set_logs_weight_range check (weight_kg between 0 and 500),
  add constraint set_logs_set_no_range check (set_no between 1 and 50);
alter table workout_logs
  add constraint workout_logs_minutes_range check (minutes between 0 and 600),
  add constraint workout_logs_volume_range check (total_volume_kg >= 0);
alter table planned_exercises
  add constraint planned_exercises_weight_range check (target_weight_kg between 0 and 500),
  add constraint planned_exercises_reps_range check (reps_min between 1 and 600);
alter table exercise_progress
  add constraint exercise_progress_weight_range check (working_weight_kg between 0 and 500);
alter table personal_records
  add constraint personal_records_value_range check (value >= 0);
alter table body_logs
  add constraint body_logs_weight_range check (weight_kg between 25 and 350),
  add constraint body_logs_measure_range check (
    coalesce(waist_cm, 50) between 20 and 250 and coalesce(chest_cm, 50) between 20 and 250 and
    coalesce(hips_cm, 50) between 20 and 250 and coalesce(arm_cm, 30) between 10 and 100 and
    coalesce(thigh_cm, 50) between 15 and 150 and coalesce(calf_cm, 35) between 10 and 100 and
    coalesce(neck_cm, 35) between 15 and 80);
alter table shifts
  add constraint shifts_max_length check (ends_at - starts_at <= interval '36 hours');
alter table profiles
  add constraint profiles_display_name_length check (char_length(display_name) <= 60),
  add constraint profiles_protein_range check (protein_target_g between 20 and 300);
