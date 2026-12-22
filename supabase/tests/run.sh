#!/usr/bin/env bash
# Spins up a throwaway local Postgres, applies the migrations on top of a Supabase-like bootstrap,
# and runs the SQL test suite. Needs Postgres server binaries (set PGBIN if they are not on PATH).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DATA="$(mktemp -d)"
PORT="${PGTEST_PORT:-54399}"
RUNAS=""

if [ "$(id -u)" = "0" ]; then
  chown postgres "$DATA"
  chmod 755 "$HERE" "$HERE/../migrations" 2>/dev/null || true
  RUNAS="su postgres -c"
fi

run() { if [ -n "$RUNAS" ]; then $RUNAS "$*"; else bash -c "$*"; fi; }

cleanup() { run "$PGBIN/pg_ctl -D $DATA -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT

run "$PGBIN/initdb -D $DATA -A trust -U postgres" >/dev/null
run "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k $DATA -c listen_addresses=' -w start" >/dev/null

PSQL="$PGBIN/psql -h $DATA -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
run "$PGBIN/createdb -h $DATA -p $PORT -U postgres tutorly_test"

apply() { echo "-> $1"; run "$PSQL -d tutorly_test -f $1"; }

apply "$HERE/00_bootstrap.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do apply "$f"; done
for f in "$HERE"/[1-9]*.sql; do apply "$f"; done
bash "$HERE/52_concurrent_lecture_completion.sh" "$PGBIN" "$DATA" "$PORT"
echo "ALL DATABASE TESTS PASSED"
