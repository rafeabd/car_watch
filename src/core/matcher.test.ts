import { describe, it, expect } from 'vitest';
import { classify, type ScrapedListing } from './matcher.js';

const base: ScrapedListing = {
  source: 't',
  sourceId: '1',
  url: 'https://example.com/1',
  title: '2005 Audi TT Roadster 3.2 quattro',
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
};

describe('classify', () => {
  it('MATCH when all criteria confirmed', () => {
    expect(classify(base).verdict).toBe('MATCH');
  });

  it('REJECT a Coupe', () => {
    expect(classify({ ...base, bodyStyle: 'Coupe' }).verdict).toBe('REJECT');
  });

  it('REJECT a manual', () => {
    expect(classify({ ...base, transmission: 'manual' }).verdict).toBe('REJECT');
  });

  it('REJECT a year outside 2004-2006', () => {
    expect(classify({ ...base, year: 2007 }).verdict).toBe('REJECT');
    expect(classify({ ...base, year: 2003 }).verdict).toBe('REJECT');
  });

  it('REJECT a non-TT model', () => {
    expect(classify({ ...base, model: 'Audi A4' }).verdict).toBe('REJECT');
  });

  it('REJECT an engine that is not 3.2', () => {
    expect(classify({ ...base, engine: '1.8' }).verdict).toBe('REJECT');
  });

  it('CANDIDATE when body unknown but year+engine right', () => {
    expect(classify({ ...base, bodyStyle: 'unknown' }).verdict).toBe('CANDIDATE');
  });

  it('CANDIDATE when transmission unknown', () => {
    expect(classify({ ...base, transmission: 'unknown' }).verdict).toBe('CANDIDATE');
  });

  it('CANDIDATE when engine unknown but year+model right', () => {
    expect(classify({ ...base, engine: null, bodyStyle: 'unknown' }).verdict).toBe('CANDIDATE');
  });

  it('REJECT when almost no signal (year null, engine+model unknown)', () => {
    expect(
      classify({ ...base, year: null, engine: null, model: null, bodyStyle: 'unknown' }).verdict,
    ).toBe('REJECT');
  });

  it('always returns a human-readable reason', () => {
    expect(classify(base).reason.length).toBeGreaterThan(0);
    expect(classify({ ...base, bodyStyle: 'Coupe' }).reason).toMatch(/coupe/i);
  });
});
