import Link from 'next/link';
import { sql } from '../lib/db.js';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;
const VALID_TYPES = new Set(['film', 'game', 'album']);

const TYPE_META = {
  film: { label: 'Película', icon: '🎬', sourceFallback: 'Letterboxd' },
  game: { label: 'Juego', icon: '🎮', sourceFallback: 'Backloggd' },
  album: { label: 'Disco', icon: '🎵', sourceFallback: 'AOTY' },
};

const SOURCE_LABELS = {
  letterboxd: 'Letterboxd',
  backloggd: 'Backloggd',
  aoty: 'AOTY',
};

const FILTERS = [
  ['', 'Todo'],
  ['film', 'Películas'],
  ['game', 'Juegos'],
  ['album', 'Discos'],
];

function buildHref(tipo, pagina = 1) {
  const params = new URLSearchParams();
  if (tipo) params.set('tipo', tipo);
  if (pagina > 1) params.set('pagina', String(pagina));
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

function getPageItems(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const items = [1];
  let start = Math.max(2, current - 1);
  let end = Math.min(total - 1, current + 1);

  if (current <= 3) {
    start = 2;
    end = 4;
  } else if (current >= total - 2) {
    start = total - 3;
    end = total - 1;
  }

  if (start > 2) items.push('ellipsis-left');
  for (let p = start; p <= end; p++) items.push(p);
  if (end < total - 1) items.push('ellipsis-right');
  items.push(total);
  return items;
}

function RatingBadge({ row }) {
  if (row.rating === null || row.score === null) return null;
  if (row.type === 'album') {
    const val = Number(row.rating);
    return (
      <span className="rating-pill rating-album" title={`${val} de 100`}>
        <strong>{val}</strong>
        <span className="rating-scale">/100</span>
      </span>
    );
  }
  const rounded = Math.round(Number(row.score) * 2) / 2;
  const fullStars = Math.floor(rounded);
  const hasHalf = rounded % 1 !== 0;
  const emptyStars = Math.max(0, 5 - fullStars - (hasHalf ? 1 : 0));
  return (
    <span
      className="rating-pill rating-stars"
      aria-label={`${rounded} de 5 estrellas`}
      title={`${rounded} / 5`}
    >
      <span className="stars-filled">
        {'★'.repeat(fullStars)}
        {hasHalf ? '½' : ''}
      </span>
      {emptyStars > 0 && <span className="stars-empty">{'☆'.repeat(emptyStars)}</span>}
      <span className="rating-num">{rounded.toFixed(1).replace(/\.0$/, '')}/5</span>
    </span>
  );
}

function Pagination({ tipo, currentPage, totalPages }) {
  if (totalPages <= 1) return null;
  const items = getPageItems(currentPage, totalPages);

  return (
    <nav className="pagination" aria-label="Paginación de reseñas">
      {currentPage > 1 ? (
        <Link className="page-btn page-nav" href={buildHref(tipo, currentPage - 1)} aria-label="Página anterior">
          ← Anterior
        </Link>
      ) : (
        <span className="page-btn page-nav is-disabled" aria-disabled="true">
          ← Anterior
        </span>
      )}

      <div className="page-numbers">
        {items.map(item => {
          if (typeof item === 'string') {
            return (
              <span key={item} className="page-ellipsis" aria-hidden="true">
                …
              </span>
            );
          }
          const isCurrent = item === currentPage;
          return (
            <Link
              key={item}
              href={buildHref(tipo, item)}
              className={`page-btn${isCurrent ? ' is-active' : ''}`}
              aria-current={isCurrent ? 'page' : undefined}
              aria-label={`Página ${item}`}
            >
              {item}
            </Link>
          );
        })}
      </div>

      {currentPage < totalPages ? (
        <Link className="page-btn page-nav" href={buildHref(tipo, currentPage + 1)} aria-label="Página siguiente">
          Siguiente →
        </Link>
      ) : (
        <span className="page-btn page-nav is-disabled" aria-disabled="true">
          Siguiente →
        </span>
      )}
    </nav>
  );
}

export default async function Home({ searchParams }) {
  const sp = await searchParams;
  const rawTipo = Array.isArray(sp?.tipo) ? sp.tipo[0] : sp?.tipo;
  const tipo = VALID_TYPES.has(rawTipo) ? rawTipo : '';

  const rawPage = Array.isArray(sp?.pagina)
    ? sp.pagina[0]
    : (sp?.pagina ?? (Array.isArray(sp?.page) ? sp.page[0] : sp?.page));
  const parsedPage = Number.parseInt(rawPage ?? '1', 10);
  const requestedPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const countRows = await sql`
    select w.type, count(distinct w.id)::int as total
    from work w
    join entry e on e.work_id = w.id
    where e.review is not null or w.type = 'album'
    group by w.type
  `;

  const counts = { film: 0, game: 0, album: 0 };
  for (const c of countRows) {
    if (c.type in counts) counts[c.type] = c.total;
  }
  const totalAll = counts.film + counts.game + counts.album;
  const totalFiltered = tipo ? counts[tipo] : totalAll;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);
  const offset = (currentPage - 1) * PAGE_SIZE;

  const rows = await sql`
    select * from (
      select distinct on (w.id)
        w.id, w.type, w.title, w.year, w.poster_url,
        e.source, e.review, e.spoilers, e.url,
        e.rating * 5 / e.rating_scale as score, e.rating,
        to_char(e.watched_on, 'DD-MM-YYYY') as seen, e.watched_on
      from work w
      join entry e on e.work_id = w.id
      where (e.review is not null or w.type = 'album')
        and (${tipo} = '' or w.type = ${tipo})
      order by w.id, e.watched_on desc nulls last
    ) t
    order by watched_on desc nulls last, title
    limit ${PAGE_SIZE} offset ${offset}
  `;

  const startItem = totalFiltered === 0 ? 0 : offset + 1;
  const endItem = offset + rows.length;

  return (
    <main className="page-shell">
      <header className="hero">
        <div className="hero-top">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">🐇</span>
            <div>
              <h1>BunnyHub</h1>
              <p className="subtitle">
                Bitácora de reseñas de cine, videojuegos y discos desde Letterboxd, Backloggd y AOTY.
              </p>
            </div>
          </div>
          <div className="total-badge" aria-label={`Total de ${totalAll} registros`}>
            <span className="total-num">{totalAll}</span>
            <span className="total-label">registros</span>
          </div>
        </div>

        <nav className="filters" aria-label="Filtrar por tipo">
          {FILTERS.map(([value, label]) => {
            const count = value ? counts[value] : totalAll;
            const icon = value ? TYPE_META[value].icon : '✨';
            return (
              <Link
                key={value || 'all'}
                href={buildHref(value, 1)}
                className={`filter-pill${tipo === value ? ' is-active' : ''}`}
                aria-current={tipo === value ? 'page' : undefined}
              >
                <span aria-hidden="true">{icon}</span>
                <span>{label}</span>
                <span className="filter-count">{count}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <div className="results-bar">
        <p className="results-summary">
          {totalFiltered === 0 ? (
            'No hay reseñas para mostrar.'
          ) : (
            <>
              Mostrando <strong>{startItem}–{endItem}</strong> de <strong>{totalFiltered}</strong>
            </>
          )}
        </p>
        {totalPages > 1 && (
          <div className="results-page-controls">
            <span className="page-indicator">
              Página {currentPage} de {totalPages}
            </span>
            <div className="mini-nav">
              {currentPage > 1 ? (
                <Link href={buildHref(tipo, currentPage - 1)} className="mini-btn" aria-label="Página anterior">
                  ←
                </Link>
              ) : (
                <span className="mini-btn is-disabled" aria-disabled="true">←</span>
              )}
              {currentPage < totalPages ? (
                <Link href={buildHref(tipo, currentPage + 1)} className="mini-btn" aria-label="Página siguiente">
                  →
                </Link>
              ) : (
                <span className="mini-btn is-disabled" aria-disabled="true">→</span>
              )}
            </div>
          </div>
        )}
      </div>

      {rows.length > 0 ? (
        <ul className="review-list">
          {rows.map(r => {
            const meta = TYPE_META[r.type] ?? { label: r.type, icon: '•', sourceFallback: '' };
            const sourceLabel = SOURCE_LABELS[r.source] ?? meta.sourceFallback;
            return (
              <li key={r.id} className={`review-card type-${r.type}`}>
                <div className={`poster-wrap ${r.type}`}>
                  {r.poster_url ? (
                    <img
                      className={r.type}
                      src={r.poster_url}
                      alt={`Portada de ${r.title}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className={`noposter ${r.type}`} aria-hidden="true">
                      <span>{meta.icon}</span>
                    </span>
                  )}
                </div>

                <div className="card-body">
                  <div className="card-eyebrow">
                    <span className={`type-badge badge-${r.type}`}>
                      <span aria-hidden="true">{meta.icon}</span>
                      <span>{meta.label}</span>
                    </span>
                    {sourceLabel && <span className="source-tag">{sourceLabel}</span>}
                    {r.seen && <time className="date-tag">{r.seen}</time>}
                  </div>

                  <h2 className="card-title">
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noreferrer noopener">
                        {r.title}
                        <span className="ext-arrow" aria-hidden="true"> ↗</span>
                      </a>
                    ) : (
                      <span>{r.title}</span>
                    )}
                    {r.year > 0 && <span className="year-tag">{r.year}</span>}
                  </h2>

                  {r.rating !== null && r.score !== null && (
                    <div className="card-meta">
                      <RatingBadge row={r} />
                    </div>
                  )}

                  {r.review && (
                    r.spoilers ? (
                      <details className="spoiler-box">
                        <summary>⚠️ Reseña con spoilers (clic para revelar)</summary>
                        <blockquote className="review-text">{r.review}</blockquote>
                      </details>
                    ) : (
                      <blockquote className="review-text">{r.review}</blockquote>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty-state">
          <p>No se encontraron reseñas en esta categoría.</p>
          {tipo && (
            <Link href="/" className="filter-pill is-active">
              Ver todo
            </Link>
          )}
        </div>
      )}

      <Pagination tipo={tipo} currentPage={currentPage} totalPages={totalPages} />

      <footer className="site-footer">
        <small>
          This product uses the TMDB API but is not endorsed or certified by TMDB. Datos de juegos: IGDB.
        </small>
      </footer>
    </main>
  );
}
