#!/usr/bin/env bash
# Rebuilds the Allbody database in a throwaway local Postgres (15+) and runs the test suites.
# Usage: supabase/tests/run_local_tests.sh            (needs initdb, pg_ctl and psql on PATH)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"; PORT=55432
initdb -D "$TMP/data" -A trust >/dev/null
pg_ctl -D "$TMP/data" -o "-k $TMP -p $PORT" -l "$TMP/log" start >/dev/null
trap 'pg_ctl -D "$TMP/data" stop -m fast >/dev/null; rm -rf "$TMP"' EXIT
PSQL="psql -h $TMP -p $PORT -U $(whoami) -d postgres -v ON_ERROR_STOP=1 -q"
$PSQL -f "$ROOT/supabase/tests/00_local_auth_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  # Storage buckets only exist on Supabase; skip that migration locally.
  [[ "$f" == *_bucket.sql ]] && continue
  $PSQL -f "$f"
done
for f in "$ROOT"/supabase/pending/*.sql; do [ -e "$f" ] && $PSQL -f "$f"; done
$PSQL -f "$ROOT/supabase/tests/01_test_access.sql"
echo "Schema built. Running tests..."
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -f "$ROOT/supabase/tests/engine_test.sql" 2>&1 | grep -E "==|want|avoided|true|false|refused|badges|moved|ERROR" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -f "$ROOT/supabase/tests/timezone_test.sql" 2>&1 | grep -E "==|true|false|moved|ERROR" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/health_test.sql" 2>&1 | grep -o 'HEALTH.*' || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/load_flag_test.sql" 2>&1 | grep -o 'LOADFLAG.*' || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -f "$ROOT/supabase/tests/workout_modes_test.sql" 2>&1 | grep -E "==|true|false|want|refused|BAD|items|finish|saved|ok:|kg|ERROR|minutes" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/feedback_test.sql" 2>&1 | grep -o 'FEEDBACK.*' || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/calories_test.sql" 2>&1 | grep -o 'KCAL.*' || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/subscription_test.sql" 2>&1 | grep -o "SUBSCRIPTION.*\|ERROR.*" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/ninety_day_test.sql" 2>&1 | grep -o "NINETY.*\|MINUTES.*\|ERROR.*" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/postpartum_test.sql" 2>&1 | grep -o "POSTPARTUM.*\|ERROR.*" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/streak_test.sql" 2>&1 | grep -o "STREAK.*\|ERROR.*" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -f "$ROOT/supabase/tests/account_deletion_test.sql" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^.*NOTICE: */  /' || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/variety_test.sql" 2>&1 | grep -o "VARIETY.*\|COVERAGE.*\|ERROR.*" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -c "delete from auth.users"
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/effort_test.sql" 2>&1 | grep -o "EFFORT.*\|ERROR.*" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/engagement_test.sql" 2>&1 | grep -o "ENGAGEMENT.*\|GUARD.*\|REFERRAL.*\|ERROR.*" || true
psql -h "$TMP" -p $PORT -U "$(whoami)" -d postgres -q -f "$ROOT/supabase/tests/push_test.sql" 2>&1 | grep -o "PUSH.*\|ERROR.*" || true
