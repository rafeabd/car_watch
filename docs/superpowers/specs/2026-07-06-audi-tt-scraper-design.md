# Audi TT Scraper Collection — Design

**Date:** 2026-07-06
**Status:** Approved (brainstorming complete)

## Goal

Continuously find one specific car across four auction/marketplace sites and display current matches on a simple local website, each linking back to its source listing.

### Target vehicle (single source of truth)

| Attribute | Requirement |
|-----------|-------------|
| Make / Model | Audi TT |
| Variant / Body | quattro **Roadster** (convertible — not the Coupe) |
| Year | 2004, 2005, or 2006 |
| Engine | 3.2 liter VR6 |
| Transmission | **Automatic** (DSG / S tronic) — manual does not match |

## Decisions (from brainstorming)

- **Run model:** Scheduled runs populate a persistent database; the website reads the DB to display current matches. No push notifications — new cars appear on the site.
- **Scraping approach:** Free tooling. Plain HTTP / official APIs / exposed JSON where possible; **Playwright** headless browser for JS-heavy or bot-protected sites. No paid scraping services.
- **Hosting/runtime:** Runs locally on the user's Mac via **cron/launchd**. Runs only while the machine is awake — acceptable for a rare-car hunt. The site is generated as a static file served/opened locally.
- **Stack:** **TypeScript/Node end-to-end** — Playwright scrapers, **SQLite** (`better-sqlite3`, single local file), TS static-site generator reading the same DB.
- **Sources:** eBay (official API), Bring a Trailer (JSON endpoint), Cars & Bids (browser/internal API), CarGurus (browser, best-effort).

## Architecture

```
cron/launchd
   └─▶ runner ──▶ [ scraper per site ] ──▶ normalize ──▶ matcher ──▶ SQLite
                     eBay · BaT · C&B · CarGurus                        │
                                                                        ▼
                                                              site generator ──▶ index.html (user views)
```

### Components

**`core/`** — shared foundation, no site-specific logic:
- `criteria` — the `TargetCriteria` constants (year range, model, body, engine, transmission) in exactly one place.
- `listing` — the normalized `Listing` schema (see Data Model).
- `matcher` — takes a normalized `Listing`, returns a verdict (`MATCH` / `CANDIDATE` / `REJECT`) plus a reason string.
- `db` — SQLite access layer: schema init, upsert-by-`(source, sourceId)`, mark-ended, query-for-site, per-run status logging.

**`scrapers/`** — one module per site, all implementing a common interface:

```ts
interface Scraper {
  readonly source: string;                 // 'ebay' | 'bat' | 'carsandbids' | 'cargurus'
  scrape(): Promise<Listing[]>;            // fetch + parse + normalize; throws on hard failure
}
```

Each scraper owns its own fetch + parse + normalize and returns normalized `Listing[]`. Matching and persistence are **not** the scraper's job — they live in the runner/core so the match criteria stay defined once. Scrapers are additive: adding source N+1 touches only its own module plus a registry entry.

**`runner`** — orchestrator invoked by cron:
1. Runs every registered scraper, each wrapped in try/catch (isolation — one failure never stops the others).
2. Runs each returned listing through the `matcher`; keeps `MATCH` and `CANDIDATE`, drops `REJECT`.
3. Upserts survivors to the DB (dedup, update `lastSeenAt`, flag newly-seen).
4. Marks listings absent from a successful source run as `ended`.
5. Records a per-source run-status row (success/failure + count).
6. Triggers the site generator.

**`site/`** — reads the DB and regenerates a single static `index.html`: **Matches** section first, **Candidates** section second, each item showing image, title, price/current-bid, source badge, first-seen date, and a link to the source listing. No server process required.

**scheduling** — a launchd plist (preferred on macOS over crontab) runs the runner every few hours.

## Match logic (crux for a rare car)

The matcher returns three verdicts, biasing against false-negatives:

- **MATCH** — all criteria confirmed: Audi TT, Roadster, year 2004–2006, 3.2 engine, Automatic.
- **CANDIDATE** — strong signals present (e.g. year + 3.2 or TT) but body-style or transmission could not be confirmed from the listing data.
- **REJECT** — contradicts a criterion (Coupe, manual, wrong year, TTS, etc.).

Rationale: listings are inconsistent ("TT 3.2", "3.2 V6", "TTS", "quattro"), and titles often omit body/transmission. Confirming from spec/body fields and surfacing unconfirmed-but-plausible cars as CANDIDATE ensures a real car is never silently dropped because one field was missing. The 3.2 VR6 is the only TT trim of this era offered with the DSG automatic, so `3.2` + `automatic` is a strong signal — but Roadster-vs-Coupe must always be confirmed.

## Data model

`Listing` (normalized, shared across all sources):

| Field | Notes |
|-------|-------|
| `source` | site key |
| `sourceId` | site's own listing id; `(source, sourceId)` is the dedup key |
| `url` | link back to the source listing — always preserved (the product) |
| `title` | raw listing title |
| `year` | parsed int, nullable |
| `model` | e.g. "Audi TT" |
| `bodyStyle` | Roadster / Coupe / unknown |
| `engine` | e.g. "3.2" / unknown |
| `transmission` | automatic / manual / unknown |
| `mileage` | nullable |
| `price` | asking price or current bid |
| `currency` | |
| `location` | nullable |
| `imageUrl` | nullable |
| `verdict` | MATCH / CANDIDATE (REJECT not stored) |
| `verdictReason` | why the matcher decided as it did |
| `firstSeenAt` / `lastSeenAt` | run timestamps |
| `status` | active / ended |
| `raw` | optional original payload for debugging |

A `run_status` table records per-source outcome (`source`, `startedAt`, `ok`, `count`, `error`) so **"0 matches" is distinguishable from "scraper broke."**

## Phase 0: per-site research spikes (do first)

The access method for each site is unknown until probed. Each spike produces a short findings note **and a saved sample response used as a test fixture**. A scraper's design is only finalized after its spike.

| Site | Hypothesis to confirm | Method |
|------|----------------------|--------|
| eBay | Browse API auth (free dev app token), Motors category IDs, query/filter params, rate limits | eBay API docs + test call |
| Bring a Trailer | JSON/`auctions_json`-style endpoint; is model/body filterable | Browser network inspection |
| Cars & Bids | Internal API vs. must-render-with-Playwright; required auth headers | Browser network inspection |
| CarGurus | Whether Playwright can load results past anti-bot; TT entity/query IDs | Playwright probe |

Best-effort note: CarGurus may resist even Playwright; if so it is documented and marked degraded rather than blocking the rest.

## Error handling

- Per-scraper try/catch in the runner; failures logged with source + reason; other sources continue.
- `run_status` row per source per run separates empty results from breakage.
- Parse/selector drift fails loudly (log which field/selector broke) rather than silently returning `[]`.
- Politeness: real User-Agent, inter-request delays, respect `robots.txt`. Hobby-scale personal use.

## Testing

- **Matcher (highest value):** fixtures for true positives (2005 TT Roadster 3.2 Automatic) and tempting negatives (Coupe, manual, TTS, 2007, non-TT). Assert exact verdicts.
- **Normalization per source:** run each scraper's parser against the Phase 0 saved fixtures; assert normalized `Listing` output. No network in tests.
- **DB layer:** upsert dedup, first/last-seen tracking, ended-marking, against a temp SQLite file.

## Non-goals (YAGNI)

- No notifications (email/push/chat) — the website is the surface.
- No cloud/always-on hosting — local Mac only.
- No accounts/auth on the website — single-user local view.
- No support for cars other than the target vehicle.
- No paid scraping/proxy services.

## Build order

1. Phase 0 research spikes (all four sites) + save fixtures.
2. `core/`: criteria, Listing schema, matcher (+ tests), db layer (+ tests).
3. Runner skeleton with a scraper registry.
4. Scrapers one at a time, easiest-first (eBay → BaT → Cars & Bids → CarGurus), each with fixture-based tests.
5. Site generator.
6. launchd scheduling + docs (how to run manually, how to view the site).
