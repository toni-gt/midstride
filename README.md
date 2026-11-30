# Midstride

Strength app for women 45–65 in Canada and the US: menopause-aware strength training with GLP-1 muscle protection, shift-aware scheduling, and seated / size-inclusive options. Expo (React Native) + Supabase.

## Status

| Step | What | State |
| --- | --- | --- |
| 1 | Database for Gymverse-level features | Live |
| 2 | Plan + progression engine | Live |
| — | Database health check + fixes | Live; all checks pass |
| 3 | Expo app: onboarding, account, plan summary, paywall | In review |
| 3b | Gymverse-style shell: Workout, Exercises, Library, Progress, Settings tabs | In review |
| 4 | Guided workout player, single workouts, custom workouts | In review |
| 5 | Progress depth: strength history, records, workout log, waist, private photos | In review |
| 6 | Subscriptions (RevenueCat) and content | Next |

Supabase project: **Midstride** (`gmqvntmhabvxouijcpby`), region Canada (Central).

## Run the app on your phone

1. Install **Expo Go** from the App Store or Google Play (it must support Expo SDK 58).
2. On your computer, in this folder:

```bash
cp .env.example .env
npm install
npx expo start
```

3. Scan the QR code with your phone's camera (iPhone) or with Expo Go (Android).

Other commands: `npm run typecheck`, `npm run lint`, `npm run test:db` (database suites, needs PostgreSQL 15+).

## Repository layout

```
src/
  app/          Screens (Expo Router): welcome, onboarding/[step], create-account, check-email,
                sign-in, building, your-plan, paywall, plan-overview, exercise/[id], program/[id]
    (tabs)/     workout, exercises, library, progress, settings (floating pill tab bar)
    session/    check-in, player (guided workout), finish
    custom/     [id] custom workout builder
    history/    workouts, workout/[id], exercise/[id] (trend, records, sessions)
    photos      private progress photos: add, timeline, compare, delete
  components/   Shared UI (buttons, chips, toggles, cards), tab bar, body map, gradient art
  onboarding/   Questions, on-device answer storage, answers -> profile mapping
  workout/      Session engine: loaders for plan / single / custom, logging, swaps, resumable session store
  lib/          Supabase client, auth, plan, profile, exercise library, programs, progress loaders
  theme/        Light pink / salmon colours, type sizes, spacing
supabase/
  migrations/   SQL applied to the live database, named <version>_<name>.sql (matches Supabase history)
  pending/      Tested migrations not yet applied to the live database (empty)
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
  - `build_single_workout(focus, minutes)` — one-off session (full body, upper, lower, core & balance, gentle)
  - `suggested_weights(variation_ids)` — starting weights for custom workouts
- Starter library: 48 exercises × easier / standard / harder versions.

## Running the tests locally

Needs PostgreSQL 15+ (`initdb`, `pg_ctl`, `psql` on your PATH):

```bash
supabase/tests/run_local_tests.sh
```

It builds the whole schema in a throwaway database (skipping the storage bucket, which only exists on Supabase) and runs the engine, time-zone and health suites.
