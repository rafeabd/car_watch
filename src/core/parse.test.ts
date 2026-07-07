import { describe, it, expect } from 'vitest';
import {
  parseYear,
  parseBodyStyle,
  parseTransmission,
  parseEngine,
  isAudiTt,
  parsePrice,
  parseMileage,
} from './parse.js';

describe('parseYear', () => {
  it('extracts a model year from a title', () => {
    expect(parseYear('2005 Audi TT Roadster 3.2 quattro')).toBe(2005);
  });
  it('returns null when no year present', () => {
    expect(parseYear('Audi TT Roadster')).toBeNull();
  });
});

describe('parseBodyStyle', () => {
  it('detects Roadster and its synonyms', () => {
    expect(parseBodyStyle('TT Roadster')).toBe('Roadster');
    expect(parseBodyStyle('Audi TT Convertible')).toBe('Roadster');
    expect(parseBodyStyle('TT Cabriolet')).toBe('Roadster');
  });
  it('detects Coupe', () => {
    expect(parseBodyStyle('2005 Audi TT Coupe')).toBe('Coupe');
  });
  it('is unknown when unspecified', () => {
    expect(parseBodyStyle('2005 Audi TT 3.2 quattro')).toBe('unknown');
  });
});

describe('parseTransmission', () => {
  it('detects automatic variants (DSG, tiptronic, S tronic)', () => {
    expect(parseTransmission('TT 3.2 DSG')).toBe('automatic');
    expect(parseTransmission('Audi TT S tronic')).toBe('automatic');
    expect(parseTransmission('automatic transmission')).toBe('automatic');
  });
  it('detects manual', () => {
    expect(parseTransmission('6-speed manual')).toBe('manual');
  });
  it('treats explicit manual as the winning signal when both appear', () => {
    expect(parseTransmission('manual, not automatic')).toBe('manual');
  });
  it('is unknown when unspecified', () => {
    expect(parseTransmission('2005 Audi TT Roadster')).toBe('unknown');
  });
});

describe('parseEngine', () => {
  it('detects the 3.2 VR6', () => {
    expect(parseEngine('Audi TT 3.2 quattro')).toBe('3.2');
    expect(parseEngine('TT VR6')).toBe('3.2');
  });
  it('detects the 1.8T', () => {
    expect(parseEngine('Audi TT 1.8T')).toBe('1.8');
  });
  it('is null when unspecified', () => {
    expect(parseEngine('Audi TT Roadster quattro')).toBeNull();
  });
});

describe('isAudiTt', () => {
  it('recognizes an Audi TT', () => {
    expect(isAudiTt('2005 Audi TT Roadster')).toBe(true);
  });
  it('rejects other models', () => {
    expect(isAudiTt('2005 Audi A4')).toBe(false);
  });
});

describe('parsePrice', () => {
  it('parses formatted strings and numbers', () => {
    expect(parsePrice('$15,000')).toBe(15000);
    expect(parsePrice('USD 22,500')).toBe(22500);
    expect(parsePrice(18000)).toBe(18000);
  });
  it('returns null for empty', () => {
    expect(parsePrice(null)).toBeNull();
    expect(parsePrice('')).toBeNull();
  });
});

describe('parseMileage', () => {
  it('parses "60,000 miles" and "60k"', () => {
    expect(parseMileage('60,000 miles')).toBe(60000);
    expect(parseMileage('60k mi')).toBe(60000);
    expect(parseMileage(72000)).toBe(72000);
  });
  it('returns null for empty', () => {
    expect(parseMileage(null)).toBeNull();
  });
});
