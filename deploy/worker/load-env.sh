#!/usr/bin/env bash
# Load KEY=VALUE pairs from a worker env file without printing values.
# Usage: source deploy/worker/load-env.sh && load_worker_env [path]
#
# Search order when no path is given:
#   1. $WORKER_ENV_FILE
#   2. deploy/worker/.env.worker
#   3. $HOME/.config/autosell/worker.env
#   4. .env (local fallback; still never printed)

load_worker_env() {
  local root="${WORKER_REPO_ROOT:-}"
  if [[ -z "$root" ]]; then
    root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  fi

  local file="${1:-}"
  if [[ -z "$file" ]]; then
    if [[ -n "${WORKER_ENV_FILE:-}" ]]; then
      file="$WORKER_ENV_FILE"
    elif [[ -f "$root/deploy/worker/.env.worker" ]]; then
      file="$root/deploy/worker/.env.worker"
    elif [[ -f "${HOME}/.config/autosell/worker.env" ]]; then
      file="${HOME}/.config/autosell/worker.env"
    elif [[ -f "$root/.env" ]]; then
      file="$root/.env"
    fi
  fi

  if [[ -z "$file" || ! -f "$file" ]]; then
    echo "Worker env file not found. Set WORKER_ENV_FILE or create deploy/worker/.env.worker" >&2
    return 1
  fi

  local line key val
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line#"${line%%[![:space:]]*}"}"
    line="${line%"${line##*[![:space:]]}"}"
    [[ -z "$line" || "$line" == \#* ]] && continue
    [[ "$line" == *=* ]] || continue
    key="${line%%=*}"
    val="${line#*=}"
    key="${key%"${key##*[![:space:]]}"}"
    key="${key#"${key%%[![:space:]]*}"}"
    val="${val#"${val%%[![:space:]]*}"}"
    if [[ "$val" == \"*\" && "$val" == *\" ]]; then
      val="${val:1:${#val}-2}"
    elif [[ "$val" == \'*\' && "$val" == *\' ]]; then
      val="${val:1:${#val}-2}"
    fi
    # Existing process env wins so CI can inject overrides without echoing.
    if [[ -z "${!key+x}" ]]; then
      export "$key=$val"
    fi
  done < "$file"

  echo "Loaded worker env from ${file} (values not printed)"
}
