#!/usr/bin/env bash
# Idempotent. Run as root on the droplet from /opt/autosell-layover. Prints no secrets.
set -euo pipefail
umask 077
APP=/opt/autosell-layover
WEB=/var/www/autosell-layover
ENV_FILE=/etc/autosell/layover.env
HTPASSWD=/etc/nginx/autosell-layover.htpasswd
SITE=/etc/nginx/sites-available/autosell-layover
cd "$APP"
[ "$(id -u)" = 0 ] || { echo "Run as root"; exit 1; }
[ -f dist/index.html ] || { echo "dist/ is missing: run 'npm run build' before uploading"; exit 1; }

echo "== MariaDB (loopback only)"
if ! command -v mariadbd >/dev/null; then
  # NEEDRESTART_MODE=l: list only, so apt does not restart autosell-web.
  export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l
  apt-get update -qq
  apt-get install -y -qq --no-install-recommends mariadb-server >/dev/null
fi
CNF=/etc/mysql/mariadb.conf.d/90-autosell-layover.cnf
if ! cmp -s deploy/mariadb.cnf "$CNF"; then install -m 644 deploy/mariadb.cnf "$CNF"; systemctl restart mariadb; fi
systemctl enable -q --now mariadb

echo "== Service user and env"
id autosell-layover >/dev/null 2>&1 || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin autosell-layover
if [ ! -f "$ENV_FILE" ]; then
  sed "s/^DB_PASSWORD=$/DB_PASSWORD=$(openssl rand -hex 24)/" deploy/layover.env.example > "$ENV_FILE.tmp"
  mv "$ENV_FILE.tmp" "$ENV_FILE"
fi
chmod 600 "$ENV_FILE"

echo "== Database"
DB_PW=$(sed -n 's/^DB_PASSWORD=//p' "$ENV_FILE")
[[ "$DB_PW" =~ ^[A-Za-z0-9]{24,}$ ]] || { echo "DB_PASSWORD in $ENV_FILE must be 24+ letters/digits"; exit 1; }
mariadb <<SQL
CREATE DATABASE IF NOT EXISTS autosell_layover CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'autosell_layover'@'127.0.0.1';
ALTER USER 'autosell_layover'@'127.0.0.1' IDENTIFIED BY '$DB_PW';
SQL
unset DB_PW
mariadb autosell_layover < sql/001_init.sql
mariadb <<'SQL'
GRANT SELECT, UPDATE ON autosell_layover.layover_state TO 'autosell_layover'@'127.0.0.1';
GRANT SELECT, UPDATE ON autosell_layover.folios TO 'autosell_layover'@'127.0.0.1';
GRANT SELECT, INSERT ON autosell_layover.audit_log TO 'autosell_layover'@'127.0.0.1';
SQL

echo "== API"
npm ci --omit=dev --no-audit --no-fund --silent
chown -R root:root "$APP"
chmod -R u=rwX,go=rX "$APP"
install -m 644 deploy/autosell-layover.service /etc/systemd/system/autosell-layover.service
systemctl daemon-reload
systemctl enable -q autosell-layover
systemctl restart autosell-layover
for i in $(seq 1 20); do curl -fsS -o /dev/null http://127.0.0.1:3020/api/health 2>/dev/null && break; [ "$i" = 20 ] && { journalctl -u autosell-layover -n 20 --no-pager; exit 1; }; sleep 0.5; done

echo "== Page"
install -d -m 755 "$WEB"
install -m 644 dist/index.html dist/sync.js "$WEB/"

echo "== Login"
if [ ! -f "$HTPASSWD" ]; then
  install -d -m 700 /root/.config/autosell
  bash deploy/add-user.sh admin > /root/.config/autosell/layover-initial-login.txt
  echo "Initial login stored in /root/.config/autosell/layover-initial-login.txt (root only)"
fi

echo "== Nginx"
[ -f "$SITE" ] && cp -p "$SITE" /root/autosell-layover.nginx.prev
install -m 644 deploy/nginx-autosell-layover.conf "$SITE"
ln -sfn "$SITE" /etc/nginx/sites-enabled/autosell-layover
if ! nginx -t; then rm -f /etc/nginx/sites-enabled/autosell-layover; echo "nginx -t failed: layover site disabled, nothing reloaded"; exit 1; fi
systemctl reload nginx
echo "Done: https://autosell.mx:8443/"
