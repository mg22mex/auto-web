# Technical architecture

## Stack snapshot

- **Next.js 16.4** App Router (React 19, TypeScript)
- **Tailwind CSS v4** via `@tailwindcss/turbopack`
- **Manrope** (Google Fonts) weights 400–800
- **Cache Components** + partial prerendering enabled in `next.config.ts`
- Inventory via async repository `src/lib/inventory/`
- Live data: ETL writes `data/vehicles.json`; missing/empty → `seedVehicles` fallback
- Sync: `npm run sync:inventory` → `scripts/sync-blackbox.mjs` (MariaDB or `--from-json`)
- Production: allowlisted worker generates `data/vehicles.json`; PaaS fetches the artifact (`docs/DEPLOY_PAAS_WORKER.md`)

## Directory layout

```
src/
  app/                 Routes (App Router pages)
  components/          UI + domain components
  lib/
    inventory/         Async repo, mapper, seed, snapshot loader
    …                  Types, financing, WhatsApp, formatters
data/
  vehicles.json        Generated snapshot (gitignored)
  vehicles.example.json
scripts/
  sync-blackbox.mjs    Blackbox ETL
public/                Logo and static assets
docs/                  This documentation
```

## Route rendering model

```mermaid
flowchart TB
  subgraph Static["○ Static / shell"]
    Home["/"]
    Cita["/cita"]
    Other["/nosotros · /vende-tu-auto · /trabaja-con-nosotros"]
    Legacy["/garantias · /financiamiento → redirect /"]
  end

  subgraph PPR["◐ Partial prerender"]
    Cat["/catalogo<br/>shell + Suspense results"]
    Veh["/vehiculo/[slug]<br/>generateStaticParams"]
  end

  User((Visitor)) --> Static
  User --> PPR
  Cat -->|searchParams| Filters["URL filters<br/>make · year · price · q"]
  Veh --> JsonLd["schema.org/Vehicle JSON-LD"]
```

## Component map

```mermaid
flowchart LR
  Layout["layout.tsx"] --> Nav[Navbar]
  Layout --> Main[Page content]
  Layout --> Foot[Footer]

  Main --> Search[SearchBar]
  Main --> Card[VehicleCard]
  Main --> Gallery[VehicleGallery]
  Main --> Certified[CertifiedVehicles]
  Main --> Testimonials[TestimonialsCarousel]
  Main --> Calc[FinancingCalculator]
  Main --> Lead[LeadForm]
  Main --> Filters[CatalogFilters]

  Card --> WA[whatsapp.ts]
  Gallery --> CDN[Autosell CDN images]
  Calc --> FinLib[financing.ts]
  Lead --> WA
  Work --> WA
  Card --> Inv[inventory repo]
```

## Vehicle detail gallery layout

`/vehiculo/[slug]` uses a two-column grid that keeps the summary card readable:

- Grid: `grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px]` with `min-w-0` on the gallery column so wide CDN photos cannot crush the sidebar.
- Main stage (`VehicleGallery`): fixed `aspect-[16/10]` + `max-h-[540px]` + `overflow-hidden`; active slide uses `object-contain` (centered) so portrait/landscape inventory photos fit without viewport blow-ups or jump when changing slides.
- Thumbnail strip: `max-w-full overflow-x-auto`, width-aligned to the main stage.

## Data model (`Vehicle`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` / `slug` | string | Stable URL key |
| `make` / `model` / `year` | string / string / number | Display + SEO |
| `price` | number | MXN integer |
| `mileage` | number | Kilometers |
| `transmission` / `exteriorColor` / `bodyType` | string | Specs |
| `guaranteed` | boolean | GARANTIZADO badge |
| `status` | `Available` \| `Sold` | Listing gate |
| `images` | string[] | Remote Autosell CDN URLs |
| `description` | string | Detail / JSON-LD |

## SEO conventions

Per `.cursorrules`:

- Emit **JSON-LD** `schema.org/Vehicle` on detail pages (`VehicleJsonLd`)
- Include `offers.priceCurrency = MXN`, mileage, model year, brand
- Prefer explicit image aspect ratios to avoid CLS (gallery stage `16/10` capped at `540px`)
- Main gallery uses `object-contain`; cards may still crop with `object-cover`
- Lazy-load below-the-fold gallery thumbnails

## Lead channel contract

```
https://wa.me/<NUMBER>?text=<urlencoded Spanish message>
```

Canonical vehicle interest copy:

> Hola, estoy interesado en el vehículo: {Make} {Model} {Year} ({Price})

HR / “Trabaja con nosotros” uses `NEXT_PUBLIC_HR_WHATSAPP_NUMBER` (see `.env.example`).  
Implemented in `src/lib/whatsapp.ts`.

## Financing engine

`estimateMonthlyPayment(price, downPaymentPercent, termMonths, annualRate = 0.15)`

- Enganche range: **10%–50%**
- Plazos: **12 / 24 / 36 / 48 / 60** months
- Standard amortization formula with reference annual rate **15%\*** (informational, not a binding quote)

## Environment & scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Local Turbopack server |
| `npm run build` | Production build + typecheck |
| `npm run start` | Serve production build |
| `npm run lint` | ESLint (Next config) |

Remote images allowlist: `www.autosell.mx` / `autosell.mx` under `/public/**`.
