import Link from 'next/link';
import { notFound } from 'next/navigation';
import { sql } from '../../../lib/db.js';
import { ANIMAL_MAP, SOURCE_LABELS, TYPE_META, VALID_COLOR_IDS } from '../../../lib/reviews.js';
import RatingBadge from '../../components/RatingBadge.js';
import CommentForm from './CommentForm.js';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const workId = Number.parseInt(id, 10);
  if (!Number.isFinite(workId) || workId <= 0) {
    return { title: 'Reseña — BunnyHub' };
  }
  const [row] = await sql`select title from work where id = ${workId} limit 1`;
  return {
    title: row ? `${row.title} — BunnyHub` : 'Reseña no encontrada — BunnyHub',
  };
}

async function getComments(workId) {
  try {
    const rows = await sql`
      select
        id,
        author_name,
        author_color,
        author_animal,
        body,
        to_char(created_at at time zone 'America/Santiago', 'DD-MM-YYYY · HH24:MI') as created_label
      from comment
      where work_id = ${workId}
      order by created_at desc, id desc
    `;
    return { comments: rows, tableReady: true };
  } catch (err) {
    if (err?.code === '42P01') {
      return { comments: [], tableReady: false };
    }
    throw err;
  }
}

export default async function ReviewDetailPage({ params, searchParams }) {
  const { id } = await params;
  const workId = Number.parseInt(id, 10);
  if (!Number.isFinite(workId) || workId <= 0) notFound();

  const sp = await searchParams;
  const rawVolver = Array.isArray(sp?.volver) ? sp.volver[0] : sp?.volver;
  const backHref = typeof rawVolver === 'string' && rawVolver.startsWith('/') && !rawVolver.startsWith('//')
    ? rawVolver
    : '/';

  const [review] = await sql`
    select distinct on (w.id)
      w.id, w.type, w.title, w.year, w.poster_url,
      e.source, e.review, e.spoilers, e.url,
      e.rating * 5 / e.rating_scale as score, e.rating,
      to_char(e.watched_on, 'DD-MM-YYYY') as seen
    from work w
    join entry e on e.work_id = w.id
    where w.id = ${workId}
      and (e.review is not null or w.type in ('album', 'book'))
    order by w.id, e.watched_on desc nulls last
  `;

  if (!review) notFound();

  const { comments, tableReady } = await getComments(workId);
  const meta = TYPE_META[review.type] ?? { label: review.type, icon: '•', sourceFallback: '' };
  const sourceLabel = SOURCE_LABELS[review.source] ?? meta.sourceFallback;

  return (
    <main className="page-shell">
      <div className="detail-topbar">
        <Link href={backHref} className="back-link">
          ← Volver a reseñas
        </Link>
        <Link href="/" className="brand-mini">
          <span aria-hidden="true">🐇</span>
          <span>BunnyHub</span>
        </Link>
      </div>

      <article className={`review-card detail-card type-${review.type}`}>
        <div className={`poster-wrap detail-poster ${review.type}`}>
          {review.poster_url ? (
            <img
              className={review.type}
              src={review.poster_url}
              alt={`Portada de ${review.title}`}
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className={`noposter ${review.type}`} aria-hidden="true">
              <span>{meta.icon}</span>
            </span>
          )}
        </div>

        <div className="card-body">
          <div className="card-eyebrow">
            <span className={`type-badge badge-${review.type}`}>
              <span aria-hidden="true">{meta.icon}</span>
              <span>{meta.label}</span>
            </span>
            {sourceLabel && <span className="source-tag">{sourceLabel}</span>}
            {review.seen && <time className="date-tag">{review.seen}</time>}
          </div>

          <h1 className="detail-title">
            <span>{review.title}</span>
            {review.year > 0 && <span className="year-tag">{review.year}</span>}
          </h1>

          {(review.rating !== null && review.score !== null) || review.url ? (
            <div className="card-meta detail-meta">
              <RatingBadge row={review} />
              {review.url && (
                <a
                  href={review.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="source-btn"
                >
                  Ver en {sourceLabel || 'sitio original'} ↗
                </a>
              )}
            </div>
          ) : null}

          {review.review ? (
            review.spoilers ? (
              <details className="spoiler-box" open>
                <summary>⚠️ Reseña con spoilers</summary>
                <blockquote className="review-text">{review.review}</blockquote>
              </details>
            ) : (
              <blockquote className="review-text">{review.review}</blockquote>
            )
          ) : (
            <p className="no-review-note">Este registro solo tiene calificación (sin texto de reseña).</p>
          )}
        </div>
      </article>

      <section className="comments-section" aria-labelledby="comments-heading">
        <div className="comments-header">
          <h2 id="comments-heading">Comentarios</h2>
          <span className="comments-count-pill">{comments.length}</span>
        </div>

        {!tableReady && (
          <p className="form-feedback is-error">
            La tabla de comentarios aún no existe en la base de datos. Ejecuta la migración SQL para habilitarlos.
          </p>
        )}

        <CommentForm workId={workId} disabled={!tableReady} />

        {comments.length > 0 ? (
          <ul className="comment-list">
            {comments.map(c => {
              const animal = ANIMAL_MAP[c.author_animal] ?? ANIMAL_MAP.rabbit;
              const safeColor = VALID_COLOR_IDS.has(c.author_color) ? c.author_color : 'violet';
              return (
                <li key={c.id} className="comment-item">
                  <div className="comment-item-header">
                    <span className="comment-author-badge">
                      <span className="comment-avatar" title={animal.label} aria-hidden="true">
                        {animal.emoji}
                      </span>
                      <strong className="comment-author-name" data-color={safeColor}>
                        {c.author_name}
                      </strong>
                    </span>
                    <time className="comment-date">{c.created_label}</time>
                  </div>
                  <p className="comment-body">{c.body}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          tableReady && (
            <p className="comments-empty">Todavía no hay comentarios. ¡Sé el primero en dejar uno!</p>
          )
        )}
      </section>

      <footer className="site-footer">
        <small>
          This product uses the TMDB API but is not endorsed or certified by TMDB. Datos de juegos: IGDB.
        </small>
      </footer>
    </main>
  );
}
