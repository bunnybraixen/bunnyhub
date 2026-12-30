import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { unlessBlocked } from './blocked.js';
import { sql } from './db.js';
import { syncGoodreads } from './goodreads-widget.js';
import { save } from './save.js';
import { decode } from './text.js';

// Sincronización automática desde los RSS públicos de Letterboxd y Backloggd
// y el widget público de Goodreads.
// La usan los scripts (npm run rss / npm run backloggd-rss), la ruta /api/sync
// (cron de Vercel) y la portada, que la lanza en segundo plano si pasó el intervalo.

const UA = { 'User-Agent': 'BunnyHub/1.0 (+https://bunnyhub-ten.vercel.app)' };
const parser = () => new XMLParser({ parseTagValue: false });

async function fetchFeed(url) {
  const res = await fetch(url, { headers: UA, cache: 'no-store' });
  if (!res.ok) throw new Error(`${new URL(url).host} respondió ${res.status}`);
  const xml = parser().parse(await res.text());
  return [xml.rss?.channel?.item ?? []].flat().filter(Boolean);
}

// ---------- Letterboxd ----------

// La descripción trae póster y reseña en HTML; "Watched on ..." significa sin reseña.
function reviewOf(html = '') {
  const text = decode(String(html)
    .replace(/<p>\s*<img[^>]*>\s*<\/p>/g, '')
    .replace(/<p>\s*<em>This review may contain spoilers\.<\/em>\s*<\/p>/g, '')
    .replace(/<br\s*\/?>|<\/p>/g, '\n')
    .replace(/<[^>]+>/g, '')).trim();
  return !text || /^Watched on \w+day/.test(text) ? null : text;
}

function feedPoster(html = '') {
  const src = String(html).match(/<img[^>]+src="([^"]+)"/)?.[1];
  return src && /^https:\/\/[a-z0-9.-]*ltrbxd\.com\//.test(src) ? decode(src) : null;
}

async function tmdbPoster(tmdbId) {
  const token = process.env.TMDB_TOKEN?.trim();
  if (!token || !tmdbId) return null;
  const short = token.length < 50;
  const url = `https://api.themoviedb.org/3/movie/${tmdbId}${short ? `?api_key=${encodeURIComponent(token)}` : ''}`;
  try {
    const res = await fetch(url, short ? { cache: 'no-store' } : { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const movie = await res.json();
    return movie.poster_path ? `https://image.tmdb.org/t/p/w342${movie.poster_path}` : null;
  } catch {
    return null;
  }
}

export async function syncLetterboxd() {
  const user = process.env.LETTERBOXD_USER?.trim() || 'bunnybraixen';
  const items = await fetchFeed(`https://letterboxd.com/${encodeURIComponent(user)}/rss/`);
  let count = 0;
  for (const i of items) {
    if (!i['letterboxd:filmTitle']) continue; // las listas no son películas
    const entry = {
      title: decode(i['letterboxd:filmTitle']),
      year: Number(i['letterboxd:filmYear']) || 0,
      tmdbId: Number(i['tmdb:movieId']) || null,
      rating: i['letterboxd:memberRating'] ? Number(i['letterboxd:memberRating']) : null,
      review: reviewOf(i.description),
      spoilers: String(i.title).includes('(contains spoilers)'),
      watchedOn: i['letterboxd:watchedDate'] ?? null,
      url: i.link ?? null,
    };
    if (!(await save(entry, i))) continue; // bloqueada desde /sync

    // Póster para películas nuevas: TMDB si hay token; si no, el del propio RSS.
    const [work] = await sql`
      select id from work
      where type = 'film' and title = ${entry.title} and year = ${entry.year}
        and igdb_id is null and poster_url is null
      limit 1`;
    if (work) {
      const poster = (await tmdbPoster(entry.tmdbId)) ?? feedPoster(i.description);
      if (poster) await sql`update work set poster_url = ${poster} where id = ${work.id}`;
    }
    count++;
  }
  return count;
}

// ---------- Backloggd ----------

export function parseGameTitle(rawTitle = '') {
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

export async function syncBackloggd(feedArg) {
  const arg = feedArg?.trim();
  const user = process.env.BACKLOGGD_USER?.trim() || 'bunnybraixen';
  const feedUrl = arg
    ? (/^https?:\/\//i.test(arg) ? arg : `https://backloggd.com/u/${encodeURIComponent(arg)}/reviews/rss/`)
    : `https://backloggd.com/u/${encodeURIComponent(user)}/reviews/rss/`;

  const items = await fetchFeed(feedUrl);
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
    const saved = await unlessBlocked({ type: 'game', title, year, source: 'backloggd', key }, async tx => {
      await tx`
        insert into raw_item (source, hash, payload)
        values ('backloggd', ${hash}, ${tx.json(i)})
        on conflict do nothing
      `;

      // Busca si el juego ya existe (p. ej. importado desde backloggd.json con year=0 e igdb_id)
      let [work] = await tx`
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
          await tx`update work set poster_url = ${posterUrl} where id = ${work.id}`;
        }
      } else {
        [work] = await tx`
          insert into work (type, title, year, poster_url)
          values ('game', ${title}, ${year}, ${posterUrl})
          on conflict on constraint work_identity
          do update set poster_url = coalesce(work.poster_url, excluded.poster_url)
          returning id
        `;
      }

      // Si la misma reseña ya entró desde backloggd.json, solo completa su URL/nota sin duplicar
      const [existing] = review
        ? await tx`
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
        await tx`
          update entry
          set url = coalesce(url, ${url}),
              rating = coalesce(${rating}, rating)
          where id = ${existing.id}
        `;
      } else {
        await tx`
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
    });
    if (saved) count++;
  }
  return count;
}

// ---------- Orquestación ----------

// Minutos mínimos entre dos sincronizaciones lanzadas por visitas o por el cron.
export const SYNC_INTERVAL_MINUTES = 15;

// Reserva el turno de forma atómica: solo una petición a la vez gana.
async function claim(name, minutes) {
  const take = () => sql`
    insert into sync_state (name, last_run) values (${name}, now())
    on conflict (name) do update set last_run = now()
    where sync_state.last_run < now() - make_interval(mins => ${minutes})
    returning name`;
  try {
    return (await take()).length > 0;
  } catch (e) {
    if (e?.code !== '42P01') throw e;
    // Primera vez: la tabla aún no existe (equivale a db/migrate_004.sql).
    await sql`create table if not exists sync_state (
      name text primary key,
      last_run timestamptz not null default now()
    )`;
    return (await take()).length > 0;
  }
}

const SOURCES = { letterboxd: syncLetterboxd, backloggd: syncBackloggd, goodreads: syncGoodreads };

// Botón de /sync: revisa una fuente ahora mismo, sin esperar el intervalo.
// Devuelve cuántos elementos leyó y qué entradas son nuevas.
export async function syncSource(name) {
  if (!Object.hasOwn(SOURCES, name)) throw new Error('Fuente desconocida');
  await claim('rss', 0); // reinicia el intervalo para que una visita no la repita a la vez
  const [{ last }] = await sql`select coalesce(max(id), 0) as last from entry`;
  const read = await SOURCES[name]();
  const added = await sql`
    select w.title, (e.review is not null or w.type in ('album', 'book')) as visible
    from entry e join work w on w.id = e.work_id
    where e.source = ${name} and e.id > ${last}
    order by e.id`;
  return { read, added: added.map(r => ({ title: r.title, visible: r.visible })) };
}

export async function syncAll() {
  const result = {};
  for (const [name, fn] of Object.entries(SOURCES)) {
    try {
      result[name] = await fn();
    } catch (e) {
      console.error(`Sync ${name}:`, e.message);
      result[name] = `error: ${e.message}`;
    }
  }
  return result;
}

// Sincroniza solo si pasó el intervalo; con force=true siempre (cron autenticado).
export async function syncIfStale({ force = false } = {}) {
  const won = await claim('rss', force ? 0 : SYNC_INTERVAL_MINUTES);
  if (!won) return { skipped: true };
  return syncAll();
}
