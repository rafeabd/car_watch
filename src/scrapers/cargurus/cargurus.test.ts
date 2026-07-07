import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { normalizeCarGurus, type CarGurusResponse } from './cargurus.js';
import { classify } from '../../core/matcher.js';

const here = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(here, 'fixtures/sample.json'), 'utf8')) as CarGurusResponse;

describe('normalizeCarGurus', () => {
  const rows = normalizeCarGurus(sample);

  it('maps both fixture items', () => {
    expect(rows).toHaveLength(2);
  });

  it('extracts id, url, year, and title', () => {
    expect(rows[0].sourceId).toBe('412873366');
    expect(rows[0].url).toContain('412873366');
    expect(rows[0].year).toBe(2005);
    expect(rows[0].title).toContain('Audi TT');
  });

  it('maps Convertible/Roadster trim to Roadster body', () => {
    expect(rows[0].bodyStyle).toBe('Roadster');
  });

  it('maps transmission code A to automatic and detects the 3.2', () => {
    expect(rows[0].transmission).toBe('automatic');
    expect(rows[0].engine).toBe('3.2');
  });

  it('produces listings the matcher accepts as MATCH', () => {
    for (const row of rows) {
      expect(classify(row).verdict).toBe('MATCH');
    }
  });
});
