-- harden_functions_and_indexes
-- ---------- Migration 4: harden_functions_and_indexes ----------
-- Move SECURITY DEFINER helpers out of the API-exposed public schema
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.my_cohort_ids() set schema private;
alter function private.my_cohort_ids() set search_path = public;
revoke all on function private.my_cohort_ids() from public, anon;
grant execute on function private.my_cohort_ids() to authenticated;

alter function public.handle_new_user() set schema private;
revoke all on function private.handle_new_user() from public, anon, authenticated;

-- Cover every foreign key with an index
drop index if exists set_logs_workout;
create index set_logs_workout_user on set_logs (workout_id, user_id);
create index set_logs_user on set_logs (user_id);
create index set_logs_variation on set_logs (variation_id);
create index session_exercises_exercise on session_exercises (exercise_id);
create index workout_logs_session on workout_logs (session_id);
create index cohort_posts_author on cohort_posts (author_id);
