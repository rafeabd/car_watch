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

  it('maps both auctions', () => {
    expect(rows).toHaveLength(2);
  });

  it('builds the auction URL from the id and maps mileage/price', () => {
    expect(rows[0].url).toBe('https://carsandbids.com/auctions/rjj0JJDX');
    expect(rows[0].mileage).toBe(93000);
    expect(rows[0].price).toBe(7500);
  });

  it('maps transmission codes (2=manual, 1=automatic)', () => {
    expect(rows[0].transmission).toBe('manual');
    expect(rows[1].transmission).toBe('automatic');
  });

  it('REJECTS the manual Roadster (right body, wrong transmission)', () => {
    expect(rows[0].bodyStyle).toBe('Roadster');
    expect(classify(rows[0]).verdict).toBe('REJECT');
  });

  it('REJECTS the 3.2 automatic Coupe (right engine/trans, wrong body)', () => {
    expect(rows[1].bodyStyle).toBe('Coupe');
    expect(rows[1].engine).toBe('3.2');
    expect(classify(rows[1]).verdict).toBe('REJECT');
  });
});
