#!/usr/bin/env bash
# Disposable-database rehearsal of the production migration procedure. LOCAL D1 ONLY (.wrangler state), never --remote.
# Recreates the production shape (0000-0002 applied by hand, no d1_migrations journal, 12 leads), then runs the runbook steps.
set -euo pipefail
export WRANGLER_SEND_METRICS=false CI=1 WRANGLER_HIDE_BANNER=true
W="npx --no-install wrangler"
STATE="$(mktemp -d)"; trap 'rm -rf "$STATE"' EXIT
x() { $W d1 execute DB --local --persist-to "$STATE" "$@" --json 2>/dev/null; }
val() { x --command "$1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s)[0].results;console.log(JSON.stringify(r))})'; }
echo "wrangler: $($W --version 2>/dev/null | tail -1)"
for m in 0000_vows 0001_planning 0002_consultations; do x --file "drizzle/$m.sql" >/dev/null; done
for i in $(seq 1 12); do x --command "INSERT INTO vows_leads (id,created,payload,status,fingerprint) VALUES ('$(node -e 'console.log(crypto.randomUUID())')', $(( $(date +%s) * 1000 - i * 86400000 )), '{\"name\":\"Synthetic $i\"}', 'New', 'fp$i')" >/dev/null; done
BEFORE="$(val 'SELECT id,created,payload,status,notes,followup,fingerprint FROM vows_leads ORDER BY id')"
echo "leads before: $(val 'SELECT count(*) AS n FROM vows_leads')"
echo "== migrations list BEFORE baseline (shows why apply must not be run yet):"
$W d1 migrations list DB --local --persist-to "$STATE" 2>&1 | grep -E '\.sql' | tr -d '│ ' | sed 's/^/  pending: /'
x --file deploy/d1-migrations-baseline.sql >/dev/null
echo "== migrations list AFTER baseline:"
PENDING="$($W d1 migrations list DB --local --persist-to "$STATE" 2>&1 | grep -E '\.sql' | tr -d '│ ' | tr '\n' ',' | sed 's/,$//')"; echo "$PENDING" | sed 's/^/  pending: /'
[ "$PENDING" = "0003_enquiry_notifications.sql,0004_duplicate_enquiry_prevention.sql" ] || { echo "FAIL: expected 0003 and 0004 pending, got $PENDING"; exit 1; }
x --file deploy/d1-migrations-baseline.sql >/dev/null   # re-running the baseline is harmless
$W d1 migrations apply DB --local --persist-to "$STATE" 2>&1 | grep -E '0003|0004|commands executed' | tr -s ' '
$W d1 migrations apply DB --local --persist-to "$STATE" 2>&1 | grep -E 'No migrations to apply' | tr -s ' '
AFTER="$(val 'SELECT id,created,payload,status,notes,followup,fingerprint FROM vows_leads ORDER BY id')"
[ "$BEFORE" = "$AFTER" ] && echo "12 leads byte-identical before/after: yes" || { echo "FAIL: leads changed"; exit 1; }
echo "journal: $(val 'SELECT name FROM d1_migrations ORDER BY id')"
echo "tables: $(val "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'vows_%' ORDER BY name")"
echo "notify meta: $(val 'SELECT key,value>0 AS positive FROM vows_notify_meta ORDER BY key')"
echo "notifications: $(val 'SELECT count(*) AS n FROM vows_notifications')"
ELIG="$(val "SELECT count(*) AS n FROM vows_leads WHERE created >= (SELECT value FROM vows_notify_meta WHERE key='enabled_from')")"
echo "leads eligible for alerts (must be 0): $ELIG"; [ "$ELIG" = '[{"n":0}]' ] || { echo "FAIL"; exit 1; }
echo "MIGRATION BASELINE REHEARSAL PASSED"
