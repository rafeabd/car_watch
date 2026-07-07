import { describe, it, expect } from 'vitest';
import { renderHtml } from './template.js';
import type { StoredListing } from '../core/db.js';

function stored(overrides: Partial<StoredListing> = {}): StoredListing {
  return {
    source: 'ebay',
    sourceId: '1',
    url: 'https://example.com/match',
    title: '2005 Audi TT Roadster 3.2',
    year: 2005,
    model: 'Audi TT',
    bodyStyle: 'Roadster',
    engine: '3.2',
    transmission: 'automatic',
    mileage: null,
    price: 15000,
    currency: 'USD',
    location: null,
    imageUrl: null,
    verdict: 'MATCH',
    verdictReason: 'all criteria confirmed',
    firstSeenAt: '2026-07-06T00:00:00Z',
    lastSeenAt: '2026-07-06T00:00:00Z',
    status: 'active',
    ...overrides,
  };
}

describe('renderHtml', () => {
  it('renders Matches and Candidates sections with titles and links', () => {
    const html = renderHtml([
      stored(),
      stored({ sourceId: '2', url: 'https://example.com/candidate', title: 'Audi TT 3.2 needs review', verdict: 'CANDIDATE' }),
    ]);
    expect(html).toContain('Matches');
    expect(html).toContain('Candidates');
    expect(html).toContain('https://example.com/match');
    expect(html).toContain('https://example.com/candidate');
    expect(html).toContain('2005 Audi TT Roadster 3.2');
  });

  it('escapes dynamic values to prevent HTML injection', () => {
    const html = renderHtml([stored({ title: '<script>alert(1)</script>' })]);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('shows empty notes when a section has no rows', () => {
    const html = renderHtml([]);
    expect(html).toContain('No confirmed matches right now.');
    expect(html).toContain('No candidates right now.');
  });
});
