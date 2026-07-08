import type { Scraper } from '../types.js';
import type { ScrapedListing } from '../../core/matcher.js';
import { parseBodyStyle, parseEngine, parseTransmission, parseYear, isAudiTt } from '../../core/parse.js';
import { getText } from '../http.js';

const SOURCE = 'bat';
/**
 * Live auctions are embedded in the `/auctions/` page as `auctionsCurrentInitialData`.
 * The `listings-filter` REST endpoint is the COMPLETED-sales archive and never
 * contains live cars, so we must read the live blob instead.
 */
const AUCTIONS_URL = 'https://bringatrailer.com/auctions/';
/** Bring a Trailer's keyword-page id for the Audi TT model. */
const AUDI_TT_KEYWORD_PAGE = 12435102;

interface BatItem {
  id?: number;
  title?: string;
  url?: string;
  year?: string | number | null;
  current_bid?: number | null;
  currency?: string | null;
  sold_text?: string | null;
  thumbnail_url?: string | null;
  keyword_pages?: number[];
}
export interface BatResponse {
  items?: BatItem[];
}

/** Strip the resize query so we keep the full-res thumbnail. */
function fullResImage(url: string | null | undefined): string | null {
  if (!url) return null;
  const q = url.indexOf('?');
  return q === -1 ? url : url.slice(0, q);
}

/** Pull the live-auctions JSON blob out of the /auctions/ page HTML. */
export function extractLiveAuctions(html: string): BatResponse {
  const match = html.match(/auctionsCurrentInitialData\s*=\s*(\{[\s\S]*?\});/);
  if (!match) return { items: [] };
  try {
    return JSON.parse(match[1]) as BatResponse;
  } catch {
    return { items: [] };
  }
}

/**
 * Pure normalizer. Input is the live-auctions blob (all makes). We keep only
 * Audi TT lots (by the TT keyword-page id) that are not sold, then map. BaT
 * titles are consistent ("2006 Audi TT Roadster 3.2 Quattro"), so year/body/
 * engine parse cleanly; transmission is rarely in the title, so it stays
 * 'unknown' and the matcher surfaces the car as a CANDIDATE.
 */
export function normalizeBat(res: BatResponse): ScrapedListing[] {
  const items = (res.items ?? []).filter(
    (item) =>
      (item.keyword_pages?.includes(AUDI_TT_KEYWORD_PAGE) || isAudiTt(item.title ?? '')) &&
      !item.sold_text, // live blob has empty sold_text; guard against re-listed/sold entries
  );
  return items.map((item): ScrapedListing => {
    const title = item.title ?? '';
    const yearFromField = typeof item.year === 'string' ? parseYear(item.year) : (item.year ?? null);
    return {
      source: SOURCE,
      sourceId: String(item.id ?? item.url ?? title),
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

/** Bring a Trailer scraper — reads the live-auctions blob, plain HTTP, no browser. */
export class BatScraper implements Scraper {
  readonly source = SOURCE;

  async scrape(): Promise<ScrapedListing[]> {
    const html = await getText(AUCTIONS_URL);
    return normalizeBat(extractLiveAuctions(html));
  }
}
