import { TARGET, type Verdict } from './criteria.js';
import type { Listing } from './listing.js';

/** What scrapers produce: a Listing before the matcher assigns a verdict. */
export type ScrapedListing = Omit<Listing, 'verdict' | 'verdictReason'>;

const YEARS: readonly number[] = TARGET.years;

function isAudiTt(model: string | null): boolean {
  return model !== null && /audi\s*tt/i.test(model);
}

/**
 * Classify a scraped listing against the target car.
 *
 * Biased against false-negatives for a rare-car hunt: anything that outright
 * contradicts a criterion is REJECTed, a fully-confirmed car is a MATCH, and a
 * car with strong signal but unconfirmed fields becomes a CANDIDATE rather than
 * being dropped.
 */
export function classify(l: ScrapedListing): { verdict: Verdict; reason: string } {
  // Hard contradictions → REJECT.
  if (l.bodyStyle === 'Coupe') return { verdict: 'REJECT', reason: 'Coupe, not Roadster' };
  if (l.transmission === 'manual') return { verdict: 'REJECT', reason: 'manual transmission' };
  if (l.year !== null && !YEARS.includes(l.year))
    return { verdict: 'REJECT', reason: `year ${l.year} outside 2004-2006` };
  if (l.model !== null && !isAudiTt(l.model))
    return { verdict: 'REJECT', reason: `model "${l.model}" is not an Audi TT` };
  if (l.engine !== null && l.engine !== TARGET.engine)
    return { verdict: 'REJECT', reason: `engine ${l.engine} is not 3.2` };

  const yearOk = l.year !== null && YEARS.includes(l.year);
  const bodyOk = l.bodyStyle === 'Roadster';
  const transOk = l.transmission === 'automatic';
  const engineOk = l.engine === TARGET.engine;
  const modelOk = isAudiTt(l.model);

  if (yearOk && bodyOk && transOk && engineOk && modelOk)
    return { verdict: 'MATCH', reason: 'all criteria confirmed' };

  // Strong signal but something unconfirmed → surface rather than drop.
  if (yearOk && (engineOk || modelOk)) {
    const unconfirmed = [
      !bodyOk && 'body style',
      !transOk && 'transmission',
      !engineOk && 'engine',
      !modelOk && 'model',
    ].filter(Boolean);
    return {
      verdict: 'CANDIDATE',
      reason: `strong signal; unconfirmed: ${unconfirmed.join(', ')}`,
    };
  }

  return { verdict: 'REJECT', reason: 'insufficient signal to consider a match' };
}
