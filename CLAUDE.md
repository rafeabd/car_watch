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

## Commands

No build system is set up yet. Once the stack is chosen, document the real commands here (install, run all scrapers, run a single scraper, start the website, test). Do not invent commands before they exist.
