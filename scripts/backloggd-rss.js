import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { sql } from '../lib/db.js';
import { decode } from '../lib/text.js';

function parseGameTitle(rawTitle = '') {
  let clean = decode(String(rawTitle)).trim().replace(/\s+-\s+[★½]+\s*$/, '').trim();
  let year = 0;
  const yearMatch = clean.match(/\s+\((\d{4})\)\s*$/);
  if (yearMatch) {
    year = Number(yearMatch[1]) || 0;
    clean = clean.slice(0, yearMatch.index).trim();
  }
  return { title: clean, year };
}

function parseDate(pubDate) {
  if (!pubDate) return null;
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
}

const arg = process.argv[2]?.trim();
const user = process.env.BACKLOGGD_USER?.trim() || 'bunnybraixen';
const feedUrl = arg
  ? (/^https?:\/\//i.test(arg) ? arg : `https://backloggd.com/u/${encodeURIComponent(arg)}/reviews/rss/`)
  : `https://backloggd.com/u/${encodeURIComponent(user)}/reviews/rss/`;

const res = await fetch(feedUrl, {
  headers: { 'User-Agent': 'BunnyHub/1.0' },
});
if (!res.ok) throw new Error(`Backloggd RSS respondió ${res.status}`);

const xml = new XMLParser({ parseTagValue: false }).parse(await res.text());
const items = [xml.rss?.channel?.item ?? []].flat().filter(Boolean);

let count = 0;
for (const i of items) {
  const { title, year } = parseGameTitle(i.title);
  if (!title) continue;

  const review = i.description
    ? decode(String(i.description)).replace(/\r\n/g, '\n').trim() || null
    : null;
  const rawRating = i['backloggd:user_rating'];
  const rating = rawRating != null && rawRating !== '' && !Number.isNaN(Number(rawRating))
    ? Number(rawRating)
    : null;
  const watchedOn = parseDate(i.pubDate);
  const posterUrl = typeof i.image?.url === 'string' && i.image.url.startsWith('https://')
    ? i.image.url
    : null;
  const url = typeof i.link === 'string' && i.link.startsWith('http') ? i.link : null;
  const key = i.guid ? String(i.guid) : (url ?? `${title}|${year}|${watchedOn ?? ''}`);

  const hash = createHash('sha256').update(JSON.stringify(i)).digest('hex');
  await sql`
    insert into raw_item (source, hash, payload)
    values ('backloggd', ${hash}, ${sql.json(i)})
    on conflict do nothing
  `;

  // Busca si el juego ya existe (p. ej. importado desde backloggd.json con year=0 e igdb_id)
  let [work] = await sql`
    select id, poster_url
    from work
    where type = 'game'
      and (
        (${posterUrl}::text is not null and poster_url = ${posterUrl})
        or lower(title) = lower(${title})
      )
    order by igdb_id nulls last, id
    limit 1
  `;

  if (work) {
    if (posterUrl && !work.poster_url) {
      await sql`update work set poster_url = ${posterUrl} where id = ${work.id}`;
    }
  } else {
    [work] = await sql`
      insert into work (type, title, year, poster_url)
      values ('game', ${title}, ${year}, ${posterUrl})
      on conflict on constraint work_identity
      do update set poster_url = coalesce(work.poster_url, excluded.poster_url)
      returning id
    `;
  }

  // Si la misma reseña ya entró desde backloggd.json, solo completa su URL/nota sin duplicar
  const [existing] = review
    ? await sql`
        select id
        from entry
        where source = 'backloggd'
          and work_id = ${work.id}
          and entry_key <> ${key}
          and review = ${review}
        limit 1
      `
    : [];

  if (existing) {
    await sql`
      update entry
      set url = coalesce(url, ${url}),
          rating = coalesce(${rating}, rating)
      where id = ${existing.id}
    `;
  } else {
    await sql`
      insert into entry (work_id, source, entry_key, rating, rating_scale, review, spoilers, watched_on, url)
      values (${work.id}, 'backloggd', ${key}, ${rating}, 10, ${review}, false, ${watchedOn}, ${url})
      on conflict (source, entry_key) do update set
        rating = coalesce(excluded.rating, entry.rating),
        review = coalesce(excluded.review, entry.review),
        spoilers = excluded.spoilers or entry.spoilers,
        watched_on = coalesce(excluded.watched_on, entry.watched_on),
        url = coalesce(excluded.url, entry.url)
    `;
  }

  count++;
}

console.log(`Backloggd RSS: ${count} reseñas procesadas`);
await sql.end();
