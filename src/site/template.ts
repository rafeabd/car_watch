import type { StoredListing } from '../core/db.js';

/** Escape a value for safe insertion into HTML text/attributes. */
function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatPrice(l: StoredListing): string {
  if (l.price === null) return '—';
  const currency = l.currency ?? 'USD';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(l.price);
  } catch {
    return `${currency} ${l.price.toLocaleString('en-US')}`;
  }
}

function card(l: StoredListing): string {
  const img = l.imageUrl
    ? `<img class="thumb" src="${esc(l.imageUrl)}" alt="" width="320" height="200" loading="lazy" />`
    : `<div class="thumb thumb--empty" aria-hidden="true"></div>`;
  const specs = [l.year, l.bodyStyle !== 'unknown' ? l.bodyStyle : null, l.engine, l.transmission !== 'unknown' ? l.transmission : null]
    .filter(Boolean)
    .join(' · ');
  const seen = esc(l.firstSeenAt.slice(0, 10));
  return `
    <article class="card">
      <a class="card__link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
        ${img}
        <div class="card__body">
          <span class="badge badge--${esc(l.source)}">${esc(l.source)}</span>
          <h3 class="card__title">${esc(l.title)}</h3>
          <p class="card__specs">${esc(specs)}</p>
          <p class="card__meta"><span class="price">${esc(formatPrice(l))}</span><span class="seen">seen ${seen}</span></p>
          <p class="card__reason">${esc(l.verdictReason)}</p>
        </div>
      </a>
    </article>`;
}

function section(title: string, rows: StoredListing[], emptyNote: string): string {
  const body = rows.length ? rows.map(card).join('\n') : `<p class="empty">${esc(emptyNote)}</p>`;
  return `
    <section aria-labelledby="${title.toLowerCase()}-heading">
      <h2 id="${title.toLowerCase()}-heading">${esc(title)} <span class="count">${rows.length}</span></h2>
      <div class="grid">${body}</div>
    </section>`;
}

/** Render the full page from the current active listings. */
export function renderHtml(rows: StoredListing[], generatedAt = ''): string {
  const matches = rows.filter((r) => r.verdict === 'MATCH');
  const candidates = rows.filter((r) => r.verdict === 'CANDIDATE');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Audi TT Roadster 3.2 Automatic — Hunt</title>
  <style>
    :root {
      --color-surface: oklch(98% 0 0);
      --color-card: oklch(100% 0 0);
      --color-text: oklch(20% 0 0);
      --color-muted: oklch(55% 0 0);
      --color-accent: oklch(58% 0.18 25);
      --space: clamp(1rem, 0.8rem + 1vw, 2rem);
      --radius: 14px;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--color-surface); color: var(--color-text); }
    header { padding: var(--space); border-bottom: 1px solid oklch(90% 0 0); }
    header h1 { margin: 0; font-size: clamp(1.4rem, 1rem + 2vw, 2.4rem); letter-spacing: -0.02em; }
    header p { margin: 0.25rem 0 0; color: var(--color-muted); font-size: 0.95rem; }
    main { padding: var(--space); max-width: 1200px; margin: 0 auto; }
    section { margin-bottom: calc(var(--space) * 2); }
    section h2 { font-size: 1.3rem; display: flex; align-items: baseline; gap: 0.5rem; }
    .count { font-size: 0.9rem; color: var(--color-muted); font-weight: 500; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: var(--space); }
    .card { background: var(--color-card); border: 1px solid oklch(90% 0 0); border-radius: var(--radius); overflow: hidden; transition: transform 150ms cubic-bezier(0.16,1,0.3,1), box-shadow 150ms; }
    .card:hover { transform: translateY(-3px); box-shadow: 0 12px 30px oklch(20% 0 0 / 0.12); }
    .card__link { text-decoration: none; color: inherit; display: block; }
    .thumb { width: 100%; height: 200px; object-fit: cover; display: block; background: oklch(94% 0 0); }
    .thumb--empty { display: grid; place-items: center; }
    .card__body { padding: 0.9rem 1rem 1.1rem; }
    .card__title { margin: 0.5rem 0 0.35rem; font-size: 1rem; line-height: 1.3; }
    .card__specs { margin: 0; color: var(--color-muted); font-size: 0.85rem; }
    .card__meta { display: flex; justify-content: space-between; align-items: baseline; margin: 0.6rem 0 0.3rem; }
    .price { font-weight: 700; font-size: 1.05rem; }
    .seen { color: var(--color-muted); font-size: 0.8rem; }
    .card__reason { margin: 0; font-size: 0.75rem; color: var(--color-muted); font-style: italic; }
    .badge { display: inline-block; font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.05em; padding: 0.15rem 0.5rem; border-radius: 999px; background: oklch(92% 0.03 250); color: oklch(35% 0.08 250); }
    .empty { color: var(--color-muted); }
    footer { padding: var(--space); color: var(--color-muted); font-size: 0.8rem; text-align: center; }
  </style>
</head>
<body>
  <header>
    <h1>2004–2006 Audi TT quattro Roadster · 3.2 · Automatic</h1>
    <p>Currently-available cars across eBay, Bring a Trailer, Cars &amp; Bids, and CarGurus — sold and ended listings excluded.</p>
  </header>
  <main>
    ${section('Matches', matches, 'No confirmed matches right now.')}
    ${section('Candidates', candidates, 'No candidates right now.')}
  </main>
  <footer>Generated ${esc(generatedAt) || 'locally'} · click a card to open the source listing</footer>
</body>
</html>`;
}
