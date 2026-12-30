# Git PaaS + allowlisted snapshot worker

> **Not in use.** Production runs on a droplet: see [DEPLOY_VPS.md](./DEPLOY_VPS.md). Kept as an alternative.

Decoupled inventory pipeline for Autosell Auto-web.

- The **Next.js Node host** (Railway, Render, or any Git PaaS) serves `/`, `/catalogo`, and `/vehiculo/[slug]` from `data/vehicles.json`.
- The **allowlisted worker** is the only machine that holds `DB_*` and talks to `autosell_blackbox`.
- Images stay on the existing CDN: `https://www.autosell.mx/public/uploads/catalogo`.

Do **not** use `output: 'export'`. Cache Components and filesystem snapshot loading need `next start`.

Never open cPanel Remote MySQL to `%`. Never commit `.env`, `.env.worker`, or `DB_PASSWORD`. Never copy local/Yandex `node_modules` or `.next`.

---

## Data flow

```
autosell_blackbox (Neubox MariaDB)
        │  Remote MySQL, single allowlisted worker IP
        ▼
self-hosted GitHub Actions runner  [self-hosted, linux, autosell-sync]
        │  deploy/worker/sync-snapshot.sh → data/vehicles.json
        ▼
GitHub Actions artifact  autosell-vehicles-snapshot  (retention 7 days)
        │  PaaS build: deploy/paas/fetch-snapshot.sh
        ▼
Railway / Render  npm ci → npm run build → npm run start
        │
        ▼
Browser ← HTML + next/image ← autosell.mx CDN photos
```

Runtime web env is `.env.production.example` (`NODE_ENV`, `NEXT_PUBLIC_*`, snapshot fetch token). `DB_HOST` / `DB_PASSWORD` stay off the web host.

---

## 1) Allowlist the worker IP in cPanel Remote MySQL

1. Give the worker a **static public IP**.
2. cPanel → **Remote MySQL** → add **only that IP**.
3. Confirm the MariaDB user is allowed from `worker-ip`, not `%`.
4. On the worker:

```bash
nc -vz "$DB_HOST" "${DB_PORT:-3306}"
```

TCP can succeed while auth still fails if the IP is not allowlisted (`ER_ACCESS_DENIED_ERROR`). Fix the allowlist; do not widen it to `%`.

---

## 2) Install the self-hosted runner as a service

Use a current `actions/runner` release. GitHub requires **v2.329.0+** to register. Runners that fall behind published releases (about **30 days**, or immediately for critical security updates) stop receiving jobs. Leave **auto-update enabled** unless you have a documented manual update process.

On the worker (Linux):

```bash
# Follow the current snippet from:
# GitHub repo → Settings → Actions → Runners → New self-hosted runner
mkdir -p ~/actions-runner && cd ~/actions-runner
# download + extract the latest runner tarball from the GitHub UI

./config.sh --url https://github.com/mg22mex/auto-web --token <REGISTRATION_TOKEN> \
  --labels autosell-sync --name autosell-sync-worker

# svc.sh exists only AFTER config.sh succeeds
sudo ./svc.sh install
sudo ./svc.sh start
sudo ./svc.sh status
```

The workflow selects `runs-on: [self-hosted, linux, autosell-sync]`. The custom `autosell-sync` label keeps unrelated jobs off this box.

Keep the runner updated:

- Default: auto-update talks to GitHub and installs new runner binaries.
- If you registered with `--disableupdate`, update within the enforcement window or jobs stop.
- Manual update: `sudo ./svc.sh stop`, replace binaries with the latest release (keep `.runner` / credentials), `sudo ./svc.sh start`.

Install worker packages: `git`, `curl`, `nc` (netcat), Node.js 22, `python3`, `npm`.

Place MariaDB credentials **on the runner only**:

```bash
mkdir -p ~/.config/autosell
cp deploy/worker/.env.worker.example ~/.config/autosell/worker.env
# edit DB_* — never commit
chmod 600 ~/.config/autosell/worker.env
```

Optional repo **variable** `WORKER_ENV_FILE` can point at that path. The sync script also looks at `deploy/worker/.env.worker`.

Manual sync on the worker:

```bash
cd /path/to/auto-web
npm ci
bash deploy/worker/sync-snapshot.sh
# fallbacks:
# bash deploy/worker/sync-snapshot.sh --from-sql ~/dump.sql
# bash deploy/worker/sync-snapshot.sh --from-json ./exports/blackbox-raw.json
```

---

## 3) GitHub Actions workflow

File: `.github/workflows/deploy-snapshot.yml`

| Trigger | Notes |
| --- | --- |
| `workflow_dispatch` | Always available. Use this after runner/allowlist changes. |
| `schedule` `*/15 * * * *` | Best-effort. GitHub may delay or drop cron. |

Strict cadence: keep `workflow_dispatch` and fire it from an external scheduler (uptime robot, systemd timer on the worker, or another cron host):

```bash
curl -X POST \
  -H "Authorization: Bearer $GITHUB_DISPATCH_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/mg22mex/auto-web/actions/workflows/deploy-snapshot.yml/dispatches \
  -d '{"ref":"main"}'
```

`GITHUB_DISPATCH_TOKEN` needs `actions:write` on this repo. Do not put that token on the PaaS web host.

Concurrency group `autosell-inventory-snapshot` with `cancel-in-progress: false` prevents overlapping syncs from racing.

### Required GitHub configuration

| Name | Where | Purpose |
| --- | --- | --- |
| Runner labels `self-hosted`, `linux`, `autosell-sync` | Runner registration | Snapshot job target |
| `WORKER_ENV_FILE` | Actions **variable** (optional) | Path to worker env on the runner |
| `MIN_VEHICLE_COUNT` / `MAX_VEHICLE_COUNT` | Actions variables (optional) | Snapshot sanity bounds (defaults 20 / 500) |
| `PAAS_DEPLOY_HOOK_URL` | Actions **secret** | Render deploy hook |
| `RAILWAY_TOKEN` or `RAILWAY_PROJECT_TOKEN` | Actions secret | Railway API |
| `RAILWAY_SERVICE_ID` / `RAILWAY_ENVIRONMENT_ID` | Actions secret | Railway redeploy target |

DB passwords do **not** belong in GitHub secrets if the runner already has the local env file.

---

## 4) Railway / Render Node server

Create a **Web Service** from `mg22mex/auto-web`. Node 22.

| Setting | Value |
| --- | --- |
| Install | `npm ci` |
| Build | `bash deploy/paas/fetch-snapshot.sh && npm run build` |
| Start | `npm run start` |
| Health | `/` |

Do **not** set `output: 'export'`.

### Runtime / build env (web host)

Copy `.env.production.example`:

- `NODE_ENV=production`
- `NEXT_PUBLIC_AI_PHONE_DISPLAY`
- `NEXT_PUBLIC_AI_WHATSAPP_NUMBER`
- `NEXT_PUBLIC_HR_WHATSAPP_NUMBER`
- `SNAPSHOT_GITHUB_TOKEN` — fine-grained PAT, **Actions: Read** only
- `GITHUB_REPOSITORY=mg22mex/auto-web`

Omit every `DB_*` key.

`fetch-snapshot.sh` must run **before** `npm run build` so `generateStaticParams` and prerendered shells see the real catalog. After a new snapshot, the workflow triggers a PaaS deploy/redeploy so `cacheLife("minutes")` does not keep serving the previous build.

Render: paste the service **Deploy Hook** into `PAAS_DEPLOY_HOOK_URL`.

Railway has no inbound hook URL. Set the Railway API secrets; the workflow calls `serviceInstanceRedeploy`.

Bootstrap order:

1. Register runner + allowlist IP.
2. Run **Deploy inventory snapshot** once (`workflow_dispatch`) so an artifact exists.
3. Deploy the PaaS service (build fetches that artifact).

---

## 5) Post-deploy smoke checks

```bash
# Hygiene (local repo): snapshot gitignored, no DB_* in this shell
bash deploy/paas/smoke-check.sh hygiene

# Dispatch + inspect (requires gh auth)
gh workflow run deploy-snapshot.yml --repo mg22mex/auto-web --ref main
gh run list --repo mg22mex/auto-web --workflow=deploy-snapshot.yml --limit 5
gh api repos/mg22mex/auto-web/actions/artifacts \
  --jq '.artifacts[] | select(.name=="autosell-vehicles-snapshot") | {id,name,expired,created_at,size_in_bytes}'

# Staging / production HTTP
BASE_URL=https://<staging-host> bash deploy/paas/smoke-check.sh http
```

- [ ] `/` loads; home quick filter lists makes/models from the snapshot (not the 8-car seed)
- [ ] `/catalogo` filters sync to the URL (`?make=&yearMin=`) and cascade models
- [ ] A `/vehiculo/[slug]` page renders gallery images from `https://www.autosell.mx/public/uploads/catalogo/...`
- [ ] `generateMetadata` title includes make / model / year
- [ ] WhatsApp CTAs still open
- [ ] `/trabaja-con-nosotros` opens the chosen branch manager's WhatsApp (`LOCATIONS[].hrWhatsapp`)
- [ ] PaaS env has **no** `DB_PASSWORD`
- [ ] Latest Actions run uploaded `autosell-vehicles-snapshot` and triggered deploy
- [ ] Runner service is **Idle/Online** and on a current runner version

`/catalogo` HTML from `curl` includes the streamed RSC payload (`Mostrando`, `/vehiculo/<slug>`). Count unique slugs; the visible label is split in the flight data. Match seed slugs exactly: `chevrolet-tahoe-high-country-2021` is seed-only, but live rows use suffixes such as `chevrolet-tahoe-high-country-2021-7812`. Do **not** treat `ford-ranger-raptor-2023` as a seed marker — that slug also exists in the live snapshot.

---

## 6) Failure modes

| Symptom | Likely cause |
| --- | --- |
| Job queued forever | Runner offline, missing `autosell-sync` label, or stale runner version |
| `nc` fails | Firewall / wrong `DB_HOST` / port |
| MySQL access denied | Worker IP not in Remote MySQL |
| Snapshot count too low | ETL returned seed-like or empty catalog; job fails on purpose |
| PaaS build fails fetch | Missing `SNAPSHOT_GITHUB_TOKEN`, expired artifact (>7 days), or first deploy before any worker run |
| Site shows 8 seed cars | `data/vehicles.json` missing at build/runtime |
| Inventory stale after sync | PaaS hook/redeploy did not run; Cache Components still on the previous snapshot |

Related: [DEPLOY_CPANEL.md](./DEPLOY_CPANEL.md) for keeping MariaDB + uploads on Neubox.
