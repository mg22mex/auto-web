# Stats

Snapshot as of **2026-12-30**. Re-measure after major releases.

## Repository

| Metric | Value |
| --- | --- |
| Source files (`src/**/*.ts(x)`) | 41 |
| Approximate LOC in `src` | ~3,900 |
| App routes (user-facing) | 6 (+ dynamic `/vehiculo/[slug]`; 2 legacy redirects) |
| Shared components | 18 |
| Lib modules | 5 (`types`, `format`, `financing`, `whatsapp`, `cn`) + `inventory/` (7) |
| Live vehicles | 122 (changes with every sync) |
| Seed vehicles (fallback only) | 8 |
| Package name | `autosell-web` `0.1.0` |

## Product surface

| Area | Count / detail |
| --- | --- |
| Nav items | 5 (+ Agenda tu cita CTA) |
| Brand color tokens | 8 |
| Button variants | 4 (`primary`, `secondary`, `whatsapp`, `ghost`) |
| Financing plazos | 5 (12–60 months) |
| Enganche range | 10%–50% |
| Reference APR | 12.99% illustrative |
| WhatsApp E.164 | `526142274381` |
| Price currency | MXN |

## Route inventory

| Route | Role |
| --- | --- |
| `/` | Hero, search, quick filter, trust pillars, certified, testimonials |
| `/catalogo` | Filtered inventory (PPR + Suspense) |
| `/vehiculo/[slug]` | Detail, calculator, lead, JSON-LD |
| `/cita` | Appointment intake |
| `/nosotros` | About / locations / AI line |
| `/trabaja-con-nosotros` | Careers form, routed by branch |
| `/vende-tu-auto` | Seller intake |
| `/financiamiento` | Redirect → `/` (legacy) |
| `/garantias` | Redirect → `/` (legacy) |

## Build / runtime

| Check | Status |
| --- | --- |
| `npm run build` | Pass (Next 16.4 Turbopack) |
| Cache Components | Enabled |
| Partial prefetching | Enabled |
| Homepage smoke | HTTP 200 |
| Catalog smoke | HTTP 200 |
| Vehicle detail smoke | HTTP 200 |
| Image proxy (Autosell CDN) | HTTP 200 for `/public/uploads/catalogo/**` |

## Conversion surfaces

```mermaid
pie title Primary CTA types on key templates
  "Red decide CTAs" : 45
  "Green WhatsApp CTAs" : 40
  "Secondary / outline" : 15
```

*Pie is illustrative of UI emphasis, not traffic analytics.*

## Inventory seed price band

| Stat | Approx (seed data) |
| --- | --- |
| Min list price | $160,000 MXN |
| Max list price | $1,890,000 MXN |
| Body types represented | Pickup, SUV, Hatchback |
| Guaranteed flag | 100% of seed listings |
