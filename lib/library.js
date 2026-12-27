import { lockLibrary } from './blocked.js';
import { sql } from './db.js';
import { parseGameTitle } from './sync.js';
import { decode, titleKey } from './text.js';

// Lista, borrado permanente y bloqueos del panel /sync.

export const PAGE_SIZE = 25;
const SOURCE_OF = { film: 'letterboxd', game: 'backloggd', album: 'aoty', book: 'goodreads' };

export async function listWorks({ type = '', query = '', page = 1 }) {
  const pattern = `%${query.replace(/[!%_]/g, '!$&')}%`;
  const where = sql`(${type} = '' or w.type = ${type}) and (${query} = '' or w.title ilike ${pattern} escape '!')`;
  const [{ total }] = await sql`select count(*)::int as total from work w where ${where}`;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = await sql`
    select w.id, w.type, w.title, w.year,
      (select count(*)::int from entry e where e.work_id = w.id) as entries,
      (select count(*)::int from comment c where c.work_id = w.id) as comments
    from work w where ${where}
    order by lower(w.title), w.year, w.id
    limit ${PAGE_SIZE} offset ${(current - 1) * PAGE_SIZE}`;
  return { rows: [...rows], total, pages, current };
}

// Filas de raw_item que pertenecen a la obra. Letterboxd y el RSS de Backloggd no guardan
// una clave directa, así que se comparan por título y año.
async function relatedRaw(tx, work, keys) {
  const name = titleKey(work.title);
  const [{ alone }] = await tx`
    select not exists (select 1 from work
      where type = ${work.type} and lower(title) = lower(${work.title}) and id <> ${work.id}) as alone`;
  const rows = await tx`
    select hash, payload->>'Book Id' as book, payload->>'key' as album,
      payload->>'Name' as csv_title, payload->>'Year' as csv_year,
      payload->>'letterboxd:filmTitle' as film, payload->>'letterboxd:filmYear' as film_year,
      payload->>'id' as play, payload->>'title' as title, payload->>'guid' as guid, payload->>'link' as link
    from raw_item where source = ${SOURCE_OF[work.type]}`;

  const hashes = [];
  const years = new Set(); // solo se usan si la obra no tiene año
  const feedKeys = new Set();
  for (const r of rows) {
    if (work.type === 'book' || work.type === 'album') {
      if (keys.has(r.book ?? r.album)) hashes.push(r.hash);
    } else if (work.type === 'film') {
      const title = r.film === null ? r.csv_title : decode(r.film);
      const year = Number(r.film === null ? r.csv_year : r.film_year) || 0;
      if (title !== null && titleKey(title) === name && year === work.year) hashes.push(r.hash);
    } else {
      const key = r.guid ?? r.link; // solo en el RSS
      const feed = parseGameTitle(r.title ?? '');
      const own = keys.has(key) || (key && titleKey(feed.title) === name && (work.year ? feed.year === work.year : alone));
      if (own || keys.has(r.play)) hashes.push(r.hash);
      if (own) {
        feedKeys.add(key);
        if (feed.year) years.add(feed.year);
      }
    }
  }
  return { hashes, years, feedKeys };
}

// Borra la obra con todo lo suyo y deja el bloqueo, en una transacción.
// Devuelve el título, o null si ya no existía.
export async function deleteWork(id) {
  return sql.begin(async tx => {
    await lockLibrary(tx);
    const [work] = await tx`select id, type, title, year from work where id = ${id} for update`;
    if (!work) return null;
    const entries = await tx`select source, entry_key from entry where work_id = ${id}`;
    const { hashes, years, feedKeys } = await relatedRaw(tx, work, new Set(entries.map(e => e.entry_key)));

    const blockYears = work.year ? [work.year] : years.size ? [...years] : [0];
    const [block] = await tx`
      insert into blocked_work (type, title, title_key, years)
      values (${work.type}, ${work.title}, ${titleKey(work.title)}, ${blockYears})
      returning id`;
    const blocked = [
      ...entries.map(e => ({ source: e.source, entry_key: e.entry_key })),
      ...[...feedKeys].map(key => ({ source: 'backloggd', entry_key: key })),
    ];
    for (const b of blocked)
      await tx`insert into blocked_key (source, entry_key, blocked_id)
        values (${b.source}, ${b.entry_key}, ${block.id})
        on conflict (source, entry_key) do update set blocked_id = excluded.blocked_id`;

    await tx`delete from raw_item where source = ${SOURCE_OF[work.type]} and hash = any(${hashes})`;
    await tx`delete from entry where work_id = ${id}`;
    await tx`delete from work where id = ${id}`; // los comentarios caen con la obra
    return work.title;
  });
}

export const listBlocked = async () => [...await sql`
  select id, type, title, years, to_char(created_at at time zone 'America/Santiago', 'DD-MM-YYYY') as day
  from blocked_work order by created_at desc, id desc`];

export async function allowAgain(id) {
  const [row] = await sql`delete from blocked_work where id = ${id} returning title`;
  return row?.title ?? null;
}
