import { chromium, type Browser, type Page } from 'playwright';
import { USER_AGENT } from './http.js';

/**
 * Playwright helper for JS-heavy / bot-protected sites. Launches a single
 * headless Chromium with a realistic fingerprint, hands a page to the callback,
 * and always tears the browser down.
 */
export async function withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
  const browser: Browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      userAgent: USER_AGENT,
      viewport: { width: 1280, height: 900 },
      locale: 'en-US',
    });
    const page = await context.newPage();
    return await fn(page);
  } finally {
    await browser.close();
  }
}
