# Timeline

Project history for **auto-web** (Autosell.MX website replacement) and planned next phases.

## Chronology

```mermaid
timeline
  title Autosell Auto-web
  section Legacy
    Pre-2026 : Live site autosell.mx PHP/jQuery stack
             : Inventory ops via Auto-upload tooling
  section Foundation · Nov 2026
    2026-11-07 : Brand identity guide delivered (Borrador 1)
               : Next.js 16 scaffold created in Auto-web
               : Design tokens + Manrope applied
               : Navbar · Search · VehicleCard · Calculator · LeadForm
               : Routes for catalog · detail · finance · cita · guarantees
               : Production build verified
               : Initial push to github.com/mg22mex/auto-web
    2026-11-07 evening : Website documentation suite added
  section Inventory · Nov-Dec 2026
    2026-11-26 : Blackbox inventory sync and vehicle gallery
    2026-12-06 : New home, careers page, certified badge
    2026-12-28 : Snapshot pipeline with no DB credentials on the web app
  section Live · Dec 2026
    2026-12-29 : autosell.mx on the droplet with HTTPS
               : Tipo filter · 12.99% rate · warranty wording · photo fix
               : Blackbox admin proxied from Neubox
    2026-12-30 : Internal v37 page with shared database
               : Job applications routed to branch managers
    2026-12-31 : Staged layover catalog publisher; public catalog still on Blackbox
```

## Milestone table

| When | Milestone | Evidence |
| --- | --- | --- |
| Pre-project | Legacy public site online | autosell.mx |
| 2026-11-07 | Identity guide locked (colors, Manrope, card/pill rules) | Brand PDF → tokens in `globals.css` |
| 2026-11-07 | App scaffold + core sales UI | Commit `404f729` |
| 2026-11-07 | GitHub remote established | `origin` → `mg22mex/auto-web` |
| 2026-11-07 | Documentation published | `docs/*` (this suite) |
| 2026-11-26 | Live inventory sync from Blackbox | Commit `512cc00` |
| 2026-12-28 | Snapshot pipeline | Commit `dc9b4f5` |
| 2026-12-29 | Public site live on the droplet | [DEPLOY_VPS.md](./DEPLOY_VPS.md) |
| 2026-12-30 | Internal v37 layover live | [layover/README.md](../layover/README.md) |
| 2026-12-31 | Staged layover catalog publisher | `/var/lib/autosell-publish/`; `/catalogo` still on Blackbox |

## Git history (repo)

| Commit | Summary |
| --- | --- |
| `75192e1` | Initial commit from Create Next App |
| `404f729` | Build Autosell.MX site with brand tokens and core sales components |
| `56250ef` | Add website documentation |
| `e1887f1` | Align package-lock name; document Yandex Disk install recovery |
| `512cc00` | Blackbox inventory sync, vehicle gallery, contact updates |
| `ad959c6` | Trim Garantías and Financiamiento from navigation |
| `b092a0a` | Home, careers and certified crest |
| `dc9b4f5` | Allowlisted snapshot pipeline |

Later commits: `git log`.

## Roadmap

**Done:** live inventory sync, cascading filters, photo gallery, DNS cutover.

**Open**
- Fix slow images after restarts ([known issues](./DEPLOY_VPS.md#known-issues))
- Layover: user roles, off-server backup copies, normalized tables, and a deliberate `/catalogo` cutover from the staged publisher
- Save LeadForm submissions (today they only open WhatsApp); optional CRM or calendar
- Redirects from old vehicle URLs; analytics
