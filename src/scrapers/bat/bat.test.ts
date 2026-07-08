import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { normalizeBat, extractLiveAuctions, type BatResponse } from './bat.js';
import { classify } from '../../core/matcher.js';

const here = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(here, 'fixtures/sample.json'), 'utf8')) as BatResponse;

describe('extractLiveAuctions', () => {
  it('parses the auctionsCurrentInitialData blob from page HTML', () => {
    const html = `<script>var x=1; auctionsCurrentInitialData = {"items":[{"id":7,"title":"t"}]}; var y=2;</script>`;
    expect(extractLiveAuctions(html).items).toHaveLength(1);
  });
  it('returns empty when the blob is absent', () => {
    expect(extractLiveAuctions('<html>nothing</html>').items).toEqual([]);
  });
});

describe('normalizeBat', () => {
  const rows = normalizeBat(sample);

  it('keeps only Audi TT lots, dropping the non-TT auction', () => {
    // Fixture: 2 live TTs + 1 live Porsche. The Porsche is filtered by keyword.
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => /audi tt/i.test(r.title))).toBe(true);
  });

  it('extracts url, current bid, and a full-res image (query stripped)', () => {
    const r2006 = rows.find((r) => r.year === 2006)!;
    expect(r2006.url).toContain('2006-audi-tt-roadster-12');
    expect(r2006.price).toBe(4800);
    expect(r2006.imageUrl).not.toContain('?');
  });

  it('the live 2006 3.2 Roadster is a CANDIDATE (transmission not in title)', () => {
    const r2006 = rows.find((r) => r.year === 2006)!;
    expect(r2006.bodyStyle).toBe('Roadster');
    expect(r2006.engine).toBe('3.2');
    expect(r2006.transmission).toBe('unknown');
    expect(classify(r2006).verdict).toBe('CANDIDATE');
  });

  it('the live 2002 manual TT is REJECTED (out of year range + manual)', () => {
    const r2002 = rows.find((r) => r.year === 2002)!;
    expect(classify(r2002).verdict).toBe('REJECT');
  });
});
