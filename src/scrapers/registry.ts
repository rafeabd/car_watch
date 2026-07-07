import type { Scraper } from './types.js';
import { EbayScraper } from './ebay/ebay.js';
import { BatScraper } from './bat/bat.js';
import { CarsAndBidsScraper } from './carsandbids/carsandbids.js';
import { CarGurusScraper } from './cargurus/cargurus.js';

/**
 * The collection. The runner iterates this list; each entry is isolated, so one
 * failing scraper never stops the others. Add a source by appending here.
 */
export const SCRAPERS: Scraper[] = [
  new EbayScraper(),
  new BatScraper(),
  new CarsAndBidsScraper(),
  new CarGurusScraper(),
];
