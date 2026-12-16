import { createHash } from 'node:crypto';
import { sql } from './db.js';

export async function save(e, raw, source = 'letterboxd') {
  const hash = createHash('sha256').update(JSON.stringify(raw)).digest('hex');
  await sql`insert into raw_item (source, hash, payload)
    values (${source}, ${hash}, ${sql.json(raw)}) on conflict do nothing`;

  const [work] = await sql`
    insert into work (type, title, year, tmdb_id, igdb_id)
    values (${e.type ?? 'film'}, ${e.title}, ${e.year ?? 0}, ${e.tmdbId ?? null}, ${e.igdbId ?? null})
    on conflict on constraint work_identity
    do update set tmdb_id = coalesce(excluded.tmdb_id, work.tmdb_id)
    returning id`;

  const key = e.key ?? `${e.title}|${e.year}|${e.watchedOn ?? ''}`;
  await sql`
    insert into entry (work_id, source, entry_key, rating, rating_scale, review, spoilers, watched_on, url)
    values (${work.id}, ${source}, ${key}, ${e.rating}, ${e.scale ?? 5}, ${e.review},
      ${e.spoilers ?? false}, ${e.watchedOn}, ${e.url ?? null})
    on conflict (source, entry_key) do update set
      rating = coalesce(excluded.rating, entry.rating),
      review = coalesce(excluded.review, entry.review),
      spoilers = excluded.spoilers or entry.spoilers,
      url = coalesce(excluded.url, entry.url)`;
}
