# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Goal

A collection of web scrapers that hunt car-listing sites for **one specific car**, plus the simplest possible website that displays matching listings with a link back to each source listing.

> **Status:** Greenfield. As of this writing the repo is empty — no scaffolding exists yet. The "Architecture" section below is the intended shape, not a description of existing code. Update this file as real structure lands.

## The Target Vehicle (the single source of truth)

Every scraper exists to find this exact car. These criteria are the filter — treat them as domain constants, not magic values, and centralize them so all scrapers share one definition.

| Attribute | Requirement |
|-----------|-------------|
| Make / Model | Audi TT |
| Variant | quattro **Roadster** (convertible, not the Coupe) |
| Year | 2004, 2005, or 2006 |
| Engine | 3.2 liter VR6 |
| Transmission | **Automatic** (DSG / S tronic) — manual does not match |

Matching notes that trip up naive filters:
- The 3.2 VR6 is the only TT trim that came with the DSG automatic in this era, so `3.2` + `automatic` is a strong signal, but always confirm **Roadster** (many listings are the Coupe).
- Titles are inconsistent: "TT 3.2", "TTS", "TT quattro", "3.2 V6" all appear. Parse the body/spec fields, don't trust the title alone.
- Reject manual-transmission cars explicitly — they are common and will pollute results.

## Architecture (intended)

The system is two decoupled halves connected by a shared data store:

1. **Scrapers** — one module per source site (e.g. one for each marketplace). Each scraper:
   - Fetches/paginates its source, parses listings into a **common normalized listing shape**, and applies the shared match filter above.
   - Is isolated: a failure or markup change in one source must not break the others.
   - Emits normalized records to the shared store; never writes site-specific formats downstream.
2. **Store** — the normalized listings that survived the filter, keyed to dedupe across sources and across re-runs (same car re-listed should not appear twice).
3. **Website** — reads from the store and renders a minimal list of matches, each linking out to the original listing URL. Deliberately simple; the value is the curated match, not the UI.

Key design rules for this project:
- **Normalize before you filter.** Every source funnels into one listing schema; the match logic runs once against that schema, not per-scraper. This is what keeps "one more site" cheap to add.
- **The match criteria live in exactly one place.** Adding a source must not mean re-copying the year/engine/transmission/body checks.
- **Scrapers are additive.** The whole point is a *collection* — adding source N+1 should touch only its own module plus a registry entry, nothing else.
- **Preserve the source URL** on every record — the link back to the listing is the product.

## Scraping Conventions

- Be a polite client: respect `robots.txt`, rate-limit requests, and set a real User-Agent. These are hobby scrapers for personal use, not a crawl fleet.
- Expect markup to drift. Fail loudly per-source (log which selector/site broke) rather than silently returning zero matches — a scraper returning `[]` should be distinguishable from a scraper that's broken.
- Prefer a site's JSON/API endpoints or structured data over HTML scraping when available; they change less often.

## Stack

TypeScript/Node (ESM), Playwright for JS/bot-protected sites, SQLite via `better-sqlite3`, Vitest, `tsx` to run. Runs locally; scheduled via launchd (`scripts/com.ttv2.scraper.plist`).

## Commands

```bash
npm install && npx playwright install chromium   # first-time setup
npm run scrape            # run all scrapers → DB → regenerate site/index.html
npm run build:site        # regenerate the site from the DB without scraping
npm test                  # full test suite (vitest)
npx vitest run src/core/matcher.test.ts   # run a single test file
npm run typecheck         # tsc --noEmit
```

eBay needs free credentials (`EBAY_CLIENT_ID` + `EBAY_CLIENT_SECRET`); see `README.md`. The other three sources need none.

## Where things live

- `src/core/` — the engine: `criteria.ts` (the single target-car definition), `matcher.ts` (three-verdict MATCH/CANDIDATE/REJECT), `parse.ts` (shared title parsers every scraper reuses), `db.ts` (SQLite dedup + first/last-seen + ended tracking).
- `src/scrapers/<site>/` — one folder per source: a pure `normalize*()` function (unit-tested against `fixtures/sample.json`) plus a `*Scraper` class implementing `Scraper`. Registered in `registry.ts`.
- `src/runner.ts` — orchestration with per-scraper isolation; `src/site/` — static generator.
- `docs/research/` — per-site access findings (endpoints, auth, anti-bot). Read the relevant one before touching a scraper.

## Key invariants (don't break these)

- Match criteria live only in `src/core/criteria.ts` + `matcher.ts` — scrapers never re-implement them; they return normalized listings and let the runner classify.
- Scraper normalizers are pure and tested against saved fixtures — no network in tests.
- Dedup key is `(source, sourceId)`; every listing keeps its source `url`.
- CarGurus is best-effort (DataDome); a blocked run logs a structured degraded state and returns `[]` — that is expected, not a failure to "fix."
- **Current listings only.** Normalizers emit only currently-purchasable cars: BaT keeps `active === true`, Cars & Bids keeps `status === 'live'`, eBay/CarGurus return live inventory by default. Sold/ended lots are dropped so the site only shows cars you can actually buy. For the auction sources this often means zero current results — that's correct, not a bug; eBay and CarGurus are the steady current-inventory sources.
