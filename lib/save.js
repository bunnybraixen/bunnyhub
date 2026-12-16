import { createHash } from 'node:crypto';
import { sql } from './db.js';

// Guarda el dato crudo, la obra y el registro. Repetir la importación no duplica.
export async function save(e, raw) {
  const hash = createHash('sha256').update(JSON.stringify(raw)).digest('hex');
  await sql`insert into raw_item (source, hash, payload)
    values ('letterboxd', ${hash}, ${sql.json(raw)}) on conflict do nothing`;

  const [work] = await sql`
    insert into work (type, title, year, tmdb_id)
    values ('film', ${e.title}, ${e.year}, ${e.tmdbId})
    on conflict (type, title, year)
    do update set tmdb_id = coalesce(excluded.tmdb_id, work.tmdb_id)
    returning id`;

  const key = `${e.title}|${e.year}|${e.watchedOn ?? ''}`;
  await sql`
    insert into entry (work_id, source, entry_key, rating, review, watched_on, url)
    values (${work.id}, 'letterboxd', ${key}, ${e.rating}, ${e.review}, ${e.watchedOn}, ${e.url})
    on conflict (source, entry_key) do update set
      rating = coalesce(excluded.rating, entry.rating),
      review = coalesce(excluded.review, entry.review),
      url = coalesce(excluded.url, entry.url)`;
}
