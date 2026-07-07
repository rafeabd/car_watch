/**
 * Polite HTTP helpers shared by scrapers that hit JSON endpoints. A realistic
 * User-Agent and a small inter-request delay keep us well-behaved — this is a
 * personal hobby hunt, not a crawl fleet.
 */

export const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const DEFAULT_DELAY_MS = 1500;

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** GET JSON with polite headers. Throws on non-2xx so the runner records a failed run. */
export async function getJson<T = unknown>(
  url: string,
  init: RequestInit = {},
  politeDelayMs = DEFAULT_DELAY_MS,
): Promise<T> {
  await delay(politeDelayMs);
  const res = await fetch(url, {
    ...init,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`GET ${url} -> ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

/** GET raw text/HTML with polite headers. */
export async function getText(url: string, init: RequestInit = {}, politeDelayMs = DEFAULT_DELAY_MS): Promise<string> {
  await delay(politeDelayMs);
  const res = await fetch(url, {
    ...init,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`GET ${url} -> ${res.status} ${res.statusText}`);
  }
  return await res.text();
}
