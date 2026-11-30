# Midstride

Strength app for women 45–65 in Canada and the US: menopause-aware strength training with GLP-1 muscle protection, shift-aware scheduling, and seated / size-inclusive options. Expo (React Native) + Supabase.

## Status

| Step | What | State |
| --- | --- | --- |
| 1 | Database for Gymverse-level features | Live |
| 2 | Plan + progression engine | Live |
| — | Database health check fixes (`supabase/pending/`) | Tested locally, waiting to apply |
| 3 | Expo app + onboarding | Next |

Supabase project: **Midstride** (`gmqvntmhabvxouijcpby`), region Canada (Central).

## Repository layout

```
supabase/
  migrations/   SQL applied to the live database, named <version>_<name>.sql (matches Supabase history)
  pending/      Tested migrations not yet applied to the live database
  tests/        Local test suites + run_local_tests.sh
tools/
  gen_library.py  Generates the starter exercise library SQL
```

## Database at a glance

- 29 tables, Row Level Security on every one; logged-out visitors get no access.
- Members only ever see and change their own data; cohort posts are visible to the cohort only.
- Engine functions the app calls (all respect member security):
  - `generate_plan(weeks)` — multi-week plan from the member's profile and gym profile
  - `finish_workout(workout_id, rating)` — RIR-based weight progression, PRs, badges
  - `adapt_today()` — adjusts today's session from the daily check-in
  - `resequence_missed()` — slides missed sessions forward
  - `swap_options(planned_exercise_id)` — alternatives for an exercise
- Starter library: 48 exercises × easier / standard / harder versions.

## Running the tests locally

Needs PostgreSQL 15+ (`initdb`, `pg_ctl`, `psql` on your PATH):

```bash
supabase/tests/run_local_tests.sh
```

It builds the whole schema in a throwaway database (skipping the storage bucket, which only exists on Supabase) and runs the engine, time-zone and health suites.
