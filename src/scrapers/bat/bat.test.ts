import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { normalizeBat, type BatResponse } from './bat.js';
import { classify } from '../../core/matcher.js';

const here = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(here, 'fixtures/sample.json'), 'utf8')) as BatResponse;

describe('normalizeBat', () => {
  const rows = normalizeBat(sample);

  it('excludes the sold auction and keeps only the live one', () => {
    // Fixture has a sold 2005 (active:false) and a live 2006 (active:true).
    expect(rows).toHaveLength(1);
    expect(rows[0].sourceId).toBe('116742090');
    expect(rows[0].year).toBe(2006);
  });

  it('extracts url, price, and a full-res image (query stripped)', () => {
    expect(rows[0].url).toContain('bringatrailer.com/listing/');
    expect(rows[0].price).toBe(9200);
    expect(rows[0].imageUrl).not.toContain('?');
  });

  it('detects Roadster body and 3.2 engine from the title', () => {
    expect(rows[0].bodyStyle).toBe('Roadster');
    expect(rows[0].engine).toBe('3.2');
  });

  it('classifies as CANDIDATE (transmission not in the title)', () => {
    // BaT titles rarely state transmission; year+engine+Roadster is strong
    // signal, so the matcher surfaces it as a candidate rather than dropping it.
    expect(rows[0].transmission).toBe('unknown');
    expect(classify(rows[0]).verdict).toBe('CANDIDATE');
  });
});
