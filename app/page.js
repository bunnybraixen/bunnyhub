import { sql } from '../lib/db.js';
export const dynamic = 'force-dynamic';

export default async function Home() {
  const films = await sql`
    select * from (
      select distinct on (w.id) w.id, w.title, w.year, e.rating, e.review, e.url,
        to_char(e.watched_on, 'DD-MM-YYYY') as seen, e.watched_on
      from work w join entry e on e.work_id = w.id
      where w.type = 'film'
      order by w.id, e.watched_on desc nulls last
    ) t order by watched_on desc nulls last, title`;

  return (
    <main>
      <h1>BunnyHub</h1>
      <p>{films.length ? `${films.length} películas` : 'Aún no hay películas. Importa tu ZIP de Letterboxd.'}</p>
      <ul>
        {films.map(f => (
          <li key={f.id}>
            <div>
              <a href={f.url}>{f.title}</a> <small>{f.year || ''}</small>
              {f.review && <blockquote>{f.review}</blockquote>}
            </div>
            <div className="meta">
              {f.rating && <strong>{'★'.repeat(Math.floor(f.rating))}{f.rating % 1 ? '½' : ''}</strong>}
              <small>{f.seen}</small>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
