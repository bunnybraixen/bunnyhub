import { sql } from './db.js';
import { coverQuery } from './goodreads.js';
import { findAlbumCover } from './musicbrainz.js';
import { findBookCover } from './openlibrary.js';

// Portadas de discos y libros en tandas cortas, para no pasar el tiempo máximo de Vercel (60 s):
// no empieza otra obra pasados 20 s y ninguna espera más de 25 s.
const BATCH = 5;
const START_LIMIT_MS = 20_000;
const ITEM_LIMIT_MS = 25_000;

function withTimeout(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('tardó demasiado')), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

async function findCover({ type, title, payload }) {
  if (type === 'album') return (await findAlbumCover(title))?.coverUrl ?? null;
  const [Title, Author] = title.split(/ — (?=[^—]*$)/);
  return findBookCover(coverQuery(payload ?? { Title, Author }));
}

const missing = afterId => sql`
  w.type in ('album', 'book') and w.id > ${afterId}
  and (w.poster_url is null or (w.type = 'album' and w.poster_url like '%albumoftheyear.org%'))`;

export async function countMissingCovers() {
  const [{ n }] = await sql`select count(*)::int as n from work w where ${missing(0)}`;
  return n;
}

// Procesa una tanda desde afterId. Quien llama repite con nextId hasta que sea null.
export async function coverBatch(afterId = 0) {
  const start = Date.now();
  const works = await sql`
    select w.id, w.type, w.title, r.payload
    from work w
    left join lateral (
      select r.payload from entry e
      join raw_item r on r.source = 'goodreads' and r.payload->>'Book Id' = e.entry_key
      where w.type = 'book' and e.work_id = w.id and e.source = 'goodreads'
      order by (r.payload ? 'ISBN13') desc, r.imported_at desc limit 1
    ) r on true
    where ${missing(afterId)}
    order by w.id limit ${BATCH}`;

  let found = 0;
  let checked = 0;
  let last = afterId;
  for (const w of works) {
    if (checked && Date.now() - start > START_LIMIT_MS) break;
    try {
      const url = await withTimeout(findCover(w), ITEM_LIMIT_MS);
      if (url) {
        await sql`update work set poster_url = ${url} where id = ${w.id}`;
        found++;
      }
    } catch (e) {
      console.error(`Portada de "${w.title}": ${e.message}`);
    }
    last = w.id;
    checked++;
  }
  const done = checked === works.length && works.length < BATCH;
  return { checked, found, nextId: done ? null : last };
}
