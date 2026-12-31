# Production: DigitalOcean droplet

**This is how autosell.mx runs today** (as of 2026-12-30). The [cPanel](./DEPLOY_CPANEL.md) and
[PaaS](./DEPLOY_PAAS_WORKER.md) guides describe alternatives that are not in use.

## What runs where

| Piece | Where |
| --- | --- |
| `autosell.mx`, `www.autosell.mx` | Droplet `162.243.111.103`, Nginx → Next.js on `127.0.0.1:3000` |
| Vehicle photos `/public/…` | Neubox, proxied and cached by Nginx (14 days) |
| Blackbox admin `/blackbox…` | Neubox, proxied by Nginx, never cached |
| Vehicle database `autosell_blackbox` | Neubox MariaDB, read by the sync job only |
| Internal v37 vehicle control | Droplet, port 8443, separate service and database: [`layover/README.md`](../layover/README.md) |
| Layover catalog publish (staged) | `/var/lib/autosell-publish/`. Not served. `/catalogo` still uses the Blackbox snapshot |
| `mail.autosell.mx`, `nube.autosell.mx` | Not on this droplet. Do not change their DNS |

```mermaid
flowchart LR
  V[Visitor] --> N[Nginx :443]
  N -->|pages| W[Next.js :3000]
  N -->|/public/ and /blackbox| X[Neubox]
  T[autosell-sync.timer<br/>every 15 min] -->|reads| DB[(autosell_blackbox<br/>on Neubox)]
  T --> S[data/vehicles.json]
  S -->|if changed: build + restart| W
  E[Employees] --> L[Nginx :8443<br/>password] --> A[Layover API :3020] --> M[(autosell_layover<br/>on droplet)]
```

## Files on the droplet

| Path | Purpose |
| --- | --- |
| `/opt/auto-web` | Site code and build |
| `/etc/autosell/web.env` | Site settings. **Must contain no `DB_*` keys** |
| `/root/.config/autosell/worker.env` | Blackbox DB credentials, used only by the sync job (mode 600) |
| `/usr/local/sbin/autosell-sync-reload.sh` | Sync, validate, and rebuild only if vehicles changed |
| `/etc/nginx/sites-available/autosell-web` | Public site |
| `/etc/nginx/sites-available/autosell-layover` | Internal site on 8443 |

Services: `autosell-web`, `autosell-sync.timer`, `nginx`, `mariadb` and `autosell-layover` (the last two only serve the layover).

## Rules

- Keep Remote MySQL in cPanel limited to `162.243.111.103`. Never `%`.
- Keep `DB_*` out of `web.env`.
- Leave `autosell_blackbox` and `/public/uploads/catalogo` on Neubox: the site depends on both.
- The layover publisher is off unless `LAYOVER_PUBLISH=1`. It must not replace `data/vehicles.json` until `/catalogo` is deliberately switched.

## Deploy a site change

Changes are deployed by copying files, not with `git pull`. The droplet's checkout still says commit `dc9b4f5`,
with later edits copied on top, so a pull there would stop on conflicts. Commit and push from your computer, then copy:

```bash
# from the repo root; list the files you changed
tar czf - src/lib/whatsapp.ts src/components/WorkWithUsForm.tsx \
  | ssh root@162.243.111.103 'tar xzf - -C /opt/auto-web'

ssh root@162.243.111.103
cd /opt/auto-web
systemctl stop autosell-sync.timer                # avoid two builds at once
systemctl is-active autosell-sync.service         # wait until "inactive"
rm -rf /root/web-prev && mkdir /root/web-prev && cp -a .next /root/web-prev/next
set -a; . /etc/autosell/web.env; set +a
npm run build && systemctl restart autosell-web
systemctl start autosell-sync.timer               # also if the build failed
```

Roll back: restore the previous source files, then
`rm -rf .next && cp -a /root/web-prev/next .next && systemctl restart autosell-web`.

## Check it

```bash
for u in / /catalogo /trabaja-con-nosotros /blackbox/login; do
  curl -s -o /dev/null -w "$u %{http_code}\n" https://autosell.mx$u
done                                                       # all 200
ssh root@162.243.111.103 '
  systemctl is-active autosell-web autosell-sync.timer nginx
  grep -c "^DB_" /etc/autosell/web.env                     # 0
  journalctl -u autosell-sync.service -n 20 --no-pager'
```

## TLS

Let's Encrypt certificate for `autosell.mx` and `www.autosell.mx`, shared with port 8443. Certbot renews it;
test with `certbot renew --dry-run`.

## Known issues

- **Slow images after a restart.** For a minute or two after `autosell-web` restarts, some `/_next/image`
  requests take 20+ seconds or time out. It then recovers by itself. Inventory changes also trigger restarts.
  Cause not confirmed; the image cache holds about 29,600 entries, which is the first thing to check.
- **Occasional 504 on `/blackbox` or photos** when Neubox is slow to accept connections. Retry first.
- **Git on the droplet looks out of date.** See the deploy section. GitHub `main` is the reference, not the droplet's log.
