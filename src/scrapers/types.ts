import type { ScrapedListing } from '../core/matcher.js';

/**
 * Every source implements this. A scraper's only job is to fetch its site and
 * return normalized listings — matching and persistence live in the runner, so
 * the target criteria stay defined in exactly one place.
 *
 * Adding a new source means adding one module that implements this interface
 * and appending it to the registry. Nothing else changes.
 */
export interface Scraper {
  /** Stable site key, e.g. 'ebay'. Used as the DB source and run-status key. */
  readonly source: string;
  /** Fetch + parse + normalize. Throws on a hard failure (network, auth, etc.). */
  scrape(): Promise<ScrapedListing[]>;
}
