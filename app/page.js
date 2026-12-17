import { sql } from '../lib/db.js';
export const dynamic = 'force-dynamic';

const stars = v => '★'.repeat(Math.floor(v)) + (v % 1 ? '½' : '');

const types = { film: '🎬', game: '🎮', album: '🎵' };
const filters = [['', 'Todo'], ['film', '🎬 Películas'], ['game', '🎮 Juegos'], ['album', '🎵 Discos']];

export default async function Home({ searchParams }) {
  const { tipo = '' } = await searchParams;
  const rows = await sql`
    select * from (
      select distinct on (w.id) w.id, w.type, w.title, w.year, w.poster_url, e.review, e.spoilers, e.url,
        e.rating * 5 / e.rating_scale as score, e.rating,
        to_char(e.watched_on, 'DD-MM-YYYY') as seen, e.watched_on
      from work w join entry e on e.work_id = w.id
      where e.review is not null or w.type = 'album'
      order by w.id, e.watched_on desc nulls last
    ) t order by watched_on desc nulls last, title`;

  return (
    <main>
      <h1>BunnyHub</h1>
      <nav>
        {filters.map(([value, label]) => (
          <a key={value} href={value ? `/?tipo=${value}` : '/'} aria-current={tipo === value ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      <ul>
        {rows.filter(r => !tipo || r.type === tipo).map(r => (
          <li key={r.id}>
                {r.poster_url ? <img className={r.type} src={r.poster_url} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="noposter" />}
                <div>
                  <span title={{ film: 'Película', game: 'Juego', album: 'Disco' }[r.type]}>{types[r.type]}</span>{' '}
                  {r.url ? <a href={r.url}>{r.title}</a> : <b>{r.title}</b>} <small>{r.year || ''}</small>
                  <p className="meta">
                    {r.score && <strong>{r.type === 'album' ? `${Number(r.rating)}/100` : stars(Math.round(r.score * 2) / 2)}</strong>} <small>{r.seen}</small>
                  </p>
                  {r.review && (r.spoilers
                    ? <details><summary>Reseña con spoilers</summary><blockquote>{r.review}</blockquote></details>
                    : <blockquote>{r.review}</blockquote>)}
                </div>
              </li>
        ))}
      </ul>
      <footer><small>This product uses the TMDB API but is not endorsed or certified by TMDB. Datos de juegos: IGDB.</small></footer>
    </main>
  );
}
