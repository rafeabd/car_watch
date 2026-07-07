# Bring a Trailer — Research Findings

**Verdict:** Easy. Public WordPress JSON REST API. No browser, no auth.

## Access method

```
POST https://bringatrailer.com/wp-json/bringatrailer/1.0/data/listings-filter
Content-Type: application/json
```

This is the same endpoint the site's front-end calls. **Use JSON POST** (the GET/form-encoded variants reject `base_filter`/`per_page`). Plain `fetch` with a normal User-Agent returns HTTP 200 — no Cloudflare, no JS execution needed.

Verified body for our car:

```json
{
  "page": 1, "per_page": 36, "get_items": 1,
  "minimum_year": 2004, "maximum_year": 2006, "sort": "td",
  "base_filter": { "keyword_pages": [12435102], "items_type": "model" }
}
```

`12435102` is the **Audi TT keyword-page id** (from `base_filter.keyword_pages` in the `auctionsCompletedInitialData` blob on `/audi/tt/`). Response top-level: `items[]`, `items_total`, `pages_total`, `page_current`. Paginate until `page_current === pages_total`.

## What the API does NOT filter

Drivetrain / transmission / engine / body. Do that **client-side** from the `title` — BaT titles are very consistent, e.g. `"Original-Owner 2005 Audi TT Roadster 3.2 Quattro"`. Transmission is rarely in the title, so it stays `unknown` → matcher yields **CANDIDATE** (intended).

## Active vs ended

`item.active` (bool); `item.sold_text` starts with `"Sold for"` when actually sold. `item.year` is often `null` in this response — parse year from the title (fallback implemented).

## Fields → normalized (`items[]`)

`id`→sourceId · `url`→url · `current_bid`→price · `thumbnail_url` (strip `?...`)→image · `title`→title + parsed year/body/engine.

Implemented in `src/scrapers/bat/bat.ts`.
