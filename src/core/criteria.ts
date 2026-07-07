/**
 * The single source of truth for the car we are hunting.
 * Every scraper filters against this via the matcher — no scraper re-implements
 * these rules. Change the target here and the whole system follows.
 */
export const TARGET = {
  model: 'Audi TT',
  body: 'Roadster',
  years: [2004, 2005, 2006],
  engine: '3.2',
  transmission: 'automatic',
} as const;

export type Verdict = 'MATCH' | 'CANDIDATE' | 'REJECT';
export type BodyStyle = 'Roadster' | 'Coupe' | 'unknown';
export type Transmission = 'automatic' | 'manual' | 'unknown';
