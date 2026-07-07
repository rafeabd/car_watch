# Audi TT Scraper Collection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a TypeScript system that scrapes four auction/marketplace sites for one specific car, stores matches in SQLite, and renders them on a simple local website.

**Architecture:** One-module-per-site scrapers all implement a shared `Scraper` interface and return normalized `Listing[]`. A runner orchestrates them, runs a shared three-verdict matcher, upserts to SQLite (dedup by `(source, sourceId)`), and regenerates a static `index.html`. Scheduled locally via launchd.

**Tech Stack:** Node 20+, TypeScript (ESM), Playwright, `better-sqlite3`, `vitest` for tests, `tsx` for running.

## Global Constraints

- Target car (verbatim): Audi TT, **Roadster** body, year **2004–2006**, **3.2** liter engine, **Automatic** transmission. Manual and Coupe are REJECT.
- Match criteria live in exactly one place (`src/core/criteria.ts`); no scraper re-implements them.
- Every `Listing` preserves the source `url`.
- Dedup key is `(source, sourceId)`.
- Scrapers are isolated: one failing never stops the others.
- Free tooling only — no paid scraping/proxy services.
- No notifications; the website is the only surface.
- Politeness: real User-Agent, request delays, respect `robots.txt`.

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `.nvmrc`

**Interfaces:**
- Produces: npm scripts `test`, `scrape`, `build:site`; ESM + TS toolchain.

- [ ] **Step 1:** Create `package.json` with `"type": "module"`, deps `better-sqlite3`, `playwright`; devDeps `typescript`, `tsx`, `vitest`, `@types/node`, `@types/better-sqlite3`. Scripts: `"test": "vitest run"`, `"scrape": "tsx src/runner.ts"`, `"build:site": "tsx src/site/generate.ts"`.
- [ ] **Step 2:** Create `tsconfig.json` (target ES2022, module NodeNext, moduleResolution NodeNext, strict true, outDir dist, rootDir .).
- [ ] **Step 3:** Create `vitest.config.ts` (node environment).
- [ ] **Step 4:** Create `.gitignore` (`node_modules`, `dist`, `data/*.db`, `site/index.html`, `.env`) and `.nvmrc` (`20`).
- [ ] **Step 5:** Run `npm install` then `npx playwright install chromium`. Expected: installs succeed.
- [ ] **Step 6:** Commit: `chore: scaffold TypeScript project`.

---

### Task 2: Core types — Listing & criteria

**Files:**
- Create: `src/core/criteria.ts`, `src/core/listing.ts`

**Interfaces:**
- Produces:
  - `TARGET` constant: `{ model: 'Audi TT'; body: 'Roadster'; years: readonly [2004,2005,2006]; engine: '3.2'; transmission: 'automatic' }`
  - `type Verdict = 'MATCH' | 'CANDIDATE' | 'REJECT'`
  - `type BodyStyle = 'Roadster' | 'Coupe' | 'unknown'`
  - `type Transmission = 'automatic' | 'manual' | 'unknown'`
  - `interface Listing { source: string; sourceId: string; url: string; title: string; year: number | null; model: string | null; bodyStyle: BodyStyle; engine: string | null; transmission: Transmission; mileage: number | null; price: number | null; currency: string | null; location: string | null; imageUrl: string | null; verdict: Exclude<Verdict,'REJECT'>; verdictReason: string; raw?: unknown }`

- [ ] **Step 1:** Write `src/core/criteria.ts` exporting `TARGET`, `Verdict`, `BodyStyle`, `Transmission` as above.
- [ ] **Step 2:** Write `src/core/listing.ts` exporting the `Listing` interface (verdict/verdictReason set by the matcher, so scrapers produce a `Listing` without those two — see Task 3's `ScrapedListing`).
- [ ] **Step 3:** Commit: `feat: add core Listing type and target criteria`.

---

### Task 3: The matcher (highest-value tests)

**Files:**
- Create: `src/core/matcher.ts`, `src/core/matcher.test.ts`

**Interfaces:**
- Consumes: `TARGET`, `Verdict`, `Listing` from Task 2.
- Produces:
  - `type ScrapedListing = Omit<Listing, 'verdict' | 'verdictReason'>` (what scrapers return)
  - `function classify(l: ScrapedListing): { verdict: Verdict; reason: string }`

Rules: REJECT if any field contradicts (`bodyStyle === 'Coupe'`, `transmission === 'manual'`, `year` present and outside 2004–2006, `model` present and not Audi TT, `engine` present and not '3.2'). MATCH if all five confirmed. Otherwise CANDIDATE when a strong signal is present (year in range AND (engine '3.2' OR model 'Audi TT')). Else REJECT (not enough signal).

- [ ] **Step 1: Write failing tests** in `matcher.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { classify } from './matcher.js';
import type { ScrapedListing } from './matcher.js';

const base: ScrapedListing = {
  source: 't', sourceId: '1', url: 'x', title: '', year: 2005,
  model: 'Audi TT', bodyStyle: 'Roadster', engine: '3.2',
  transmission: 'automatic', mileage: null, price: null,
  currency: null, location: null, imageUrl: null,
};

describe('classify', () => {
  it('MATCH when all criteria confirmed', () => {
    expect(classify(base).verdict).toBe('MATCH');
  });
  it('REJECT a Coupe', () => {
    expect(classify({ ...base, bodyStyle: 'Coupe' }).verdict).toBe('REJECT');
  });
  it('REJECT a manual', () => {
    expect(classify({ ...base, transmission: 'manual' }).verdict).toBe('REJECT');
  });
  it('REJECT wrong year', () => {
    expect(classify({ ...base, year: 2007 }).verdict).toBe('REJECT');
  });
  it('CANDIDATE when body unknown but year+engine right', () => {
    expect(classify({ ...base, bodyStyle: 'unknown' }).verdict).toBe('CANDIDATE');
  });
  it('CANDIDATE when transmission unknown', () => {
    expect(classify({ ...base, transmission: 'unknown' }).verdict).toBe('CANDIDATE');
  });
  it('REJECT when almost no signal (year null, engine unknown)', () => {
    expect(classify({ ...base, year: null, engine: null, model: null }).verdict).toBe('REJECT');
  });
});
```

- [ ] **Step 2: Run** `npx vitest run src/core/matcher.test.ts` — Expected: FAIL (classify not defined).
- [ ] **Step 3: Implement** `src/core/matcher.ts`:

```ts
import { TARGET, type Verdict } from './criteria.js';
import type { Listing } from './listing.js';

export type ScrapedListing = Omit<Listing, 'verdict' | 'verdictReason'>;

export function classify(l: ScrapedListing): { verdict: Verdict; reason: string } {
  const yearOk = l.year !== null && (TARGET.years as readonly number[]).includes(l.year);
  const yearBad = l.year !== null && !(TARGET.years as readonly number[]).includes(l.year);
  const modelBad = l.model !== null && !/audi\s*tt/i.test(l.model);
  const engineBad = l.engine !== null && l.engine !== TARGET.engine;

  if (l.bodyStyle === 'Coupe') return { verdict: 'REJECT', reason: 'Coupe, not Roadster' };
  if (l.transmission === 'manual') return { verdict: 'REJECT', reason: 'manual transmission' };
  if (yearBad) return { verdict: 'REJECT', reason: `year ${l.year} outside 2004-2006` };
  if (modelBad) return { verdict: 'REJECT', reason: 'not an Audi TT' };
  if (engineBad) return { verdict: 'REJECT', reason: `engine ${l.engine} not 3.2` };

  const bodyOk = l.bodyStyle === 'Roadster';
  const transOk = l.transmission === 'automatic';
  const engineOk = l.engine === TARGET.engine;
  const modelOk = l.model !== null && /audi\s*tt/i.test(l.model);
  if (yearOk && bodyOk && transOk && engineOk && modelOk)
    return { verdict: 'MATCH', reason: 'all criteria confirmed' };

  if (yearOk && (engineOk || modelOk))
    return { verdict: 'CANDIDATE', reason: 'strong signal, some fields unconfirmed' };

  return { verdict: 'REJECT', reason: 'insufficient signal' };
}
```

- [ ] **Step 4: Run** `npx vitest run src/core/matcher.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: add three-verdict matcher with tests`.

---

### Task 4: SQLite persistence layer

**Files:**
- Create: `src/core/db.ts`, `src/core/db.test.ts`

**Interfaces:**
- Consumes: `Listing` (Task 2).
- Produces:
  - `function openDb(path: string): Db`
  - `Db.upsertListing(l: Listing, now: string): { isNew: boolean }` — inserts or updates by `(source, sourceId)`; sets `firstSeenAt` on insert, always updates `lastSeenAt`, sets `status='active'`.
  - `Db.markEnded(source: string, activeIds: string[], now: string): void` — sets `status='ended'` for that source's rows whose `sourceId` is not in `activeIds`.
  - `Db.currentMatches(): StoredListing[]` — active rows ordered by `firstSeenAt DESC`.
  - `Db.recordRun(source: string, ok: boolean, count: number, error: string | null, now: string): void`
  - `type StoredListing = Listing & { firstSeenAt: string; lastSeenAt: string; status: 'active'|'ended' }`

- [ ] **Step 1: Write failing tests** covering: upsert returns `isNew:true` first time / `false` second time; `currentMatches` returns inserted row; `markEnded` flips status for absent ids. Use `openDb(':memory:')`.
- [ ] **Step 2: Run** tests — Expected: FAIL.
- [ ] **Step 3: Implement** `db.ts`: create tables `listings` (PK `(source, sourceId)`, columns for every Listing field + `firstSeenAt`, `lastSeenAt`, `status`, `raw` as JSON text) and `runs`. Implement methods with prepared statements. `upsertListing` uses `INSERT ... ON CONFLICT(source, sourceId) DO UPDATE`.
- [ ] **Step 4: Run** tests — Expected: PASS.
- [ ] **Step 5: Commit** `feat: add SQLite persistence layer with tests`.

---

### Task 5: Scraper interface & registry

**Files:**
- Create: `src/scrapers/types.ts`, `src/scrapers/registry.ts`

**Interfaces:**
- Consumes: `ScrapedListing` (Task 3).
- Produces:
  - `interface Scraper { readonly source: string; scrape(): Promise<ScrapedListing[]> }`
  - `const SCRAPERS: Scraper[]` (starts empty; each site task appends its scraper).

- [ ] **Step 1:** Write `types.ts` with the `Scraper` interface.
- [ ] **Step 2:** Write `registry.ts` exporting `SCRAPERS: Scraper[] = []` (populated as scrapers land).
- [ ] **Step 3:** Commit `feat: add scraper interface and registry`.

---

### Task 6: Runner (orchestration)

**Files:**
- Create: `src/runner.ts`, `src/runner.test.ts`

**Interfaces:**
- Consumes: `SCRAPERS`, `classify`, `openDb`.
- Produces: `async function run(db: Db, scrapers: Scraper[], now: string): Promise<void>` — for each scraper: try `scrape()`, classify each, upsert non-REJECT, `markEnded` for that source, `recordRun`; on throw, `recordRun(ok:false)` and continue.

- [ ] **Step 1: Write failing test** with two fake scrapers (one returns a matching listing, one throws); assert the good listing is stored, both runs recorded, no exception propagates.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `run()` with per-scraper try/catch; add a `main()` guarded by `import.meta.url` check that opens `data/listings.db`, runs `SCRAPERS`, then invokes the site generator.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat: add runner with per-scraper isolation`.

---

### Task 7: Static site generator

**Files:**
- Create: `src/site/generate.ts`, `src/site/template.ts`, `src/site/generate.test.ts`

**Interfaces:**
- Consumes: `Db.currentMatches()`.
- Produces: `function renderHtml(rows: StoredListing[]): string`; `generate.ts` writes `site/index.html`.

- [ ] **Step 1: Write failing test** asserting `renderHtml([match, candidate])` contains both titles, both source urls, a "Matches" and a "Candidates" heading.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `template.ts` (semantic HTML: `<main>`, two `<section>`s, cards with image/title/price/source badge/first-seen/link; inline critical CSS via design tokens; escape all dynamic values) and `generate.ts` (open db, `renderHtml`, write file).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat: add static site generator`.

---

### Task 8: Phase 0 research spike — eBay + scraper

**Files:**
- Create: `docs/research/ebay.md`, `src/scrapers/ebay/fixtures/sample.json`, `src/scrapers/ebay/ebay.ts`, `src/scrapers/ebay/ebay.test.ts`
- Modify: `src/scrapers/registry.ts`

**Interfaces:**
- Produces: `class EbayScraper implements Scraper` (source `'ebay'`).

- [ ] **Step 1:** Research eBay Browse API: create a free developer app, obtain an OAuth application (client-credentials) token, confirm the `item_summary/search` endpoint, Motors category, and `q`/`filter` params for "Audi TT". Write findings to `docs/research/ebay.md`. Save a real sample response to `fixtures/sample.json`.
- [ ] **Step 2: Write failing test:** `normalizeEbay(sample)` maps the fixture into `ScrapedListing[]` with correct `sourceId`, `url`, `year`, `title`.
- [ ] **Step 3: Run** — FAIL.
- [ ] **Step 4: Implement** `ebay.ts`: `normalizeEbay(json)` pure function + `EbayScraper.scrape()` that fetches with the token (from `process.env.EBAY_TOKEN`) and calls `normalizeEbay`. Register in `registry.ts`.
- [ ] **Step 5: Run** — PASS.
- [ ] **Step 6: Commit** `feat: add eBay scraper`.

---

### Task 9: Phase 0 spike — Bring a Trailer + scraper

**Files:** `docs/research/bat.md`, `src/scrapers/bat/fixtures/sample.json`, `src/scrapers/bat/bat.ts`, `src/scrapers/bat/bat.test.ts`; modify `registry.ts`.

- [ ] **Step 1:** Inspect BaT for a JSON listings endpoint (network tab on an Audi TT model/search page). Document in `docs/research/bat.md`; save fixture.
- [ ] **Step 2–5:** Same TDD shape as Task 8: failing normalize test → implement `normalizeBat` + `BatScraper.scrape()` (JSON fetch, or Playwright if no JSON endpoint) → pass → register → commit `feat: add Bring a Trailer scraper`.

---

### Task 10: Phase 0 spike — Cars & Bids + scraper

**Files:** `docs/research/carsandbids.md`, `src/scrapers/carsandbids/fixtures/sample.json`, `src/scrapers/carsandbids/carsandbids.ts`, `.test.ts`; modify `registry.ts`.

- [ ] **Step 1:** Inspect Cars & Bids for an internal API; if blocked, plan Playwright rendering of the search results page. Document; save fixture.
- [ ] **Step 2–5:** TDD normalize → implement (`normalizeCarsAndBids` + Playwright `scrape()`) → pass → register → commit `feat: add Cars & Bids scraper`.

---

### Task 11: Phase 0 spike — CarGurus + scraper (best-effort)

**Files:** `docs/research/cargurus.md`, `src/scrapers/cargurus/fixtures/sample.html`, `src/scrapers/cargurus/cargurus.ts`, `.test.ts`; modify `registry.ts`.

- [ ] **Step 1:** Probe whether Playwright can load CarGurus TT search results past anti-bot. Document outcome (works / degraded / blocked) in `docs/research/cargurus.md`; save whatever fixture is obtainable.
- [ ] **Step 2–5:** If reachable: TDD normalize → implement Playwright `scrape()` → pass → register. If blocked: implement a scraper that logs a clear "degraded/blocked" run and returns `[]`, with the finding documented. Commit `feat: add CarGurus scraper (best-effort)`.

---

### Task 12: Scheduling & docs

**Files:** Create `scripts/com.ttv2.scraper.plist`, `README.md`; modify `CLAUDE.md` (fill real commands).

- [ ] **Step 1:** Write a launchd plist running `npm run scrape` on an interval (e.g. every 4 hours), with log paths.
- [ ] **Step 2:** Write `README.md`: install, `npx playwright install chromium`, env vars (`EBAY_TOKEN`), `npm run scrape`, how to view `site/index.html`, `launchctl load` the plist.
- [ ] **Step 3:** Update `CLAUDE.md` Commands section with the now-real commands.
- [ ] **Step 4:** Commit `docs: add scheduling and usage docs`.

---

## Self-Review

- **Spec coverage:** core types ✓ (T2), three-verdict matcher ✓ (T3), dedup/first-last-seen/ended DB ✓ (T4), scraper isolation ✓ (T5,T6), run_status ✓ (T4,T6), Matches/Candidates site ✓ (T7), Phase 0 spikes + fixtures per site ✓ (T8–11), politeness/env ✓ (T8,T12), scheduling ✓ (T12). No gaps.
- **Placeholders:** scraper internals are intentionally research-gated, but each has concrete deliverables (findings doc + fixture + fixture-tested normalizer) — not TBDs.
- **Type consistency:** `ScrapedListing = Omit<Listing,'verdict'|'verdictReason'>` used consistently; `classify`, `openDb`, `Scraper`, `SCRAPERS` names stable across tasks.
