import { describe, it, expect } from 'vitest';
import { run } from './runner.js';
import { openDb } from './core/db.js';
import type { Scraper } from './scrapers/types.js';
import type { ScrapedListing } from './core/matcher.js';

function scraped(overrides: Partial<ScrapedListing> = {}): ScrapedListing {
  return {
    source: 'good',
    sourceId: '1',
    url: 'https://example.com/1',
    title: '2005 Audi TT Roadster 3.2 automatic',
    year: 2005,
    model: 'Audi TT',
    bodyStyle: 'Roadster',
    engine: '3.2',
    transmission: 'automatic',
    mileage: null,
    price: null,
    currency: null,
    location: null,
    imageUrl: null,
    ...overrides,
  };
}

const goodScraper: Scraper = {
  source: 'good',
  scrape: async () => [scraped(), scraped({ sourceId: '2', bodyStyle: 'Coupe' })],
};

const throwingScraper: Scraper = {
  source: 'broken',
  scrape: async () => {
    throw new Error('network down');
  },
};

describe('run', () => {
  it('stores matches, drops REJECTs, and one scraper failing does not stop others', async () => {
    const db = openDb(':memory:');
    await expect(run(db, [goodScraper, throwingScraper], '2026-07-06T00:00:00Z')).resolves.toBeUndefined();

    const rows = db.currentMatches();
    // Only the matching Roadster is stored; the Coupe is REJECTed.
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe('good');
    expect(rows[0].sourceId).toBe('1');
  });

  it('does not throw when a scraper throws', async () => {
    const db = openDb(':memory:');
    await expect(run(db, [throwingScraper], '2026-07-06T00:00:00Z')).resolves.toBeUndefined();
    expect(db.currentMatches()).toHaveLength(0);
  });
});
