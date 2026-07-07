import { writeFileSync, mkdirSync } from 'node:fs';
import { openDb, type Db } from '../core/db.js';
import { renderHtml } from './template.js';

/** Regenerate site/index.html from the current active listings in the DB. */
export function generateSite(db: Db, outPath = 'site/index.html'): void {
  const rows = db.currentMatches();
  const html = renderHtml(rows, new Date().toISOString());
  mkdirSync('site', { recursive: true });
  writeFileSync(outPath, html, 'utf8');
}

// Allow `npm run build:site` to regenerate from the on-disk DB without scraping.
if (import.meta.url === `file://${process.argv[1]}`) {
  const db = openDb('data/listings.db');
  try {
    generateSite(db);
    console.log('Wrote site/index.html');
  } finally {
    db.close();
  }
}
