import Form from 'next/form';
import Link from 'next/link';
import { after } from 'next/server';
import { adminState } from '../lib/auth.js';
import { sql } from '../lib/db.js';
import { SOURCE_LABELS, TYPE_META } from '../lib/reviews.js';
import { syncIfStale } from '../lib/sync.js';
import RatingBadge from './components/RatingBadge.js';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;
const VALID_TYPES = new Set(['film', 'game', 'album', 'book']);

const FILTERS = [
  ['', 'Todo'],
  ['film', 'Películas'],
  ['game', 'Juegos'],
  ['album', 'Discos'],
  ['book', 'Libros'],
];

function buildHref(tipo, pagina = 1, q = '') {
  const params = new URLSearchParams();
  if (tipo) params.set('tipo', tipo);
  if (q) params.set('q', q);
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

async function getCommentCounts(workIds) {
  if (!workIds.length) return new Map();
  try {
    const rows = await sql`
      select work_id, count(*)::int as total
      from comment
      where work_id = any(${workIds})
      group by work_id
    `;
    return new Map(rows.map(r => [r.work_id, r.total]));
  } catch (err) {
    if (err?.code === '42P01') return new Map();
    throw err;
  }
}

// Base vacía y panel sin contraseña: la portada enlaza a /sync para empezar
async function needsSetup() {
  const [{ empty }] = await sql`select not exists (select 1 from work) as empty`;
  return empty && (await adminState()) === 'setup';
}

function Pagination({ tipo, q, currentPage, totalPages }) {
  if (totalPages <= 1) return null;
  const items = getPageItems(currentPage, totalPages);

  return (
    <nav className="pagination" aria-label="Paginación de reseñas">
      {currentPage > 1 ? (
        <Link className="page-btn page-nav" href={buildHref(tipo, currentPage - 1, q)} aria-label="Página anterior">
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
              href={buildHref(tipo, item, q)}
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
        <Link className="page-btn page-nav" href={buildHref(tipo, currentPage + 1, q)} aria-label="Página siguiente">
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
  // Trae reseñas nuevas de Letterboxd y Backloggd después de responder,
  // como mucho una vez cada 15 minutos (ver lib/sync.js).
  after(() => syncIfStale().catch(e => console.error('Sync en segundo plano:', e.message)));

  const sp = await searchParams;
  const rawTipo = Array.isArray(sp?.tipo) ? sp.tipo[0] : sp?.tipo;
  const tipo = VALID_TYPES.has(rawTipo) ? rawTipo : '';

  const rawQ = Array.isArray(sp?.q) ? sp.q[0] : sp?.q;
  const query = typeof rawQ === 'string' ? rawQ.trim() : '';
  const pattern = `%${query.replace(/[!%_]/g, '!$&')}%`;

  const rawPage = Array.isArray(sp?.pagina)
    ? sp.pagina[0]
    : (sp?.pagina ?? (Array.isArray(sp?.page) ? sp.page[0] : sp?.page));
  const parsedPage = Number.parseInt(rawPage ?? '1', 10);
  const requestedPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const countRows = await sql`
    select w.type,
      count(distinct w.id)::int as total,
      count(distinct w.id) filter (where ${query} = '' or w.title ilike ${pattern} escape '!')::int as matched
    from work w
    join entry e on e.work_id = w.id
    where e.review is not null or w.type in ('album', 'book')
    group by w.type
  `;

  const allCounts = { film: 0, game: 0, album: 0, book: 0 };
  const matchedCounts = { film: 0, game: 0, album: 0, book: 0 };
  for (const c of countRows) {
    if (c.type in allCounts) {
      allCounts[c.type] = c.total;
      matchedCounts[c.type] = c.matched;
    }
  }
  const totalAll = allCounts.film + allCounts.game + allCounts.album + allCounts.book;
  const totalMatchedAll = matchedCounts.film + matchedCounts.game + matchedCounts.album + matchedCounts.book;
  const totalFiltered = tipo ? matchedCounts[tipo] : totalMatchedAll;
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
      where (e.review is not null or w.type in ('album', 'book'))
        and (${tipo} = '' or w.type = ${tipo})
        and (${query} = '' or w.title ilike ${pattern} escape '!')
      order by w.id, e.watched_on desc nulls last
    ) t
    order by watched_on desc nulls last, title
    limit ${PAGE_SIZE} offset ${offset}
  `;

  const commentCounts = await getCommentCounts(rows.map(r => r.id));
  const showSetup = totalAll === 0 && (await needsSetup());
  const currentHref = buildHref(tipo, currentPage, query);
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
                Bitácora de reseñas de cine, videojuegos, discos y libros desde Letterboxd, Backloggd, AOTY y Goodreads.
              </p>
            </div>
          </div>
          <div className="total-badge" aria-label={`Total de ${totalAll} registros`}>
            <span className="total-num">{totalAll}</span>
            <span className="total-label">registros</span>
          </div>
        </div>

        <Form action="/" className="search-form" role="search">
          {tipo && <input type="hidden" name="tipo" value={tipo} />}
          <div className="search-field">
            <svg className="search-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20L16.2 16.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              key={query}
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Buscar por título, artista o autor..."
              aria-label="Buscar por título, artista o autor"
            />
            {query && (
              <Link href={buildHref(tipo, 1, '')} className="search-clear" aria-label="Limpiar búsqueda">
                ✕
              </Link>
            )}
          </div>
          <button type="submit" className="search-submit">
            Buscar
          </button>
        </Form>

        <nav className="filters" aria-label="Filtrar por tipo">
          {FILTERS.map(([value, label]) => {
            const count = value ? matchedCounts[value] : totalMatchedAll;
            const icon = value ? TYPE_META[value].icon : '✨';
            return (
              <Link
                key={value || 'all'}
                href={buildHref(value, 1, query)}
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
            query ? (
              <>
                No hay títulos que coincidan con <strong>“{query}”</strong>.
              </>
            ) : (
              'No hay reseñas para mostrar.'
            )
          ) : (
            <>
              Mostrando <strong>{startItem}–{endItem}</strong> de <strong>{totalFiltered}</strong>
              {query && (
                <>
                  {' '}para <strong>“{query}”</strong>
                </>
              )}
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
                <Link href={buildHref(tipo, currentPage - 1, query)} className="mini-btn" aria-label="Página anterior">
                  ←
                </Link>
              ) : (
                <span className="mini-btn is-disabled" aria-disabled="true">←</span>
              )}
              {currentPage < totalPages ? (
                <Link href={buildHref(tipo, currentPage + 1, query)} className="mini-btn" aria-label="Página siguiente">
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
            const commentsTotal = commentCounts.get(r.id) ?? 0;
            const detailHref = currentHref === '/'
              ? `/resena/${r.id}`
              : `/resena/${r.id}?volver=${encodeURIComponent(currentHref)}`;
            return (
              <li key={r.id} className={`review-card type-${r.type}`}>
                <div className={`poster-wrap ${r.type}`}>
                  <Link href={detailHref} className="poster-link" aria-label={`Ver reseña y comentarios de ${r.title}`}>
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
                  </Link>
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
                    <Link href={detailHref} className="title-detail-link">
                      {r.title}
                    </Link>
                    {r.year > 0 && <span className="year-tag">{r.year}</span>}
                    {r.url && (
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="ext-link"
                        title={`Abrir en ${sourceLabel || 'sitio original'}`}
                        aria-label={`Abrir ${r.title} en ${sourceLabel || 'sitio original'}`}
                      >
                        ↗
                      </a>
                    )}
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

                  <div className="card-actions">
                    <Link href={detailHref} className="comment-link">
                      <span aria-hidden="true">💬</span>
                      <span>
                        {commentsTotal > 0
                          ? `${commentsTotal} ${commentsTotal === 1 ? 'comentario' : 'comentarios'}`
                          : 'Comentarios'}
                      </span>
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty-state">
          <p>{showSetup ? 'BunnyHub todavía está vacío.' : 'No se encontraron reseñas con los filtros actuales.'}</p>
          {showSetup && (
            <Link href="/sync" prefetch={false} className="filter-pill is-active">
              Configurar el panel
            </Link>
          )}
          {(tipo || query) && (
            <Link href="/" className="filter-pill is-active">
              Ver todo
            </Link>
          )}
        </div>
      )}

      <Pagination tipo={tipo} q={query} currentPage={currentPage} totalPages={totalPages} />

      <footer className="site-footer">
        <small>
          This product uses the TMDB API but is not endorsed or certified by TMDB. Datos de juegos: IGDB. Portadas de libros: Open Library.
        </small>
      </footer>
    </main>
  );
}
