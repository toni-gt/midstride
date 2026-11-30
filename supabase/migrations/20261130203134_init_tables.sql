-- init_tables
-- ---------- Types ----------
create type life_stage     as enum ('pre', 'peri', 'post', 'unsure');
create type schedule_type  as enum ('standard', 'rotating', 'nights', 'on_call');
create type shift_kind     as enum ('day', 'evening', 'night', 'on_call');
create type variation_kind as enum ('standard', 'seated', 'standing', 'low_impact', 'harder');
create type session_rating as enum ('too_easy', 'just_right', 'too_hard');
create type plan_tier      as enum ('free', 'premium', 'premium_coach');

-- ---------- Member ----------
create table profiles (
  id                 uuid primary key references auth.users on delete cascade,
  display_name       text,
  birth_year         int check (birth_year between 1940 and 2008),
  country            text check (country in ('CA', 'US')),
  life_stage         life_stage not null default 'unsure',
  on_glp1            boolean not null default false,
  glp1_dose_weekday  smallint check (glp1_dose_weekday between 0 and 6),  -- 0 = Sunday; no drug name or dose stored
  mobility_limits    text[] not null default '{}',   -- e.g. {knee, shoulder, back, no_floor}
  schedule_type      schedule_type not null default 'standard',
  equipment          text[] not null default '{}',   -- e.g. {dumbbells, bands, chair}
  weekly_target      smallint not null default 3 check (weekly_target between 1 and 7),
  minutes_pref       smallint not null default 20 check (minutes_pref in (10, 20, 30)),
  protein_target_g   smallint,
  units              text not null default 'metric' check (units in ('metric', 'imperial')),
  screening_flagged  boolean not null default false,
  created_at         timestamptz not null default now()
);

create table shifts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles on delete cascade,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  kind       shift_kind not null,
  check (ends_at > starts_at)
);
create index shifts_user_time on shifts (user_id, starts_at);

create table checkins (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references profiles on delete cascade,
  day       date not null default current_date,
  energy    smallint check (energy between 1 and 5),
  sleep     smallint check (sleep between 1 and 5),
  symptoms  text[] not null default '{}',   -- hot_flash, joint_pain, nausea, brain_fog
  unique (user_id, day)
);

create table subscriptions (
  user_id         uuid primary key references profiles on delete cascade,
  plan            plan_tier not null default 'free',
  status          text not null default 'active',   -- active, trialing, cancelled, expired
  renews_at       timestamptz,
  rc_customer_id  text unique                       -- RevenueCat customer id
);

-- ---------- Content library (shared, read-only for members) ----------
create table exercises (
  id             uuid primary key default gen_random_uuid(),
  name           text not null unique,
  muscle_groups  text[] not null,
  loads_joints   text[] not null default '{}',   -- matched against profiles.mobility_limits
  is_floor       boolean not null default false,
  impact_level   smallint not null default 0 check (impact_level between 0 and 3)
);

create table exercise_variations (
  id           uuid primary key default gen_random_uuid(),
  exercise_id  uuid not null references exercises on delete cascade,
  kind         variation_kind not null,
  level        smallint not null check (level between 1 and 5),
  video_id     text,      -- Mux / Cloudflare Stream asset id
  cue          text,      -- one plain-language coaching line
  unique (exercise_id, kind, level)
);

create table programs (
  id     uuid primary key default gen_random_uuid(),
  name   text not null,
  goal   text not null,   -- strength, bone, glp1_muscle, pelvic_floor
  weeks  smallint not null,
  level  smallint not null check (level between 1 and 5)
);

create table program_sessions (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references programs on delete cascade,
  week        smallint not null,
  day_index   smallint not null,
  minutes     smallint not null check (minutes in (10, 20, 30)),
  focus       text not null,   -- lower, upper, full, balance, recovery
  unique (program_id, week, day_index, minutes)
);

create table session_exercises (
  session_id   uuid not null references program_sessions on delete cascade,
  position     smallint not null,
  exercise_id  uuid not null references exercises,
  sets         smallint not null,
  reps         text not null,   -- '8-10' or '30s'
  primary key (session_id, position)
);

-- ---------- Activity ----------
create table workout_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles on delete cascade,
  session_id  uuid references program_sessions,
  started_at  timestamptz not null default now(),
  minutes     smallint,
  adapted     boolean not null default false,   -- true when the check-in triggered the easier version
  rating      session_rating,
  unique (id, user_id)   -- lets set_logs prove the workout belongs to the same member
);
create index workout_logs_user_time on workout_logs (user_id, started_at desc);

create table set_logs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles on delete cascade,
  workout_id    uuid not null,
  variation_id  uuid not null references exercise_variations,
  set_no        smallint not null,
  reps          smallint,
  weight_kg     numeric(5, 1),
  -- composite key: a set can only attach to the member's OWN workout
  foreign key (workout_id, user_id) references workout_logs (id, user_id) on delete cascade
);
create index set_logs_workout on set_logs (workout_id);

create table protein_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles on delete cascade,
  day        date not null default current_date,
  grams      smallint not null check (grams between 0 and 300),
  logged_at  timestamptz not null default now()
);
create index protein_logs_user_day on protein_logs (user_id, day);

create table dose_logs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references profiles on delete cascade,
  day           date not null,
  taken         boolean not null default true,
  side_effects  text[] not null default '{}',   -- nausea, fatigue, low_appetite
  unique (user_id, day)
);

create table body_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles on delete cascade,
  day        date not null default current_date,
  weight_kg  numeric(5, 1),
  waist_cm   numeric(5, 1),
  unique (user_id, day)
);

-- ---------- Community ----------
create table cohorts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  life_stage  life_stage,
  starts_on   date not null,
  max_size    smallint not null default 12
);

create table cohort_members (
  cohort_id  uuid not null references cohorts on delete cascade,
  user_id    uuid not null references profiles on delete cascade,
  joined_at  timestamptz not null default now(),
  role       text not null default 'member' check (role in ('member', 'host')),
  primary key (cohort_id, user_id),
  unique (user_id)   -- one cohort at a time
);

create table cohort_posts (
  id          uuid primary key default gen_random_uuid(),
  cohort_id   uuid not null references cohorts on delete cascade,
  author_id   uuid not null references profiles on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index cohort_posts_feed on cohort_posts (cohort_id, created_at desc);

