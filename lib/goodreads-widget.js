import { parse } from 'node-html-parser';
import { sql } from './db.js';
import { isHidden } from './goodreads.js';
import { save } from './save.js';
import { decode } from './text.js';

// Goodreads apagó sus RSS en octubre de 2026. Esto lee el widget público de estantería,
// el mismo que ofrece para incrustar en otros sitios: no pide sesión y trae los últimos 100 libros.
// No trae fechas, año ni aviso de spoilers, y corta las reseñas largas: eso llega con el CSV.

const clean = s => decode(s ?? '').replace(/\s+/g, ' ').trim();
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
const CUT = /(\.\.\.|…)$/;

// El widget es JavaScript con el HTML dentro de una cadena. Se extrae como texto, sin ejecutarlo.
function widgetHtml(js) {
  const body = js.match(/var widget_code\s*=\s*'([\s\S]*?)'\s*;?\s*var widget_div/)?.[1];
  if (!body) throw new Error('Goodreads no devolvió el widget (¿perfil privado?)');
  return body.replace(/\\(?:u([0-9a-f]{4})|([\s\S]))/gi, (_, hex, c) =>
    hex ? String.fromCharCode(parseInt(hex, 16)) : c === 'n' ? '\n' : c);
}

function starsOf(node) {
  let total = 0;
  for (const [, kind] of (node?.innerHTML ?? '').matchAll(/red_star_(active|\d+pct)/g))
    total += kind === 'active' ? 1 : parseInt(kind, 10) / 100;
  return total || null;
}

export function parseWidget(js) {
  const root = parse(widgetHtml(js));
  // Si la estantería no existe, Goodreads muestra otra: mejor no importar nada
  if (!root.querySelector('h2 a')?.getAttribute('href')?.includes('shelf=read&'))
    throw new Error('El widget de Goodreads no corresponde a la estantería "read"');

  return root.querySelectorAll('[class^="gr_custom_each_container"]').flatMap(node => {
    const part = name => node.querySelector(`[class^="gr_custom_${name}_"]`);
    const link = part('book_container')?.querySelector('a');
    const src = link?.querySelector('img')?.getAttribute('src') ?? '';
    const title = clean(link?.getAttribute('title')); // incluye la saga, igual que el CSV
    const id = src.match(/\/books\/\d+[a-z]?\/(\d+)\./)?.[1];
    if (!id || !title) {
      console.warn('Goodreads: libro sin portada, no se puede identificar:', title);
      return [];
    }
    const reviewHtml = part('review')?.innerHTML ?? '';
    const review = decode(reviewHtml
      .replace(/\s*<br\s*\/?>\s*/gi, '\n')
      .replace(/<\/?[a-z][^>]*>/gi, '')).trim() || null;
    return [{
      key: id,
      title: `${title} — ${clean(part('author')?.querySelector('a')?.text)}`,
      rating: starsOf(part('rating')),
      review,
      poster: src.startsWith('https://') ? src.replace(/\._S[XY]\d+_(?=\.)/, '._SY475_') : null,
      url: `https://www.goodreads.com/book/show/${id}`,
    }];
  });
}

// ¿El texto del widget dice algo distinto de lo guardado, o es lo mismo (quizás cortado)?
export function reviewChanged(saved, incoming) {
  if (!incoming) return false;
  if (!saved) return true;
  const flat = s => s.replace(/\s+/g, '');
  const [a, b] = [flat(saved), flat(incoming)];
  return a !== b && !(CUT.test(b) && a.startsWith(b.replace(CUT, '')));
}

export async function syncGoodreads() {
  const user = process.env.GOODREADS_USER?.trim() || '170345951';
  const q = new URLSearchParams({
    shelf: 'read', sort: 'date_added', order: 'd', num_books: '100',
    show_title: '1', show_author: '1', show_cover: '1', show_rating: '1', show_review: '1',
    widget_id: String(Date.now()), // Goodreads guarda en caché por widget_id
  });
  const res = await fetch(`https://www.goodreads.com/review/custom_widget/${encodeURIComponent(user)}?${q}`, {
    headers: { 'User-Agent': 'BunnyHub/1.0 (+https://bunnyhub-ten.vercel.app)' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`www.goodreads.com respondió ${res.status}`);
  const books = parseWidget(await res.text()).filter(b => !isHidden(b));

  const saved = new Map((await sql`
    select e.entry_key, e.work_id, e.rating, e.review, w.poster_url
    from entry e join work w on w.id = e.work_id
    where e.source = 'goodreads'`).map(r => [r.entry_key, r]));
  // Base vacía: no se sabe cuándo se leyó cada libro, así que quedan sin fecha
  const firstRun = saved.size === 0;

  for (const { poster, ...b } of books) {
    const spoilers = /spoiler/i.test(b.review ?? '');
    const old = saved.get(b.key);
    if (!old) {
      const [title, author] = b.title.split(/ — (?=[^—]*$)/);
      await save({ ...b, type: 'book', spoilers, watchedOn: firstRun ? null : today() },
        { 'Book Id': b.key, Title: title, Author: author, origin: 'widget' }, 'goodreads');
      await sql`update work set poster_url = coalesce(poster_url, ${poster})
        where id = (select work_id from entry where source = 'goodreads' and entry_key = ${b.key})`;
      continue;
    }
    // Ya existe: solo nota y reseña. Fecha, título, año y spoilers del CSV no se tocan.
    if (b.rating !== null && b.rating !== Number(old.rating))
      await sql`update entry set rating = ${b.rating} where source = 'goodreads' and entry_key = ${b.key}`;
    if (reviewChanged(old.review, b.review))
      await sql`update entry set review = ${b.review}, spoilers = spoilers or ${spoilers}
        where source = 'goodreads' and entry_key = ${b.key}`;
    if (!old.poster_url && poster)
      await sql`update work set poster_url = ${poster} where id = ${old.work_id}`;
  }
  return books.length;
}
