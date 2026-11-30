-- gymverse_parity
-- Migration 5: gymverse_parity
-- Adds the data Midstride needs to match Gymverse's features. Additive only: no drops.

-- ---------- Types ----------
create type exercise_category as enum ('strength', 'warmup', 'mobility', 'stretch', 'cardio', 'balance', 'pelvic_floor');
create type fitness_goal      as enum ('get_stronger', 'tone_up', 'lose_fat_keep_muscle', 'maintain', 'move_without_pain');
create type experience_level  as enum ('new', 'some', 'experienced');
create type training_split    as enum ('full_body', 'upper_lower', 'push_pull_legs');
create type workout_status    as enum ('scheduled', 'done', 'skipped', 'moved');
create type pr_kind           as enum ('max_weight', 'max_reps', 'est_1rm', 'max_volume');
create type exercise_pref_kind as enum ('favorite', 'excluded');
create type photo_pose        as enum ('front', 'side', 'back');

-- ---------- Profile: onboarding answers ----------
alter table profiles
  add column goal                fitness_goal not null default 'get_stronger',
  add column experience          experience_level not null default 'new',
  add column days_per_week       smallint not null default 3 check (days_per_week between 1 and 7),
  add column focus_muscles       text[] not null default '{}',
  add column excluded_muscles    text[] not null default '{}',
  add column leaderboard_opt_in  boolean not null default false;

-- ---------- Exercise library: filters + instructions ----------
alter table exercises
  add column category      exercise_category not null default 'strength',
  add column equipment     text[] not null default '{}',   -- e.g. {dumbbells}; empty = bodyweight
  add column instructions  text[] not null default '{}',   -- step-by-step setup and form cues
  add column unilateral    boolean not null default false;
create index exercises_category on exercises (category);
create index exercises_equipment on exercises using gin (equipment);
create index exercises_muscles on exercises using gin (muscle_groups);

-- ---------- Saved gym profiles (fixes a Gymverse gap) ----------
create table gym_profiles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),   -- Home, Gym, Travel
  equipment   text[] not null default '{}',
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (id, user_id)
);
create index gym_profiles_user on gym_profiles (user_id);
create unique index gym_profiles_one_default on gym_profiles (user_id) where is_default;

-- ---------- Favorite / excluded exercises ----------
create table exercise_prefs (
  user_id      uuid not null references profiles on delete cascade,
  exercise_id  uuid not null references exercises on delete cascade,
  pref         exercise_pref_kind not null,
  primary key (user_id, exercise_id)
);
create index exercise_prefs_exercise on exercise_prefs (exercise_id);

-- ---------- Multi-week plan instance ----------
create table user_plans (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references profiles on delete cascade,
  program_id      uuid references programs,                 -- template it was built from
  gym_profile_id  uuid,
  split           training_split not null,
  days_per_week   smallint not null check (days_per_week between 1 and 7),
  minutes         smallint not null check (minutes in (10, 20, 30, 45, 60)),
  weeks           smallint not null check (weeks between 1 and 16),
  deload_week     smallint,                                 -- e.g. 5 = lighter week 5
  starts_on       date not null,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (id, user_id),
  foreign key (gym_profile_id, user_id) references gym_profiles (id, user_id) on delete set null (gym_profile_id)
);
create index user_plans_user on user_plans (user_id);
create index user_plans_program on user_plans (program_id);
create index user_plans_gym on user_plans (gym_profile_id, user_id);
create unique index user_plans_one_active on user_plans (user_id) where is_active;

-- ---------- Scheduled workouts (calendar + re-sequencing) ----------
create table planned_workouts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles on delete cascade,
  plan_id       uuid not null,
  week          smallint not null,
  sequence      smallint not null,           -- order within the plan; re-sequenced when missed
  scheduled_on  date not null,
  title         text not null,               -- e.g. 'Lower body + balance'
  focus         text not null,
  is_deload     boolean not null default false,
  status        workout_status not null default 'scheduled',
  unique (id, user_id),
  unique (plan_id, sequence),
  foreign key (plan_id, user_id) references user_plans (id, user_id) on delete cascade
);
create index planned_workouts_user_day on planned_workouts (user_id, scheduled_on);
create index planned_workouts_plan_user on planned_workouts (plan_id, user_id);

create table planned_exercises (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references profiles on delete cascade,
  planned_workout_id  uuid not null,
  position            smallint not null,
  variation_id        uuid not null references exercise_variations,
  sets                smallint not null check (sets between 1 and 10),
  reps_min            smallint not null,
  reps_max            smallint not null,
  target_rir          smallint not null default 2 check (target_rir between 0 and 5),  -- reps in reserve
  target_weight_kg    numeric(5, 1),
  rest_seconds        smallint not null default 90,
  unique (planned_workout_id, position),
  check (reps_max >= reps_min),
  foreign key (planned_workout_id, user_id) references planned_workouts (id, user_id) on delete cascade
);
create index planned_exercises_workout_user on planned_exercises (planned_workout_id, user_id);
create index planned_exercises_user on planned_exercises (user_id);
create index planned_exercises_variation on planned_exercises (variation_id);

-- ---------- Link logs to the plan; richer set data ----------
alter table workout_logs
  add column planned_workout_id  uuid,
  add column total_volume_kg     numeric(8, 1),
  add constraint workout_logs_planned_fk
    foreign key (planned_workout_id, user_id) references planned_workouts (id, user_id) on delete set null (planned_workout_id);
create index workout_logs_planned on workout_logs (planned_workout_id, user_id);

alter table set_logs
  add column rir          smallint check (rir between 0 and 10),
  add column is_warmup    boolean not null default false,
  add column logged_at    timestamptz not null default now(),
  add constraint set_logs_id_user unique (id, user_id);

-- ---------- Auto weight optimization state, one row per member per exercise version ----------
create table exercise_progress (
  user_id            uuid not null references profiles on delete cascade,
  variation_id       uuid not null references exercise_variations on delete cascade,
  working_weight_kg  numeric(5, 1),
  working_reps       smallint,
  est_1rm_kg         numeric(5, 1),
  last_rir           smallint,
  stall_count        smallint not null default 0,   -- sessions without progress; triggers a lighter target
  updated_at         timestamptz not null default now(),
  primary key (user_id, variation_id)
);
create index exercise_progress_variation on exercise_progress (variation_id);

-- ---------- Personal records ----------
create table personal_records (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles on delete cascade,
  variation_id  uuid not null references exercise_variations on delete cascade,
  kind          pr_kind not null,
  value         numeric(8, 1) not null,
  set_log_id    uuid,
  achieved_at   timestamptz not null default now(),
  foreign key (set_log_id, user_id) references set_logs (id, user_id) on delete set null (set_log_id)
);
create index personal_records_user_variation on personal_records (user_id, variation_id, kind);
create index personal_records_variation on personal_records (variation_id);
create index personal_records_set on personal_records (set_log_id, user_id);

-- ---------- Body measurements: seven areas + body fat ----------
alter table body_logs
  add column chest_cm      numeric(5, 1),
  add column hips_cm       numeric(5, 1),
  add column arm_cm        numeric(5, 1),
  add column thigh_cm      numeric(5, 1),
  add column calf_cm       numeric(5, 1),
  add column neck_cm       numeric(5, 1),
  add column body_fat_pct  numeric(4, 1) check (body_fat_pct between 3 and 70);

-- ---------- Progress photos (files live in the private 'progress-photos' storage bucket) ----------
create table progress_photos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles on delete cascade,
  taken_on      date not null default current_date,
  pose          photo_pose not null,
  storage_path  text not null unique,   -- '<user_id>/<file>.jpg'
  check (storage_path like user_id::text || '/%')
);
create index progress_photos_user_day on progress_photos (user_id, taken_on);

-- ---------- Achievements ----------
create table achievements (
  code         text primary key,
  name         text not null,
  description  text not null,
  icon         text
);

create table user_achievements (
  user_id    uuid not null references profiles on delete cascade,
  code       text not null references achievements on delete cascade,
  earned_at  timestamptz not null default now(),
  primary key (user_id, code)
);
create index user_achievements_code on user_achievements (code);

insert into achievements (code, name, description) values
  ('first_workout',    'First step',        'Finished your first workout'),
  ('week_target',      'Kept my word',      'Hit your weekly target'),
  ('four_weeks',       'Four strong weeks', 'Hit your weekly target 4 weeks in a row'),
  ('first_pr',         'New personal best', 'Set your first personal record'),
  ('adapted_day',      'Showed up anyway',  'Did an adapted session on a low-energy day'),
  ('ten_workouts',     'Ten down',          'Finished 10 workouts'),
  ('fifty_workouts',   'Fifty strong',      'Finished 50 workouts'),
  ('protein_week',     'Fed the muscle',    'Hit your protein target 5 days in one week'),
  ('cohort_hello',     'Said hello',        'Posted in your cohort for the first time'),
  ('shift_survivor',   'Shift survivor',    'Trained in a week with 3 or more night shifts');

-- ---------- Workout reminders ----------
create table reminders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles on delete cascade,
  weekday     smallint check (weekday between 0 and 6),   -- null = every day
  local_time  time not null,
  timezone    text not null default 'America/Toronto',
  enabled     boolean not null default true
);
create index reminders_user on reminders (user_id);

-- ---------- Row Level Security ----------
do $$
declare t text;
begin
  foreach t in array array['gym_profiles', 'exercise_prefs', 'user_plans', 'planned_workouts',
                           'planned_exercises', 'exercise_progress', 'personal_records',
                           'progress_photos', 'reminders'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_rows on %I for all
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Achievements catalog: readable by members, written by staff only
alter table achievements enable row level security;
create policy read_achievements on achievements for select to authenticated using (true);

-- Earned badges: members read their own; the server awards them (no member writes)
alter table user_achievements enable row level security;
create policy read_own_achievements on user_achievements for select using (user_id = (select auth.uid()));
