# Bring a Trailer — Research Findings

**Verdict:** Easy. Plain HTTP, no browser, no auth. **But you must read the right data source.**

## ⚠️ Critical: two different data sources

- `wp-json/.../listings-filter` (POST) = the **COMPLETED-sales archive**. It returns
  only ended/sold auctions and **never contains live cars** — even a currently-live
  re-listing shows up here as its *previous* sold record. Do **not** use this for a
  "cars I can buy" hunt. (This was our original bug: it returned 38 sold cars.)
- **`auctionsCurrentInitialData`** — a JSON blob embedded in the **`/auctions/`**
  page HTML. This is ALL currently-live auctions site-wide (~1000 at a time). This
  is the correct source for live listings.

## Access method (live auctions — implemented)

```
GET https://bringatrailer.com/auctions/     (plain fetch, normal User-Agent, HTTP 200)
```

Then extract and parse:

```js
html.match(/auctionsCurrentInitialData\s*=\s*(\{[\s\S]*?\});/)  // JSON.parse group 1
```

`data.items` is every live auction (all makes). Filter to Audi TT by
`item.keyword_pages.includes(12435102)` (`12435102` = Audi TT model id). Live items
have `sold_text: ""`; year/body/engine come from the `title`. Year/transmission
filtering is left to the matcher.

## What the API does NOT filter

Drivetrain / transmission / engine / body. Do that **client-side** from the `title` — BaT titles are very consistent, e.g. `"Original-Owner 2005 Audi TT Roadster 3.2 Quattro"`. Transmission is rarely in the title, so it stays `unknown` → matcher yields **CANDIDATE** (intended).

## Active vs ended

`item.active` (bool); `item.sold_text` starts with `"Sold for"` when actually sold. `item.year` is often `null` in this response — parse year from the title (fallback implemented).

## Fields → normalized (`items[]`)

`id`→sourceId · `url`→url · `current_bid`→price · `thumbnail_url` (strip `?...`)→image · `title`→title + parsed year/body/engine.

Implemented in `src/scrapers/bat/bat.ts`.
