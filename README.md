# TTv2 — Audi TT Roadster Hunt

Scrapers that hunt four auction/marketplace sites for **one specific car** — a
2004–2006 Audi TT quattro **Roadster**, 3.2 liter, **Automatic** — and show the
current matches on a simple local website, each linking back to its listing.

Runs on a schedule on your Mac, stores results in SQLite, and regenerates a
static page. No accounts, no notifications, no paid services.

## How it works

```
launchd (every 4h) ─▶ runner ─▶ [ eBay · BaT · Cars&Bids · CarGurus ]
                                   normalize ─▶ matcher ─▶ SQLite ─▶ site/index.html
```

- **Matcher** gives each listing a verdict: **MATCH** (all criteria confirmed),
  **CANDIDATE** (strong signal, a field unconfirmed), or REJECT (dropped). The
  site shows Matches, then Candidates — so a real car is never dropped for a
  missing field.
- **SQLite** dedupes by `(source, sourceId)`, tracks first/last-seen, and marks
  vanished listings `ended`. New cars just appear on the site.

Per-site access details are in [`docs/research/`](docs/research). Design and
plan are in [`docs/superpowers/`](docs/superpowers).

## Setup

```bash
npm install
npx playwright install chromium   # for Cars & Bids and CarGurus
```

### eBay credentials (required for the eBay source)

eBay needs free developer credentials:

1. Create an account at [developer.ebay.com](https://developer.ebay.com).
2. **Your Account → Application Keys →** generate a **Production** keyset.
3. Export the App ID / Cert ID (the runner mints a token automatically):

```bash
export EBAY_CLIENT_ID=your_app_id
export EBAY_CLIENT_SECRET=your_cert_id
```

The other three sources need no credentials. Without eBay creds, the eBay
scraper records a failed run and the others still work.

## Usage

```bash
npm run scrape        # run all scrapers, update the DB, regenerate the site
npm run build:site    # regenerate site/index.html from the DB without scraping
npm test              # run the test suite
npm run typecheck     # tsc --noEmit
```

View results: open `site/index.html` in a browser.

## Schedule it (macOS launchd)

1. Edit `scripts/com.ttv2.scraper.plist` — set the node path (`which node`), the
   project path, and your eBay credentials.
2. Install:

```bash
cp scripts/com.ttv2.scraper.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.ttv2.scraper.plist
```

Runs every 4 hours while your Mac is awake. Logs: `data/scrape.*.log`. Unload
with `launchctl unload ~/Library/LaunchAgents/com.ttv2.scraper.plist`.

## Site difficulty (see `docs/research/`)

| Source | Access | Notes |
|--------|--------|-------|
| eBay | Official Browse API | Robust; needs free credentials |
| Bring a Trailer | Public JSON endpoint | Plain HTTP, no browser |
| Cars & Bids | Internal JSON via Playwright | Cloudflare; browser required |
| CarGurus | Playwright, best-effort | DataDome; may be blocked — logs a degraded state |

## Adding a source

Implement the `Scraper` interface (`src/scrapers/types.ts`) in a new module and
append it to `src/scrapers/registry.ts`. Reuse the shared parsers in
`src/core/parse.ts`. The matcher and DB are untouched — that's the point.
