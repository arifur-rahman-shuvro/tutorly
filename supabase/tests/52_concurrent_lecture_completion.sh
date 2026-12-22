#!/usr/bin/env bash
set -euo pipefail

PGBIN="$1"
DATA="$2"
PORT="$3"
TEACHER="aaaaaaaa-0000-0000-0000-000000000001"
SESSION_11="dddddddd-0000-0000-0000-000000000101"
SESSION_12="dddddddd-0000-0000-0000-000000000102"

run_psql() {
  local sql="$1"
  if [ "$(id -u)" = "0" ]; then
    su postgres -c "$PGBIN/psql -h $DATA -p $PORT -U postgres -v ON_ERROR_STOP=1 -Atq -d tutorly_test -c \"$sql\""
  else
    "$PGBIN/psql" -h "$DATA" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -Atq -d tutorly_test -c "$sql"
  fi
}

SQL_11="select set_config('request.jwt.claim.sub', '$TEACHER', false); set role authenticated; select public.complete_batch_lecture('$SESSION_11');"
SQL_12="select set_config('request.jwt.claim.sub', '$TEACHER', false); set role authenticated; select public.complete_batch_lecture('$SESSION_12');"

run_psql "$SQL_11" > "$DATA/concurrent-11.log" 2>&1 &
PID_11=$!
run_psql "$SQL_12" > "$DATA/concurrent-12.log" 2>&1 &
PID_12=$!
wait "$PID_11"
wait "$PID_12"

RESULT="$(run_psql "reset role; select g.fee_cycle_lectures || '|' || g.fee_cycle_number || '|' || (select count(*) from public.batch_fee_cycles c where c.group_id = g.id) || '|' || (select count(*) from public.batch_lecture_completions lc join public.batch_fee_cycles c on c.id = lc.fee_cycle_id where c.group_id = g.id) || '|' || (select count(*) from public.fee_charges fc join public.batch_fee_cycles c on c.id = fc.fee_cycle_id where c.group_id = g.id) || '|' || (select count(*) from public.notifications n join public.batch_fee_cycles c on n.event_key like 'fee-cycle:' || c.id || ':%' where c.group_id = g.id and n.user_id = 'bbbbbbbb-0000-0000-0000-000000000003' and n.kind = 'fee_cycle') from public.groups g where g.id = 'cccccccc-0000-0000-0000-000000000012';" | tr -d '[:space:]')"
EXPECTED="0|2|1|12|1|1"
if [ "$RESULT" != "$EXPECTED" ]; then
  cat "$DATA/concurrent-11.log" "$DATA/concurrent-12.log"
  echo "Concurrent completion invariant failed: expected $EXPECTED, got $RESULT" >&2
  exit 1
fi

echo "-> Concurrent lecture completion: one cycle, 12 lectures, one charge, one notification"
