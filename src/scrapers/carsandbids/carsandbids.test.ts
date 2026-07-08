import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { normalizeCarsAndBids, type CabResponse } from './carsandbids.js';
import { classify } from '../../core/matcher.js';

const here = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(here, 'fixtures/sample.json'), 'utf8')) as CabResponse;

describe('normalizeCarsAndBids', () => {
  const rows = normalizeCarsAndBids(sample);

  it('keeps only the live auction, dropping the two sold lots', () => {
    // Fixture: 1 live 2005 3.2 Roadster auto + 2 sold near-misses.
    expect(rows).toHaveLength(1);
    expect(rows[0].sourceId).toBe('Kp7Live2');
  });

  it('builds the auction URL and maps mileage/current bid', () => {
    expect(rows[0].url).toBe('https://carsandbids.com/auctions/Kp7Live2');
    expect(rows[0].mileage).toBe(58300);
    expect(rows[0].price).toBe(14250);
  });

  it('maps the automatic transmission code and detects 3.2 Roadster', () => {
    expect(rows[0].transmission).toBe('automatic');
    expect(rows[0].engine).toBe('3.2');
    expect(rows[0].bodyStyle).toBe('Roadster');
  });

  it('the live listing is a MATCH', () => {
    expect(classify(rows[0]).verdict).toBe('MATCH');
  });
});

describe('normalizeCarsAndBids rejects near-misses when they are live', () => {
  it('REJECTS a manual Roadster and a 3.2 Coupe if they were live', () => {
    // Force the two near-misses live to confirm the matcher still rejects them.
    const forcedLive = {
      auctions: (sample.auctions ?? []).map((a) => ({ ...a, status: 'live' })),
    };
    const rows = normalizeCarsAndBids(forcedLive);
    const manualRoadster = rows.find((r) => r.sourceId === 'rjj0JJDX');
    const coupe = rows.find((r) => r.sourceId === '9eOR2nD8');
    expect(classify(manualRoadster!).verdict).toBe('REJECT');
    expect(classify(coupe!).verdict).toBe('REJECT');
  });
});
