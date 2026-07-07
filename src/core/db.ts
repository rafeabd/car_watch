import Database from 'better-sqlite3';
import type { Listing } from './listing.js';

export type StoredListing = Listing & {
  firstSeenAt: string;
  lastSeenAt: string;
  status: 'active' | 'ended';
};

const LISTING_COLUMNS = [
  'source',
  'sourceId',
  'url',
  'title',
  'year',
  'model',
  'bodyStyle',
  'engine',
  'transmission',
  'mileage',
  'price',
  'currency',
  'location',
  'imageUrl',
  'verdict',
  'verdictReason',
  'raw',
] as const;

/** Thin, testable wrapper around a SQLite database file. */
export class Db {
  private readonly sqlite: Database.Database;

  constructor(path: string) {
    this.sqlite = new Database(path);
    this.sqlite.pragma('journal_mode = WAL');
    this.init();
  }

  private init(): void {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS listings (
        source TEXT NOT NULL,
        sourceId TEXT NOT NULL,
        url TEXT NOT NULL,
        title TEXT NOT NULL,
        year INTEGER,
        model TEXT,
        bodyStyle TEXT NOT NULL,
        engine TEXT,
        transmission TEXT NOT NULL,
        mileage INTEGER,
        price REAL,
        currency TEXT,
        location TEXT,
        imageUrl TEXT,
        verdict TEXT NOT NULL,
        verdictReason TEXT NOT NULL,
        raw TEXT,
        firstSeenAt TEXT NOT NULL,
        lastSeenAt TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        PRIMARY KEY (source, sourceId)
      );

      CREATE TABLE IF NOT EXISTS runs (
        source TEXT NOT NULL,
        startedAt TEXT NOT NULL,
        ok INTEGER NOT NULL,
        count INTEGER NOT NULL,
        error TEXT
      );
    `);
  }

  /**
   * Insert or update a listing keyed by (source, sourceId).
   * Sets firstSeenAt on insert, always refreshes lastSeenAt, marks active.
   * Returns whether this is the first time we have seen the listing.
   */
  upsertListing(l: Listing, now: string): { isNew: boolean } {
    const existing = this.sqlite
      .prepare('SELECT 1 FROM listings WHERE source = ? AND sourceId = ?')
      .get(l.source, l.sourceId);
    const isNew = existing === undefined;

    const values: Record<string, unknown> = {
      ...l,
      raw: l.raw === undefined ? null : JSON.stringify(l.raw),
      now,
    };

    const insertCols = [...LISTING_COLUMNS, 'firstSeenAt', 'lastSeenAt', 'status'];
    const placeholders = [
      ...LISTING_COLUMNS.map((c) => `@${c}`),
      '@now',
      '@now',
      `'active'`,
    ];
    // On conflict, keep firstSeenAt, refresh the mutable fields + lastSeenAt.
    const updates = [...LISTING_COLUMNS, 'lastSeenAt', 'status']
      .filter((c) => c !== 'source' && c !== 'sourceId')
      .map((c) => (c === 'lastSeenAt' ? 'lastSeenAt = @now' : c === 'status' ? `status = 'active'` : `${c} = @${c}`))
      .join(', ');

    this.sqlite
      .prepare(
        `INSERT INTO listings (${insertCols.join(', ')})
         VALUES (${placeholders.join(', ')})
         ON CONFLICT(source, sourceId) DO UPDATE SET ${updates}`,
      )
      .run(values);

    return { isNew };
  }

  /** Mark a source's listings absent from activeIds as ended. */
  markEnded(source: string, activeIds: string[], now: string): void {
    const rows = this.sqlite
      .prepare(`SELECT sourceId FROM listings WHERE source = ? AND status = 'active'`)
      .all(source) as { sourceId: string }[];
    const active = new Set(activeIds);
    const stmt = this.sqlite.prepare(
      `UPDATE listings SET status = 'ended', lastSeenAt = ? WHERE source = ? AND sourceId = ?`,
    );
    for (const { sourceId } of rows) {
      if (!active.has(sourceId)) stmt.run(now, source, sourceId);
    }
  }

  /** Active listings, newest first. */
  currentMatches(): StoredListing[] {
    const rows = this.sqlite
      .prepare(`SELECT * FROM listings WHERE status = 'active' ORDER BY firstSeenAt DESC`)
      .all() as Record<string, unknown>[];
    return rows.map(rowToStored);
  }

  recordRun(source: string, ok: boolean, count: number, error: string | null, now: string): void {
    this.sqlite
      .prepare('INSERT INTO runs (source, startedAt, ok, count, error) VALUES (?, ?, ?, ?, ?)')
      .run(source, now, ok ? 1 : 0, count, error);
  }

  close(): void {
    this.sqlite.close();
  }
}

function rowToStored(row: Record<string, unknown>): StoredListing {
  return {
    source: row.source as string,
    sourceId: row.sourceId as string,
    url: row.url as string,
    title: row.title as string,
    year: (row.year as number | null) ?? null,
    model: (row.model as string | null) ?? null,
    bodyStyle: row.bodyStyle as StoredListing['bodyStyle'],
    engine: (row.engine as string | null) ?? null,
    transmission: row.transmission as StoredListing['transmission'],
    mileage: (row.mileage as number | null) ?? null,
    price: (row.price as number | null) ?? null,
    currency: (row.currency as string | null) ?? null,
    location: (row.location as string | null) ?? null,
    imageUrl: (row.imageUrl as string | null) ?? null,
    verdict: row.verdict as StoredListing['verdict'],
    verdictReason: row.verdictReason as string,
    raw: row.raw ? JSON.parse(row.raw as string) : undefined,
    firstSeenAt: row.firstSeenAt as string,
    lastSeenAt: row.lastSeenAt as string,
    status: row.status as 'active' | 'ended',
  };
}

export function openDb(path: string): Db {
  return new Db(path);
}
