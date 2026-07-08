import type { Scraper } from '../types.js';
import type { ScrapedListing } from '../../core/matcher.js';
import { parseBodyStyle, parseEngine, parseTransmission, parseYear, isAudiTt } from '../../core/parse.js';
import { getJson } from '../http.js';

const SOURCE = 'bat';
const FILTER_URL = 'https://bringatrailer.com/wp-json/bringatrailer/1.0/data/listings-filter';
/** Bring a Trailer's keyword-page id for the Audi TT model. */
const AUDI_TT_KEYWORD_PAGE = 12435102;

interface BatItem {
  id: number;
  active?: boolean;
  title?: string;
  url?: string;
  year?: string | number | null;
  current_bid?: number | null;
  currency?: string | null;
  sold_text?: string | null;
  thumbnail_url?: string | null;
}
export interface BatResponse {
  items?: BatItem[];
  pages_total?: number;
  page_current?: number;
}

/** Strip the resize query so we keep the full-res thumbnail. */
function fullResImage(url: string | null | undefined): string | null {
  if (!url) return null;
  const q = url.indexOf('?');
  return q === -1 ? url : url.slice(0, q);
}

/**
 * Pure normalizer. BaT titles are very consistent (e.g. "2005 Audi TT Roadster
 * 3.2 Quattro"), so year/body/engine parse cleanly from the title. Transmission
 * is rarely in the title, so it stays 'unknown' → the matcher treats a
 * confirmed-year+engine+Roadster car as a CANDIDATE, which is what we want.
 *
 * We only emit LIVE auctions (`active === true`). BaT's filter endpoint returns
 * mostly completed/sold listings, but the hunt is for a car we can actually bid
 * on, so ended ones are dropped here.
 */
export function normalizeBat(res: BatResponse): ScrapedListing[] {
  const items = (res.items ?? []).filter((item) => item.active === true);
  return items.map((item): ScrapedListing => {
    const title = item.title ?? '';
    const yearFromField = typeof item.year === 'string' ? parseYear(item.year) : (item.year ?? null);
    return {
      source: SOURCE,
      sourceId: String(item.id),
      url: item.url ?? '',
      title,
      year: yearFromField ?? parseYear(title),
      model: isAudiTt(title) ? 'Audi TT' : null,
      bodyStyle: parseBodyStyle(title),
      engine: parseEngine(title),
      transmission: parseTransmission(title),
      mileage: null,
      price: item.current_bid ?? null,
      currency: item.currency ?? 'USD',
      location: null,
      imageUrl: fullResImage(item.thumbnail_url),
      raw: item,
    };
  });
}

/** Bring a Trailer scraper — plain HTTP JSON, paginated, no browser needed. */
export class BatScraper implements Scraper {
  readonly source = SOURCE;

  async scrape(): Promise<ScrapedListing[]> {
    const all: ScrapedListing[] = [];
    let page = 1;
    let pagesTotal = 1;

    do {
      const res = await getJson<BatResponse>(FILTER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          page,
          per_page: 36,
          get_items: 1,
          minimum_year: 2004,
          maximum_year: 2006,
          sort: 'td',
          base_filter: { keyword_pages: [AUDI_TT_KEYWORD_PAGE], items_type: 'model' },
        }),
      });
      all.push(...normalizeBat(res));
      pagesTotal = res.pages_total ?? 1;
      page += 1;
    } while (page <= pagesTotal && page <= 10);

    return all;
  }
}
