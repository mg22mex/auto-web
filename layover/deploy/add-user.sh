#!/usr/bin/env bash
# add-user.sh <name>            create the login, or give it a new random password (shown once)
# add-user.sh --remove <name>   delete the login
set -euo pipefail
umask 077
F=/etc/nginx/autosell-layover.htpasswd
QUITAR=0; [ "${1:-}" = --remove ] && { QUITAR=1; shift; }
N=${1:-}
[[ "$N" =~ ^[a-z0-9._-]{2,40}$ ]] || { echo "Usage: add-user.sh [--remove] <name>  (a-z 0-9 . _ -)" >&2; exit 1; }
T=$(mktemp /etc/nginx/.layover-htpasswd.XXXXXX); trap 'rm -f "$T"' EXIT
[ -f "$F" ] && awk -F: -v n="$N" '$1!=n' "$F" > "$T"
if [ $QUITAR = 0 ]; then
  P=$(openssl rand -hex 10)
  printf '%s:%s\n' "$N" "$(printf '%s' "$P" | openssl passwd -6 -stdin)" >> "$T"
fi
chown root:www-data "$T"; chmod 640 "$T"; mv "$T" "$F"
if [ $QUITAR = 0 ]; then printf 'user: %s\npassword: %s\n' "$N" "$P"; else echo "removed: $N"; fi
