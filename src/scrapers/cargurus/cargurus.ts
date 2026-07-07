import { writeFileSync, mkdirSync } from 'node:fs';
import type { Scraper } from '../types.js';
import type { ScrapedListing } from '../../core/matcher.js';
import { parseBodyStyle, parseEngine, parseTransmission } from '../../core/parse.js';
import { withPage } from '../browser.js';
import type { Transmission } from '../../core/criteria.js';

const SOURCE = 'cargurus';
/** Audi TT model entity id on CarGurus. */
const AUDI_TT_ENTITY = 'd32';
const SEARCH_URL = `https://www.cargurus.com/Cars/l-Used-Audi-TT-${AUDI_TT_ENTITY}`;
const AJAX_URL =
  'https://www.cargurus.com/Cars/inventorylisting/ajaxFetchSubsetInventoryListing.action?sourceContext=carGurusHomePageModel';

/** One item from CarGurus' internal listings JSON (only the fields we use). */
interface CarGurusItem {
  id: number;
  carYear: number | null;
  makeName?: string;
  modelName?: string;
  trimName?: string;
  price?: number | null;
  mileage?: number | null;
  transmission?: string | null;
  bodyTypeName?: string | null;
  mainPictureUrl?: string | null;
  sellerCity?: string | null;
  sellerRegion?: string | null;
}

export interface CarGurusResponse {
  listings?: CarGurusItem[];
}

function mapTransmission(code: string | null | undefined, title: string): Transmission {
  if (code === 'A') return 'automatic';
  if (code === 'M') return 'manual';
  return parseTransmission(title);
}

/** Pure normalizer — maps the CarGurus JSON response into normalized listings. */
export function normalizeCarGurus(res: CarGurusResponse): ScrapedListing[] {
  const items = res.listings ?? [];
  return items.map((item): ScrapedListing => {
    const title = [item.carYear, item.makeName, item.modelName, item.trimName].filter(Boolean).join(' ');
    const bodyText = `${item.trimName ?? ''} ${item.bodyTypeName ?? ''}`;
    return {
      source: SOURCE,
      sourceId: String(item.id),
      url: `https://www.cargurus.com/Cars/inventorylisting/viewDetailsFilterViewInventoryListing.action#listing=${item.id}`,
      title,
      year: item.carYear ?? null,
      model: item.makeName && item.modelName ? `${item.makeName} ${item.modelName}` : null,
      bodyStyle: parseBodyStyle(bodyText),
      engine: parseEngine(item.trimName ?? title),
      transmission: mapTransmission(item.transmission, title),
      mileage: item.mileage ?? null,
      price: item.price ?? null,
      currency: 'USD',
      location: item.sellerCity && item.sellerRegion ? `${item.sellerCity}, ${item.sellerRegion}` : null,
      imageUrl: item.mainPictureUrl ?? null,
      raw: item,
    };
  });
}

/**
 * Best-effort CarGurus scraper. CarGurus is protected by DataDome, which
 * reliably blocks headless/datacenter traffic. We seed a real browser session
 * at the search page (earning a datadome cookie), then read the listings the
 * page fetched. On a block we log a structured degraded state and return [] —
 * a broken/blocked run must be distinguishable from a genuinely empty one.
 */
export class CarGurusScraper implements Scraper {
  readonly source = SOURCE;

  async scrape(): Promise<ScrapedListing[]> {
    return withPage(async (page) => {
      const response = await page.goto(SEARCH_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      const status = response?.status() ?? 0;

      if (status === 403 || status === 429) {
        this.logDegraded({ status, reason: 'datadome_block' });
        return [];
      }

      // The results page exposes its data via window.__PREFLIGHT__; fall back to
      // the ajax endpoint (which inherits the browser's cookies + fingerprint).
      const preflight = await page
        .evaluate(() => (window as unknown as { __PREFLIGHT__?: CarGurusResponse }).__PREFLIGHT__)
        .catch(() => undefined);

      let data: CarGurusResponse | undefined = preflight;
      if (!data?.listings?.length) {
        const body = new URLSearchParams({
          selectedEntity: AUDI_TT_ENTITY,
          startYear: '2004',
          endYear: '2006',
          transmission: 'A',
          distance: '50000',
          zip: '10001',
          page: '1',
          inventorySearchWidgetType: 'AUTO',
        }).toString();
        const apiResp = await page.request.post(AJAX_URL, {
          data: body,
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
        });
        if (!apiResp.ok()) {
          this.logDegraded({ status: apiResp.status(), reason: 'ajax_block' });
          return [];
        }
        data = (await apiResp.json()) as CarGurusResponse;
      }

      return normalizeCarGurus(data ?? {});
    });
  }

  private logDegraded(info: { status: number; reason: string }): void {
    console.warn(
      JSON.stringify({ source: this.source, vendor: 'datadome', action: 'backoff', ...info }),
    );
  }
}

// Allow saving a live fixture: `tsx src/scrapers/cargurus/cargurus.ts`
if (import.meta.url === `file://${process.argv[1]}`) {
  new CarGurusScraper().scrape().then((rows) => {
    mkdirSync('src/scrapers/cargurus/fixtures', { recursive: true });
    writeFileSync('src/scrapers/cargurus/fixtures/live.json', JSON.stringify(rows, null, 2));
    console.log(`Saved ${rows.length} CarGurus rows`);
  });
}
