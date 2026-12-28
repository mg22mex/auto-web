#!/usr/bin/env bash
# Idempotent Blackbox → data/vehicles.json sync for the allowlisted worker.
#
# Default path: live MariaDB via `npm run sync:inventory`.
# Fallbacks (no live DB / blocked Remote MySQL):
#   bash deploy/worker/sync-snapshot.sh --from-sql /path/to/dump.sql
#   bash deploy/worker/sync-snapshot.sh --from-json ./exports/blackbox-raw.json
#   npm run sync:inventory -- --from-sql /path/to/dump.sql
#   node scripts/sync-blackbox.mjs --from-json ./exports/blackbox-raw.json
#
# Live DB mode:
#   1. Load DB_* from the worker env file (never printed)
#   2. nc -vz "$DB_HOST" "${DB_PORT:-3306}"
#   3. npm run sync:inventory
#   4. Validate data/vehicles.json (non-empty JSON + sane vehicle count)
#
# Exit non-zero on any failure. Safe to re-run; ETL writes atomically.

set -euo pipefail
set +x

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

# shellcheck source=deploy/worker/load-env.sh
source "$ROOT/deploy/worker/load-env.sh"

FROM_SQL=""
FROM_JSON=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --from-sql)
      FROM_SQL="${2:-}"
      shift 2
      ;;
    --from-json)
      FROM_JSON="${2:-}"
      shift 2
      ;;
    --help|-h)
      sed -n '2,16p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

if [[ -n "$FROM_SQL" && -n "$FROM_JSON" ]]; then
  echo "Use only one of --from-sql or --from-json" >&2
  exit 2
fi

LIVE_DB=1
if [[ -n "$FROM_SQL" || -n "$FROM_JSON" ]]; then
  LIVE_DB=0
else
  load_worker_env
fi

if [[ "$LIVE_DB" -eq 1 ]]; then
  : "${DB_HOST:?DB_HOST is required for live sync}"
  : "${DB_USER:?DB_USER is required for live sync}"
  : "${DB_NAME:?DB_NAME is required for live sync}"
  DB_PORT="${DB_PORT:-3306}"

  if ! command -v nc >/dev/null 2>&1; then
    echo "nc is required for the MySQL reachability check (install netcat)" >&2
    exit 1
  fi

  echo "Checking MySQL reachability on ${DB_HOST}:${DB_PORT}"
  # User-specified probe. Do not echo credentials.
  nc -vz "$DB_HOST" "${DB_PORT:-3306}"
fi

if [[ ! -d "$ROOT/node_modules/mysql2" && "$LIVE_DB" -eq 1 ]]; then
  echo "mysql2 is missing. Run npm ci on the worker before syncing." >&2
  exit 1
fi

if [[ -n "$FROM_SQL" ]]; then
  echo "Running offline SQL-dump sync"
  node scripts/sync-blackbox.mjs --from-sql "$FROM_SQL"
elif [[ -n "$FROM_JSON" ]]; then
  echo "Running offline JSON-export sync"
  node scripts/sync-blackbox.mjs --from-json "$FROM_JSON"
else
  echo "Running live inventory sync"
  npm run sync:inventory
fi

node "$ROOT/deploy/worker/validate-snapshot.mjs" "$ROOT/data/vehicles.json"
echo "sync-snapshot complete"
