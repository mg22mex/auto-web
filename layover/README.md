# Autosell v37 layover

Internal vehicle control page (`Control_de_Unidades37.html`) with shared server storage instead of
IndexedDB/localStorage. It is separate from the public site: its own port, service, database, system
user and folders. Nothing in `/opt/auto-web`, `web.env`, `autosell_blackbox` or the cutover scripts uses it.

URL: **https://autosell.mx:8443/** (Basic Auth)

> This GitHub repository is public. The v37 HTML (`layover/source/`), the built page (`layover/dist/`)
> and the technical audit (`docs/layover/`) are gitignored because they contain internal commission
> rules. Keep a private copy of them; a fresh clone cannot build without the source HTML.

## Layout

| Where | What |
|---|---|
| `build.mjs`, `web/sync.js` | Patch the original HTML into `dist/`. The build stops if any patch no longer matches |
| `api/` | Express API on `127.0.0.1:3020` |
| `sql/001_init.sql` | `layover_state`, `folios`, `audit_log` (applied by the installer) |
| `sql/next/010_normalized.sql` | Normalized `unidades` / `vendedores` with backfill (**not** applied; see below) |
| `deploy/` | Installer, Nginx site, systemd unit, user and restore scripts |

On the droplet: code `/opt/autosell-layover`, page `/var/www/autosell-layover`, photos/invoices and
snapshots `/var/lib/autosell-layover/{blobs,backups}`, settings `/etc/autosell/layover.env`, logins
`/etc/nginx/autosell-layover.htpasswd`, Nginx site `/etc/nginx/sites-available/autosell-layover`.

## Environment (`/etc/autosell/layover.env`, root, 600)

`DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` `PORT` `LAYOVER_DATA_DIR` `LAYOVER_BACKUP_DAYS`.
Template: `deploy/layover.env.example`. The installer generates `DB_PASSWORD`. Never copy these keys to `web.env`.

## Deploy or update

```bash
# locally, in layover/
npm ci && npm run build
tar czf - package.json package-lock.json README.md convertir-paquete.mjs publicar-catalogo.mjs api sql deploy dist \
  | ssh root@162.243.111.103 'mkdir -p /opt/autosell-layover && tar xzf - -C /opt/autosell-layover'
ssh root@162.243.111.103 'bash /opt/autosell-layover/deploy/install.sh'
```

The installer can be repeated; it keeps the data, the DB password and the logins.

## Logins

One login per employee: the name is what the page and `audit_log` record.

```bash
bash /opt/autosell-layover/deploy/add-user.sh maria            # prints a password once; repeat to reset
bash /opt/autosell-layover/deploy/add-user.sh --remove maria
```

The first login (`admin`) is in `/root/.config/autosell/layover-initial-login.txt`. Changes apply at once.

There are no roles: **every login sees costs, commissions and customer data, and can edit or delete.**

## How saving works

- `GET /api/state` returns everything plus a `version`; `PUT /api/state` must send the version it was based on.
- If someone else saved first, the page reloads and reapplies the change. If they changed **the same unit**,
  it asks: go back, keep mine, or use the server's.
- A save that would drop a unit without listing it in `eliminadas` is rejected.
- Receipt folios come from the server, so two browsers never issue the same number. Cancelled saves can leave gaps.
- Other browsers pick up changes within about 15 seconds.

## Snapshots and restore

Every write saves the state before and after it as `<UTC time>_v<version>_auto.json.gz`. A write is refused if
the "before" snapshot fails. `POST /api/backups` adds a `_manual` one. Automatic snapshots older than
`LAYOVER_BACKUP_DAYS` are thinned to one per day. Snapshots reference photos by hash, so `blobs/` is never pruned.

```bash
bash /opt/autosell-layover/deploy/restore.sh                 # list
bash /opt/autosell-layover/deploy/restore.sh <file>.json.gz  # restore as a new version
```

A restore can itself be undone by restoring the version before it.

**These snapshots are on the droplet's own disk.** Copy them elsewhere regularly, for example:

```bash
ssh root@162.243.111.103 'tar czf - -C /var/lib autosell-layover' > layover-$(date +%F).tar.gz
```

The page's **Respaldo** button downloads a full JSON with photos included; **Restaurar** imports it, or any
v37 backup. Units with the same ID are replaced and nothing else is deleted. An empty backup changes nothing.

## Import the "datos para servidor" package

`convertir-paquete.mjs` turns the exported package (`unidades.json`, vendors CSV, photos, invoices) into one
backup file that **Restaurar** accepts. It never connects to a database and will not overwrite its output.

```bash
node convertir-paquete.mjs <package folder> <output.json>   # prints the counts
npm run test:convertir
```

- `anio` as text or number becomes a number. A blank `km` stays blank, `0` stays `0`, other text is rejected.
- A unit without photos gets an empty list. A listed photo or invoice that is not on disk stops the conversion.
- A local `<id>_foto1.*` is used before the catalog URL, so downloaded photos end up stored in the layover.

Keep the package and its output outside every web root and outside Git (on the droplet:
`/var/lib/autosell-import`, root only). Then:

1. Back up: `mariadb-dump --single-transaction autosell_layover | gzip > <file>.sql.gz`, a tar of
   `/var/lib/autosell-layover`, and `POST /api/backups`.
2. Import with **Restaurar**. Importing the same file again leaves the version unchanged.
3. To undo it, restore the snapshot from before the import with `deploy/restore.sh`.

**Do not import again once employees have started editing:** units with the same ID go back to the package's values.

## Verify

```bash
nginx -t && systemctl is-active autosell-layover mariadb
curl -s -o /dev/null -w '%{http_code}\n' https://autosell.mx:8443/                      # 401
curl -s -o /dev/null -w '%{http_code}\n' -u admin https://autosell.mx:8443/             # 200 (asks password)
curl -s -u admin -X POST https://autosell.mx:8443/api/backups                           # snapshot name
curl -s -o /dev/null -w '%{http_code}\n' -u admin https://autosell.mx:8443/README.md    # 404
grep -c '^DB_' /etc/autosell/web.env                                                    # 0
journalctl -u autosell-layover -n 50 --no-pager
```

Persistence: create a unit, open an incognito window or another browser, log in, and it should be there.

API tests need a disposable MariaDB with `sql/001_init.sql` applied and a user with the installer's grants;
they reset the tables: `LAYOVER_TEST_DB=desechable DB_HOST=… DB_PORT=… DB_USER=… DB_PASSWORD=… DB_NAME=… npm test`.

## Nginx

```bash
nginx -t && systemctl reload nginx
rm /etc/nginx/sites-enabled/autosell-layover && nginx -t && systemctl reload nginx   # take the page offline
```

## Normalized tables (next phase)

The source of truth today is the JSON in `layover_state.doc`. `sql/next/010_normalized.sql` creates and fills
`unidades` and `vendedores` from it for SQL reporting. It is repeatable, but it is a copy: the page does not
read or update it. Run it with `mariadb autosell_layover < sql/next/010_normalized.sql`.

Do not run the PHP prototype's `importar_unidades.sql` against these tables. Its column names differ
(`tiene_fact` is `tiene_factura` here, `p_contado` is `precio_contado`, and so on) and it lacks the required
`datos` and `version`. The full mapping is in the header of `010_normalized.sql`. Import the package into the
layover first, then run 010. 010 deletes and refills `unidades` every time, so never run it on the prototype's database.

The page now accepts `Baja` and optional `bajaFecha`. 010's `estatus` ENUM and `importar_unidades.sql` do not.
Do not apply either script until the ENUM includes `Baja` and a nullable `baja_fecha` column exists. The live
source of truth remains `layover_state.doc`. Backup JSON stays `{version:2, unidades:[], vendedores:[]}`.

## Price tags and photos

Photos in the layover are same-origin `/api/blobs/…` files, so the browser can draw them and export PNG/PDF.
If a photo is still an external URL without CORS, printing overlays the photo (`precPag`) and **Descargar PDF**
asks you to print and choose *Save as PDF*. The single **PNG** download still omits that photo. CORS headers
on the public site are not required for the layover.

## Capture once, publish outward

Staff enter and edit a unit only on `https://autosell.mx:8443/`. The publisher reads that database and writes
a separate catalog file. It does not write `autosell_blackbox`, `web.env`, or the live `data/vehicles.json`.

```bash
# simulation; writes nothing
node publicar-catalogo.mjs

# writes /var/lib/autosell-publish/{catalog.json,media/,audit.jsonl}
LAYOVER_PUBLISH=1 node publicar-catalogo.mjs --live
```

`LAYOVER_PUBLISH` is the kill switch. Without `1`, `--live` exits and writes nothing. A second live run with
the same layover state leaves `catalog.json` unchanged.

Included: `Disponible` as `Available`, and `Apartado` as `Sold` so the current site would hide it. Skipped:
`Vendido`, `Baja`, blank km, missing cash price, and any cover that is not a layover blob. Transmission and
body type are not stored in the layover, so the file uses `—`.

The file drops owner name and phone, costs, notes, invoice scans, plates, contract, sale, and receipt.
Cover photos are copied to `media/<sha>.jpg`. The URLs use `https://autosell.mx/media/layover/…`, never
`:8443` or `/api/blobs/`.

The public site still reads Blackbox through `autosell-sync.timer`. Switching `/catalogo` to this file needs
a separate change: serve `/media/layover/` and point the site snapshot at the published file. Until then,
editing a unit on `:8443/` does not change `autosell.mx`.

## Optional: move to layover.autosell.mx

1. At Neubox DNS, add an A record `layover` → `162.243.111.103`. Do not touch `mail` or `nube`.
2. `certbot certonly --nginx -d layover.autosell.mx`
3. In the Nginx site, change `listen` to 443, `server_name` and the two certificate paths, and remove `error_page 497`.
   Then `nginx -t && systemctl reload nginx`.
