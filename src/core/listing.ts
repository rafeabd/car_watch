import type { BodyStyle, Transmission } from './criteria.js';

/**
 * The normalized shape every source funnels into. Scrapers produce these
 * (minus verdict/verdictReason, which the matcher fills in — see ScrapedListing
 * in matcher.ts). The match logic and website only ever see this shape.
 */
export interface Listing {
  /** Site key, e.g. 'ebay' | 'bat' | 'carsandbids' | 'cargurus'. */
  source: string;
  /** The site's own listing id; (source, sourceId) is the dedup key. */
  sourceId: string;
  /** Link back to the source listing — always preserved; it is the product. */
  url: string;
  title: string;
  year: number | null;
  model: string | null;
  bodyStyle: BodyStyle;
  engine: string | null;
  transmission: Transmission;
  mileage: number | null;
  /** Asking price or current bid. */
  price: number | null;
  currency: string | null;
  location: string | null;
  imageUrl: string | null;
  /** Set by the matcher; REJECT listings are never stored. */
  verdict: 'MATCH' | 'CANDIDATE';
  verdictReason: string;
  /** Optional original payload, kept for debugging. */
  raw?: unknown;
}
