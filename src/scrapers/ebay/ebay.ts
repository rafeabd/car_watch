import type { Scraper } from '../types.js';
import type { ScrapedListing } from '../../core/matcher.js';
import { parseBodyStyle, parseEngine, parseTransmission, parseYear, isAudiTt } from '../../core/parse.js';
import { getJson, USER_AGENT, delay } from '../http.js';

const SOURCE = 'ebay';
/** eBay Motors > Cars & Trucks category. */
const CATEGORY_CARS = '6001';
const SEARCH_URL = 'https://api.ebay.com/buy/browse/v1/item_summary/search';
const TOKEN_URL = 'https://api.ebay.com/identity/v1/oauth2/token';

interface EbayMoney {
  value?: string;
  currency?: string;
}
interface EbayItemSummary {
  itemId?: string;
  legacyItemId?: string;
  title?: string;
  price?: EbayMoney;
  currentBidPrice?: EbayMoney;
  itemWebUrl?: string;
  image?: { imageUrl?: string };
  itemLocation?: { city?: string; stateOrProvince?: string; country?: string };
}
export interface EbaySearchResponse {
  itemSummaries?: EbayItemSummary[];
}

function priceOf(item: EbayItemSummary): { price: number | null; currency: string | null } {
  const money = item.currentBidPrice ?? item.price;
  if (!money?.value) return { price: null, currency: money?.currency ?? null };
  const value = Number.parseFloat(money.value);
  return { price: Number.isFinite(value) ? value : null, currency: money.currency ?? 'USD' };
}

/**
 * Pure normalizer. eBay's search summary does not carry structured vehicle
 * aspects (year/transmission/body), so we parse them from the title — which for
 * these cars reliably contains "2005", "3.2", "Roadster", "Automatic", etc.
 */
export function normalizeEbay(res: EbaySearchResponse): ScrapedListing[] {
  const items = res.itemSummaries ?? [];
  return items.map((item): ScrapedListing => {
    const title = item.title ?? '';
    const { price, currency } = priceOf(item);
    const loc = item.itemLocation;
    return {
      source: SOURCE,
      sourceId: item.legacyItemId ?? item.itemId ?? title,
      url: item.itemWebUrl ?? '',
      title,
      year: parseYear(title),
      model: isAudiTt(title) ? 'Audi TT' : null,
      bodyStyle: parseBodyStyle(title),
      engine: parseEngine(title),
      transmission: parseTransmission(title),
      mileage: null,
      price,
      currency,
      location: loc?.city && loc?.stateOrProvince ? `${loc.city}, ${loc.stateOrProvince}` : null,
      imageUrl: item.image?.imageUrl ?? null,
      raw: item,
    };
  });
}

/** Mint a client-credentials application token from EBAY_CLIENT_ID / EBAY_CLIENT_SECRET. */
async function getAppToken(): Promise<string> {
  const direct = process.env.EBAY_TOKEN;
  if (direct) return direct;

  const id = process.env.EBAY_CLIENT_ID;
  const secret = process.env.EBAY_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error(
      'eBay credentials missing: set EBAY_TOKEN, or EBAY_CLIENT_ID and EBAY_CLIENT_SECRET (see README).',
    );
  }
  const basic = Buffer.from(`${id}:${secret}`).toString('base64');
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${basic}`,
      'User-Agent': USER_AGENT,
    },
    body: 'grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope',
  });
  if (!res.ok) throw new Error(`eBay token request failed: ${res.status} ${res.statusText}`);
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error('eBay token response missing access_token');
  return json.access_token;
}

/** eBay Browse API scraper. Requires free developer credentials (see README). */
export class EbayScraper implements Scraper {
  readonly source = SOURCE;

  async scrape(): Promise<ScrapedListing[]> {
    const token = await getAppToken();
    const all: ScrapedListing[] = [];
    const limit = 200;

    for (let offset = 0; offset < 600; offset += limit) {
      const params = new URLSearchParams({
        q: 'Audi TT quattro Roadster',
        category_ids: CATEGORY_CARS,
        filter: 'buyingOptions:{FIXED_PRICE|AUCTION},itemLocationCountry:US',
        sort: 'newlyListed',
        limit: String(limit),
        offset: String(offset),
      });
      const res = await getJson<EbaySearchResponse>(`${SEARCH_URL}?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US',
        },
      });
      const batch = normalizeEbay(res);
      all.push(...batch);
      if (batch.length < limit) break;
      await delay(500);
    }
    return all;
  }
}
