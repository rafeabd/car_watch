# Cars & Bids — Research Findings

**Verdict:** Moderate. Clean internal JSON API, but reachable **only through a browser** (Cloudflare + signed requests). Playwright currently works with no stealth plugins.

## Access method

Internal endpoint the SPA calls:

```
GET https://carsandbids.com/v2/autos/auctions
    ?make_slug=audi&model_slug=tt&status=closed&limit=30
    &timestamp={ms}&signature={hmac}
```

- Live auctions: `?sort=1&make_slug=audi&model_slug=tt` (TT often has 0 live).
- Past/sold: `?status=closed&make_slug=audi&model_slug=tt`.

**You cannot call it directly:** the `signature` is an HMAC from the site's JS, and Cloudflare blocks non-browser TLS fingerprints (plain `fetch` → 403 "Just a moment..."). 

## Recommended approach (implemented)

Drive the search SPA in Playwright and **intercept** the auctions XHR — the search URL `/search/audi/tt` makes the SPA sign + fire the request; we just grab the JSON response. No signature forging.

Anti-bot: default headless Chromium currently passes (even reporting `HeadlessChrome`). Harden if it tightens: realistic UA (set), consistent locale, human pacing, reuse warmed `cf_clearance` context, or headed mode.

## Field encoding gotcha

`transmission` is numeric: **1 = Automatic, 2 = Manual**. Engine ("3.2") and body (Roadster vs Coupe) live only in `title` + `sub_title` text — parse them. Price: `sale_amount` when sold, else `current_bid` (whole dollars). URL: `https://carsandbids.com/auctions/{id}` (slug optional).

## Fields → normalized (`auctions[]`)

`id`→sourceId · title→title+parsed year/body/engine · `transmission`(1/2)→transmission · `mileage`("93,000 Miles")→mileage · `sale_amount`/`current_bid`→price · `main_photo.base_url+path`→image · `location`→location.

Implemented in `src/scrapers/carsandbids/carsandbids.ts`. The saved fixture (a manual Roadster + a 3.2 Coupe) doubles as negative-case tests — the matcher correctly REJECTs both.
