import { describe, it, expect } from 'vitest';
import { openDb } from './db.js';
import type { Listing } from './listing.js';

function makeListing(overrides: Partial<Listing> = {}): Listing {
  return {
    source: 'ebay',
    sourceId: 'abc',
    url: 'https://example.com/abc',
    title: '2005 Audi TT Roadster 3.2',
    year: 2005,
    model: 'Audi TT',
    bodyStyle: 'Roadster',
    engine: '3.2',
    transmission: 'automatic',
    mileage: 60000,
    price: 15000,
    currency: 'USD',
    location: 'CA',
    imageUrl: null,
    verdict: 'MATCH',
    verdictReason: 'all criteria confirmed',
    ...overrides,
  };
}

describe('Db', () => {
  it('upsert reports isNew true then false for the same key', () => {
    const db = openDb(':memory:');
    expect(db.upsertListing(makeListing(), '2026-07-06T00:00:00Z').isNew).toBe(true);
    expect(db.upsertListing(makeListing(), '2026-07-06T01:00:00Z').isNew).toBe(false);
  });

  it('currentMatches returns active listings', () => {
    const db = openDb(':memory:');
    db.upsertListing(makeListing(), '2026-07-06T00:00:00Z');
    const rows = db.currentMatches();
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe('2005 Audi TT Roadster 3.2');
    expect(rows[0].status).toBe('active');
  });

  it('preserves firstSeenAt across updates but refreshes lastSeenAt', () => {
    const db = openDb(':memory:');
    db.upsertListing(makeListing(), '2026-07-06T00:00:00Z');
    db.upsertListing(makeListing({ price: 14000 }), '2026-07-07T00:00:00Z');
    const row = db.currentMatches()[0];
    expect(row.firstSeenAt).toBe('2026-07-06T00:00:00Z');
    expect(row.lastSeenAt).toBe('2026-07-07T00:00:00Z');
    expect(row.price).toBe(14000);
  });

  it('markEnded flips status for ids absent from the active set', () => {
    const db = openDb(':memory:');
    db.upsertListing(makeListing({ sourceId: 'a' }), '2026-07-06T00:00:00Z');
    db.upsertListing(makeListing({ sourceId: 'b' }), '2026-07-06T00:00:00Z');
    db.markEnded('ebay', ['a'], '2026-07-06T02:00:00Z');
    const active = db.currentMatches();
    expect(active.map((r) => r.sourceId)).toEqual(['a']);
  });

  it('records run status rows', () => {
    const db = openDb(':memory:');
    // Should not throw; separate success and failure runs.
    expect(() => {
      db.recordRun('ebay', true, 3, null, '2026-07-06T00:00:00Z');
      db.recordRun('cargurus', false, 0, 'blocked', '2026-07-06T00:00:00Z');
    }).not.toThrow();
  });

  it('round-trips the raw payload', () => {
    const db = openDb(':memory:');
    db.upsertListing(makeListing({ raw: { foo: 'bar' } }), '2026-07-06T00:00:00Z');
    expect(db.currentMatches()[0].raw).toEqual({ foo: 'bar' });
  });
});
