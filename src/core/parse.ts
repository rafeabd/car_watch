import type { BodyStyle, Transmission } from './criteria.js';

/**
 * Shared text parsers. Every scraper reuses these to pull structured fields out
 * of messy listing titles/descriptions, so the extraction logic lives in one
 * place. All are conservative: when a signal is absent they return null /
 * 'unknown' rather than guessing, which lets the matcher treat unconfirmed
 * fields as CANDIDATE instead of silently rejecting.
 */

/** Pull a 4-digit model year (1990-2029) from text. Returns null if none. */
export function parseYear(text: string): number | null {
  const match = text.match(/\b(19[9]\d|20[0-2]\d)\b/);
  return match ? Number(match[1]) : null;
}

/** Detect Roadster (convertible) vs Coupe. Unknown when neither is stated. */
export function parseBodyStyle(text: string): BodyStyle {
  const t = text.toLowerCase();
  if (/\b(roadster|convertible|cabriolet|cabrio|drop\s?top)\b/.test(t)) return 'Roadster';
  if (/\bcoupe\b|coupé/.test(t)) return 'Coupe';
  return 'unknown';
}

/** Detect transmission. Manual signals win over automatic when both appear. */
export function parseTransmission(text: string): Transmission {
  const t = text.toLowerCase();
  const manual = /\b(manual|6-speed manual|5-speed manual|stick|3-pedal|three-pedal)\b/.test(t);
  const auto = /\b(automatic|auto|dsg|s[-\s]?tronic|tiptronic|paddle)\b/.test(t);
  if (manual && !auto) return 'manual';
  if (auto && !manual) return 'automatic';
  if (manual && auto) return 'manual'; // explicit "manual" mention is the stronger reject signal
  return 'unknown';
}

/**
 * Detect the 3.2 VR6 engine. Returns '3.2' when found, '1.8' when the smaller
 * TT engine is clearly indicated, else null (unknown).
 */
export function parseEngine(text: string): string | null {
  const t = text.toLowerCase();
  if (/\b3\.2\b|\bvr6\b|\bv6\b/.test(t)) return '3.2';
  if (/\b1\.8t?\b|\b1\.8\s?turbo\b/.test(t)) return '1.8';
  if (/\b2\.0t?\b/.test(t)) return '2.0';
  return null;
}

/** True when the text names an Audi TT. Used to set the normalized model. */
export function isAudiTt(text: string): boolean {
  return /audi\s*tt\b/i.test(text) || /\btt\b.*audi/i.test(text);
}

/** Parse a currency amount like "$15,000", "15000", "USD 15,000" into a number. */
export function parsePrice(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  if (typeof text === 'number') return Number.isFinite(text) ? text : null;
  const digits = text.replace(/[^0-9.]/g, '');
  if (!digits) return null;
  const value = Number.parseFloat(digits);
  return Number.isFinite(value) ? value : null;
}

/** Parse mileage like "60,000 miles" or "60k mi" into a number. */
export function parseMileage(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  if (typeof text === 'number') return Number.isFinite(text) ? text : null;
  const kMatch = text.match(/([\d,.]+)\s*k\b/i);
  if (kMatch) {
    const n = Number.parseFloat(kMatch[1].replace(/,/g, ''));
    return Number.isFinite(n) ? Math.round(n * 1000) : null;
  }
  const digits = text.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const value = Number.parseInt(digits, 10);
  return Number.isFinite(value) ? value : null;
}
