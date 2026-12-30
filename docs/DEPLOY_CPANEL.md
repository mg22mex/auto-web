# Deploying Autosell Auto-web on Neubox cPanel (PUSH IT)

> **Not in use.** Production runs on a droplet: see [DEPLOY_VPS.md](./DEPLOY_VPS.md). Kept as an alternative.

## Reality check

This app is **Next.js 16 App Router** with:

- `cacheComponents: true` (partial prerender / `"use cache"`)
- Server Components that read `data/vehicles.json`
- `next/image` remote optimization for `autosell.mx` CDN

Neubox **PUSH IT shared hosting** is PHP/cPanel-centric. It is a poor fit for running `next start` unless the plan explicitly includes a **Node.js app** (Passenger / Setup Node.js App). Do **not** assume `output: 'export'` works as a drop-in: Cache Components, Suspense streaming, and filesystem inventory loading expect a Node runtime.

| Option | Fit | Notes |
| --- | --- | --- |
| **A. Node app on Neubox** (if available) | Best on same account | `npm run build` → `next start` behind Passenger |
| **B. Build elsewhere + upload** | Good | CI/VPS builds; cPanel only stores `data/vehicles.json` + static/CDN assets |
| **C. `output: 'export'` static** | Last resort | Requires turning off Cache Components / redesigning data load; no image optimizer |

**Recommendation:** Keep MariaDB + uploads + cron ETL on cPanel; run the Next.js app on a Node-capable host (Neubox Node app **or** a small VPS). Sync writes `data/vehicles.json` that the Node app reads.

For a **Git PaaS** (Railway/Render) plus a single allowlisted snapshot worker, see [DEPLOY_PAAS_WORKER.md](./DEPLOY_PAAS_WORKER.md). Do not put `DB_*` on the PaaS runtime.

---

## Production data flow

```
Blackbox MariaDB (cPanel)
        │
        ▼  cron: npm run sync:inventory
data/vehicles.json
        │
        ▼  next build / next start (Node host)
   autosell.mx (or subdomain)
```

Images stay on the existing CDN path:

`https://www.autosell.mx/public/uploads/catalogo/...`

---

## 1) One-time setup

```bash
# On the Node build/runtime host (or local CI runner)
git clone https://github.com/mg22mex/auto-web.git
cd auto-web
cp .env.example .env
# Fill DB_* with cPanel MariaDB credentials (remote host may need % privilege)
npm install
```

`.env` (never commit; start from `.env.example`):

```env
DB_HOST=localhost          # or remote MySQL host from cPanel
DB_PORT=3306
DB_USER=...
DB_PASSWORD=...
DB_NAME=autosell_blackbox  # confirm real DB name

# Client-safe contact / WhatsApp (required for AI line + RH careers form)
NEXT_PUBLIC_AI_PHONE_DISPLAY=526143992943
NEXT_PUBLIC_AI_WHATSAPP_NUMBER=5216143992943
NEXT_PUBLIC_HR_WHATSAPP_NUMBER=5216141639458
```

Set the same keys in Neubox **Setup Node.js App → Environment variables** (or the Passenger env UI).

Offline alternative (no DB from the Node host):

```bash
# From a machine that has the dump
npm run sync:inventory -- --from-sql ~/Descargas/localhost.sql
# or
node scripts/sync-blackbox.mjs --from-json ./exports/blackbox-raw.json
```

---

## 2) Inventory sync (cron)

### Live DB (preferred)

```bash
cd /home/USER/auto-web   # or Node app root
npm run sync:inventory
```

cPanel → **Cron Jobs** example (every 10 minutes):

```cron
*/10 * * * * cd /home/USER/auto-web && /usr/bin/npm run sync:inventory >> /home/USER/logs/autosell-sync.log 2>&1
```

Use the absolute path to `node`/`npm` from `which npm` on the server.

### Dump-based (ops laptop)

```bash
node scripts/sync-blackbox.mjs --from-sql ~/Descargas/localhost.sql
# scp data/vehicles.json to the Node host app directory
```

After sync, Next’s `"use cache"` / `cacheLife("minutes")` will pick up the new snapshot within the revalidate window (or restart `next start` for an immediate refresh).

---

## 3) Build & run (Node host)

```bash
npm run sync:inventory   # ensure data/vehicles.json exists
npm run build
npm run start            # PORT=3000 by default
```

### Neubox “Setup Node.js App” (when offered)

1. Application root: repo folder  
2. Application startup file: use a small wrapper or `node_modules/next/dist/bin/next`  
3. Start command equivalent: `npm run start`  
4. Set env vars in the Node UI (`DB_*`, `NEXT_PUBLIC_*`, `NODE_ENV=production`)  
5. Point the subdomain / addon domain to the Node app port via the panel proxy  

**Do not** deploy by syncing a Yandex Disk checkout of `node_modules` / `.next` — those paths get corrupted (zeroed `.bin` shims, duplicate Turbopack `CURRENT (2)` files). Always `npm ci` or `npm install` and `npm run build` on the server (or CI).

### Apache/nginx reverse proxy (typical)

Proxy `https://autosell.mx` (or `www` / `app.`) → `http://127.0.0.1:3000`. Keep `/public/uploads/` served by the existing PHP/Blackbox vhost so media URLs stay stable.

---

## 4) Why not `output: 'export'` on PUSH IT?

Enabling static export would require:

- Removing or heavily changing `cacheComponents` / Suspense inventory loading  
- Pre-generating every `/vehiculo/[slug]` at build time from `vehicles.json`  
- Losing on-demand `next/image` optimization (unless a separate CDN/image service)

Possible later if Neubox never gains Node — treat as a separate project milestone, not the default.

---

## 5) Checklist

- [ ] `npm run sync:inventory` produces `data/vehicles.json` with expected count  
- [ ] `npm run build` succeeds on the Node host  
- [ ] Cron runs sync without interactive login  
- [ ] Vehicle images load from `www.autosell.mx` (DNS/SSL OK)  
- [ ] Sales WhatsApp deep links still hit `526142274381`  
- [ ] `/trabaja-con-nosotros` opens the chosen branch manager's WhatsApp (`LOCATIONS[].hrWhatsapp`)  
- [ ] `/nosotros` shows both branches + AI line (`NEXT_PUBLIC_AI_PHONE_DISPLAY`)  
- [ ] Home quick filter → `/catalogo?brand&model&year` filters inventory  
- [ ] `/garantias` and `/financiamiento` redirect to `/`  
- [ ] `.env` is outside git; `data/vehicles.json` may be gitignored and generated on the server  

---

## 6) Quick commands reference

```bash
# Full offline sync from phpMyAdmin dump
node scripts/sync-blackbox.mjs --from-sql ~/Descargas/localhost.sql

# Live DB sync
npm run sync:inventory

# Production build
npm run build && npm run start
```
