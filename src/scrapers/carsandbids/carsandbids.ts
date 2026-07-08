import type { Scraper } from '../types.js';
import type { ScrapedListing } from '../../core/matcher.js';
import { parseBodyStyle, parseEngine, parseYear, parseMileage, isAudiTt } from '../../core/parse.js';
import { withPage } from '../browser.js';
import type { Transmission } from '../../core/criteria.js';

const SOURCE = 'carsandbids';
const SEARCH_URL = 'https://carsandbids.com/search/audi/tt';
/** The SPA fires this XHR; we intercept its response rather than forge the signature. */
const ENDPOINT_RE = /\/v2\/autos\/auctions\?/;

interface CabAuction {
  id: string;
  title?: string;
  sub_title?: string;
  location?: string;
  transmission?: number | null;
  mileage?: string | null;
  current_bid?: number | null;
  sale_amount?: number | null;
  status?: string;
  main_photo?: { base_url?: string; path?: string };
}
export interface CabResponse {
  auctions?: CabAuction[];
}

/** Cars & Bids encodes transmission as 1 = Automatic, 2 = Manual. */
function mapTransmission(code: number | null | undefined): Transmission {
  if (code === 1) return 'automatic';
  if (code === 2) return 'manual';
  return 'unknown';
}

function imageUrl(photo: CabAuction['main_photo']): string | null {
  if (!photo?.base_url || !photo?.path) return null;
  return `https://${photo.base_url}/${photo.path}`;
}

/**
 * Pure normalizer. Body and engine live only in the title/sub_title text, so we
 * parse them from there; transmission comes from the numeric field. This is what
 * lets the matcher correctly reject the near-misses Cars & Bids surfaces (e.g. a
 * manual Roadster, or a 3.2 Coupe).
 *
 * We only emit LIVE auctions. Sold/ended lots aren't purchasable, so they're
 * dropped here — the hunt is for a car we can currently bid on.
 */
export function normalizeCarsAndBids(res: CabResponse): ScrapedListing[] {
  const auctions = (res.auctions ?? []).filter((a) => a.status === 'live');
  return auctions.map((a): ScrapedListing => {
    const text = `${a.title ?? ''} ${a.sub_title ?? ''}`;
    const price = a.status === 'sold' ? (a.sale_amount ?? a.current_bid ?? null) : (a.current_bid ?? null);
    return {
      source: SOURCE,
      sourceId: a.id,
      url: `https://carsandbids.com/auctions/${a.id}`,
      title: a.title ?? '',
      year: parseYear(a.title ?? ''),
      model: isAudiTt(a.title ?? '') ? 'Audi TT' : null,
      bodyStyle: parseBodyStyle(text),
      engine: parseEngine(text),
      transmission: mapTransmission(a.transmission),
      mileage: parseMileage(a.mileage),
      price,
      currency: 'USD',
      location: a.location ?? null,
      imageUrl: imageUrl(a.main_photo),
      raw: a,
    };
  });
}

/**
 * Cars & Bids scraper. The data is clean JSON but sits behind Cloudflare and a
 * request signature computed by the site's own JS, so we drive the search SPA in
 * a real browser and intercept the auctions XHR rather than call it directly.
 */
export class CarsAndBidsScraper implements Scraper {
  readonly source = SOURCE;

  async scrape(): Promise<ScrapedListing[]> {
    return withPage(async (page) => {
      let payload: CabResponse | undefined;
      page.on('response', (res) => {
        if (ENDPOINT_RE.test(res.url()) && /model_slug=tt/.test(res.url())) {
          res
            .json()
            .then((json) => {
              if (json?.auctions?.length) payload = json as CabResponse;
            })
            .catch(() => {
              /* non-JSON or challenge response; ignore */
            });
        }
      });

      await page.goto(SEARCH_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      // Give the SPA time to sign + fire the auctions XHR(s).
      await page.waitForTimeout(9000);

      if (!payload) {
        console.warn(JSON.stringify({ source: SOURCE, action: 'no_payload', note: 'Cloudflare or empty results' }));
        return [];
      }
      return normalizeCarsAndBids(payload);
    });
  }
}
