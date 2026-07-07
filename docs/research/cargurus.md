# CarGurus — Research Findings

**Verdict:** Hardest. Protected by **DataDome**. Best-effort only — reliably blocked headless/datacenter; intermittently workable from a home (residential) IP with a real browser. No paid tooling per project constraints.

## Anti-bot reality

Confirmed `HTTP 403` with `server: DataDome`, `x-datadome: protected` on plain requests. DataDome scores every request in <2ms on TLS/JA3 + browser fingerprint + IP reputation, and detects Playwright via the `Runtime.enable` CDP leak. The internal JSON endpoint is **also** behind DataDome — the browser is unavoidable.

- Headless + datacenter IP → **near-100% blocked**.
- Headed real Chromium + **home IP** + human pacing + persisted `datadome` cookie → **intermittent success**. This is the free-tooling ceiling.

## Access method (best-effort, implemented)

Model entity: **`d32`** = Audi TT. Seed a browser session at the SEO page, then read data:

```
https://www.cargurus.com/Cars/l-Used-Audi-TT-d32
```

Internal JSON (inherits the browser's cookies/fingerprint via `page.request.post`):

```
POST https://www.cargurus.com/Cars/inventorylisting/ajaxFetchSubsetInventoryListing.action
  selectedEntity=d32&startYear=2004&endYear=2006&transmission=A&distance=50000&zip=10001&page=1
```

Cleanest DOM path is reading `window.__PREFLIGHT__` (same `listings[]` shape). We try `__PREFLIGHT__` first, then the ajax endpoint.

**Unresolved:** exact trim `t`-code for "3.2 quattro Roadster" isn't publicly indexed. We query model `d32` + year + `transmission=A` and filter client-side on `trimName ~ "3.2 quattro"` + body = Roadster/Convertible via the matcher.

## Degraded-state logging

On 403/429 or a challenge, the scraper logs a structured warning `{source:"cargurus", vendor:"datadome", status, reason, action:"backoff"}` and returns `[]`, so a **block is distinguishable from genuinely-empty results** in the run log. This is expected behavior, not a bug.

## Fields → normalized (`listings[]`)

`id`→sourceId (+`#listing=` URL) · `carYear`+`makeName`+`modelName`+`trimName`→title · `bodyTypeName`/`trimName`→body · `trimName`→engine · `transmission`(A/M)→transmission · `mileage`→mileage · `price`→price · `mainPictureUrl`→image · `sellerCity,sellerRegion`→location.

Implemented in `src/scrapers/cargurus/cargurus.ts`.
