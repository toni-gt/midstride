# Allbody Plus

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

Supabase project: **Midstride** (the app is now called Allbody Plus) (`gmqvntmhabvxouijcpby`), region Canada (Central).

## Run the app on your phone (Expo Go)

You need a computer with **Node.js 22 LTS or newer** and **Git**, and your iPhone on the **same Wi-Fi** as the computer.

1. On the iPhone, install or update **Expo Go** from the App Store.
2. On the computer:

```bash
git clone -b app-onboarding https://github.com/toni-gt/midstride.git
cd midstride
npm install
npx expo start
```

3. Point the iPhone camera at the QR code in the terminal and tap the banner. The app opens in Expo Go.

### If Expo Go says the project is incompatible

This app uses **Expo SDK 58**. If the App Store version of Expo Go is still on an older SDK, build your own SDK 58 Expo Go with your Apple Developer account (free Expo account needed):

```bash
npx eas-cli@latest login
npx eas-cli@latest go
```

It builds Expo Go in the cloud and sends it to your TestFlight. Install it from the TestFlight app, then repeat step 3.

### Other problems

- **QR code doesn't open / keeps loading:** the phone and computer aren't reaching each other. Run `npx expo start --tunnel` instead.
- **Plan first, then a confirmed account:** new users get a guest account so they see their plan right away; saving it needs a confirmed email, and the app stays locked until then. Turn on **Authentication → Sign In / Providers → Allow anonymous sign-ins** in Supabase (without it the app falls back to account-first). Add `exp://**` and `allbody://**` under **Authentication → URL Configuration → Redirect URLs** so the confirmation link can open the app.
- **Sign-up and subscription (Apple-compliant):** her plan → paywall (14-day trial, no account needed, Restore, Terms, Privacy) → optional "Save your plan" (name + email, Skip for now) → confirm email any time → password. Guests can use the app; Settings offers saving later. In Expo Go or without a RevenueCat key, billing runs in labelled **test mode**.
- **Account deletion:** Settings → Delete account removes photo files, then the account (every table cascades). Required by Apple guideline 5.1.1(v).
- **Privacy policy:** shown in the app (`src/content/privacy.ts`, details to fill at the top). Publish the same text at a public URL and set `EXPO_PUBLIC_PRIVACY_URL`.
- **No confirmation email after creating an account:** Supabase's built-in email only sends to members of the Supabase organization, about 2 an hour. While testing, sign up with the email you use for Supabase,. For real users, add a custom SMTP provider (Resend, Postmark, Brevo) under **Authentication → Emails → SMTP Settings**.
- **The confirmation link opens an error page:** that's fine. The account is confirmed; go back to the app and sign in.
- **Camera, haptics and keeping the screen awake** only work on the phone, not in the web preview.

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

## Android development build

Needed for real RevenueCat (Test Store) purchases; Expo Go only shows the in-app test sheet.

```
npm install --global eas-cli
eas login
eas init
eas build --platform android --profile development
```

Install the .apk on the phone from the QR code on the build page, then run `npx expo start --tunnel` and open the project from the Allbody Plus app (not Expo Go).
