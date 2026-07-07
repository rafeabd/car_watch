import { classify } from './core/matcher.js';
import { openDb, type Db } from './core/db.js';
import type { Scraper } from './scrapers/types.js';
import type { Listing } from './core/listing.js';

/**
 * Run every scraper in isolation, classify results, persist non-REJECT
 * listings, mark ended ones, and record per-source run status. A scraper that
 * throws is logged and recorded as a failed run; the others still run.
 */
export async function run(db: Db, scrapers: Scraper[], now: string): Promise<void> {
  for (const scraper of scrapers) {
    try {
      const scraped = await scraper.scrape();
      const kept: Listing[] = [];
      for (const s of scraped) {
        const { verdict, reason } = classify(s);
        if (verdict === 'REJECT') continue;
        kept.push({ ...s, verdict, verdictReason: reason });
      }

      let newCount = 0;
      for (const listing of kept) {
        const { isNew } = db.upsertListing(listing, now);
        if (isNew) newCount++;
      }
      db.markEnded(
        scraper.source,
        kept.map((l) => l.sourceId),
        now,
      );
      db.recordRun(scraper.source, true, kept.length, null, now);
      console.log(`[${scraper.source}] ok: ${kept.length} kept (${newCount} new)`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      db.recordRun(scraper.source, false, 0, message, now);
      console.error(`[${scraper.source}] FAILED: ${message}`);
    }
  }
}

/** Entry point used by `npm run scrape` and the launchd job. */
async function main(): Promise<void> {
  const { SCRAPERS } = await import('./scrapers/registry.js');
  const { generateSite } = await import('./site/generate.js');
  const db = openDb('data/listings.db');
  const now = new Date().toISOString();
  try {
    await run(db, SCRAPERS, now);
    generateSite(db);
    console.log('Site regenerated at site/index.html');
  } finally {
    db.close();
  }
}

// Run main() only when invoked directly (not when imported by tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
