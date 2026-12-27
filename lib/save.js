import { createHash } from 'node:crypto';
import { unlessBlocked } from './blocked.js';

export const rawHash = raw => createHash('sha256').update(JSON.stringify(raw)).digest('hex');

// Guarda una reseña. Devuelve false si la obra está bloqueada desde /sync.
// Con db (una transacción que ya tiene el candado y revisó los bloqueos) escribe directo.
export async function save(e, raw, source = 'letterboxd', db = null) {
  const type = e.type ?? 'film';
  const key = e.key ?? `${e.title}|${e.year}|${e.watchedOn ?? ''}`;

  const write = tx => Promise.all([
    tx`insert into raw_item (source, hash, payload)
      values (${source}, ${rawHash(raw)}, ${tx.json(raw)}) on conflict do nothing`,
    tx`
      with w as (
        insert into work (type, title, year, tmdb_id, igdb_id)
        values (${type}, ${e.title}, ${e.year ?? 0}, ${e.tmdbId ?? null}, ${e.igdbId ?? null})
        on conflict on constraint work_identity
        do update set tmdb_id = coalesce(excluded.tmdb_id, work.tmdb_id)
        returning id
      )
      insert into entry (work_id, source, entry_key, rating, rating_scale, review, spoilers, watched_on, url)
      select w.id, ${source}::text, ${key}::text, ${e.rating}::numeric, ${e.scale ?? 5}::numeric, ${e.review}::text,
        ${e.spoilers ?? false}::boolean, ${e.watchedOn}::date, ${e.url ?? null}::text
      from w
      on conflict (source, entry_key) do update set
        rating = coalesce(excluded.rating, entry.rating),
        review = coalesce(excluded.review, entry.review),
        spoilers = excluded.spoilers or entry.spoilers,
        url = coalesce(excluded.url, entry.url)`,
  ]);

  if (db) {
    await write(db);
    return true;
  }
  return unlessBlocked({ type, source, key, title: e.title, year: e.year }, write);
}
