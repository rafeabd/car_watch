import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { normalizeEbay, type EbaySearchResponse } from './ebay.js';
import { classify } from '../../core/matcher.js';

const here = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(here, 'fixtures/sample.json'), 'utf8')) as EbaySearchResponse;

describe('normalizeEbay', () => {
  const rows = normalizeEbay(sample);

  it('maps both fixture items', () => {
    expect(rows).toHaveLength(2);
  });

  it('uses legacyItemId as sourceId and itemWebUrl as the link', () => {
    expect(rows[0].sourceId).toBe('256123456789');
    expect(rows[0].url).toBe('https://www.ebay.com/itm/256123456789');
  });

  it('parses year, body, engine, and transmission from the title', () => {
    expect(rows[0].year).toBe(2005);
    expect(rows[0].bodyStyle).toBe('Roadster');
    expect(rows[0].engine).toBe('3.2');
    expect(rows[0].transmission).toBe('automatic');
  });

  it('parses price as a number from the string value', () => {
    expect(rows[0].price).toBe(14995);
    expect(rows[0].currency).toBe('USD');
  });

  it('uses currentBidPrice for auction items', () => {
    expect(rows[1].price).toBe(9200);
  });

  it('produces listings the matcher accepts as MATCH', () => {
    for (const row of rows) {
      expect(classify(row).verdict).toBe('MATCH');
    }
  });
});
