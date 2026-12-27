import { lockLibrary, findBlocked } from './blocked.js';
import { sql } from './db.js';
import { isHidden, parseGoodreads } from './goodreads.js';
import { mergeAoty } from './aoty.js';
import { rawHash, save } from './save.js';

// Importación de Goodreads (CSV) y AOTY (páginas HTML guardadas).
// Primero se arma un plan sin escribir nada; applyPlan() lo guarda en una transacción.
// La usan npm run goodreads y el panel /sync.

// Error con un mensaje pensado para mostrarse a la persona que importa.
export class ImportError extends Error {}

const day = d => {
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d);
};

function problemOf(item, { keyFormat, maxRating }) {
  if (!keyFormat.test(item.key)) return 'sin identificador válido';
  if (!item.title.replace(/[—\s-]/g, '')) return 'sin título';
  if (item.title.length > 1000) return 'título demasiado largo';
  if (JSON.stringify(item).includes('\\u0000')) return 'contiene caracteres no válidos';
  if (item.rating !== null && !(item.rating >= 0 && item.rating <= maxRating)) return 'nota fuera de rango';
  if (item.year && !(Number.isInteger(item.year) && Math.abs(item.year) < 10000)) return 'año no válido';
  if (item.watchedOn && !day(item.watchedOn)) return 'fecha no válida';
  return null;
}

const savedEntries = (db, source, keys) => db`
  select e.entry_key as key, e.work_id, e.rating, e.review, e.spoilers, e.url,
    to_char(e.watched_on, 'YYYY-MM-DD') as watched_on, w.title, w.year
  from entry e join work w on w.id = e.work_id
  where e.source = ${source} and e.entry_key = any(${keys})`;

const num = v => (v === null ? null : Number(v));

// Clasifica cada obra: new, update, same, blocked, hidden o error.
async function classify(db, { type, source, keyFormat, maxRating }, items, changes) {
  const out = [];
  const seen = new Set();
  for (const item of items) {
    const problem = seen.has(item.key) ? 'repetido en el archivo' : problemOf(item, { keyFormat, maxRating });
    if (problem) out.push({ item, status: 'error', problem });
    else {
      seen.add(item.key);
      out.push({ item, status: 'new' });
    }
  }
  const valid = out.filter(r => r.status !== 'error');
  const keys = valid.map(r => r.item.key);
  const saved = new Map((await savedEntries(db, source, keys)).map(r => [r.key, r]));
  const blocked = await findBlocked(db, { type, source }, valid.map(r => r.item));

  for (const row of valid) {
    row.old = saved.get(row.item.key) ?? null;
    if (type === 'book' && isHidden(row.item)) row.status = 'hidden';
    else if (blocked.has(row.item.key)) row.status = 'blocked';
    else if (row.old) {
      row.next = changes(row.item, row.old);
      row.status = Object.entries(row.next).some(([k, v]) => v !== (k === 'rating' ? num(row.old[k]) : row.old[k]))
        ? 'update' : 'same';
    }
  }
  return out;
}

export async function planGoodreads(csv, db = sql) {
  let books;
  try {
    books = parseGoodreads(csv);
  } catch (e) {
    throw new ImportError(/^No parece/.test(e.message) ? e.message : `El CSV no se puede leer: ${e.message}`);
  }
  // El CSV manda sobre lo guardado (incluso si quita la nota o la reseña)
  const rows = await classify(db, { type: 'book', source: 'goodreads', keyFormat: /^\d+$/, maxRating: 5 }, books, b => ({
    title: b.title, year: b.year, rating: b.rating, review: b.review, spoilers: b.spoilers, watched_on: b.watchedOn,
  }));
  return { type: 'book', source: 'goodreads', rows };
}

export async function planAoty(files, db = sql) {
  const { albums, pages } = mergeAoty(files);
  // Actualiza sin borrar nada: sin reseña en el archivo se conserva la guardada, con su fecha y su enlace
  const rows = await classify(db, { type: 'album', source: 'aoty', keyFormat: /^album:\d+$/, maxRating: 100 }, albums, (a, old) => {
    const keep = old.review && !a.review;
    return {
      rating: a.rating ?? num(old.rating),
      review: a.review ?? old.review,
      watched_on: keep ? old.watched_on : a.watchedOn ?? old.watched_on,
      url: keep ? old.url : a.url ?? old.url,
    };
  });
  return { type: 'album', source: 'aoty', rows, pages };
}

const saveRaw = (tx, source, raws) => tx`
  insert into raw_item (source, hash, payload)
  select ${source}::text, r.hash, r.payload
  from jsonb_to_recordset(${tx.json(raws.map(raw => ({ hash: rawHash(raw), payload: raw })))}::jsonb) as r(hash text, payload jsonb)
  on conflict do nothing`;

function updateRow(tx, { type, source }, { item, old, next }) {
  if (type === 'album')
    return tx`update entry set rating = ${next.rating}, review = ${next.review},
      watched_on = ${next.watched_on}, url = ${next.url}
      where source = ${source} and entry_key = ${item.key}`;
  // Se conserva el work para no perder portada ni comentarios. Si otra edición
  // ya ocupa ese título y año, el work queda como estaba.
  return Promise.all([
    tx`update work w set title = ${next.title}, year = ${next.year}
      where w.id = ${old.work_id} and not exists (
        select 1 from work o where o.type = 'book' and o.title = ${next.title}
          and o.year = ${next.year} and o.igdb_id is null and o.id <> w.id)`,
    tx`update entry set rating = ${next.rating}, review = ${next.review}, spoilers = ${next.spoilers},
      watched_on = ${next.watched_on}, url = coalesce(url, ${item.url})
      where source = ${source} and entry_key = ${item.key}`,
  ]);
}

// Vuelve a armar el plan dentro de la transacción (makePlan recibe tx) y lo guarda todo o nada.
export async function applyPlan(makePlan) {
  return sql.begin(async tx => {
    await lockLibrary(tx);
    const plan = await makePlan(tx);
    const by = status => plan.rows.filter(r => r.status === status);

    // Si un libro oculto ya se había importado, sale de la página
    const hidden = by('hidden').filter(r => r.old).map(r => r.item.key);
    if (hidden.length)
      await tx`delete from entry where source = ${plan.source} and entry_key = any(${hidden})`;

    const touched = [...by('update'), ...(plan.type === 'book' ? by('same') : [])];
    if (touched.length) await saveRaw(tx, plan.source, touched.map(r => r.item.raw));

    const updates = by('update');
    const news = by('new');
    for (let i = 0; i < updates.length; i += 50)
      await Promise.all(updates.slice(i, i + 50).map(r => updateRow(tx, plan, r)));
    for (let i = 0; i < news.length; i += 50)
      await Promise.all(news.slice(i, i + 50).map(({ item: { raw, usedDateAdded, cover, ...e } }) =>
        save({ ...e, type: plan.type, scale: plan.type === 'album' ? 100 : 5 }, raw, plan.source, tx)));
    return plan;
  });
}

// ---------- Archivos subidos al panel ----------

export const MAX_UPLOAD = 2 * 1024 * 1024; // entre todos los archivos
const MAX_FILES = 20;

// Reconoce el origen por el contenido, no por el nombre. files: [{ name, bytes, savedAt }]
export function readUpload(files) {
  if (!files.length) throw new ImportError('Elige al menos un archivo.');
  if (files.length > MAX_FILES) throw new ImportError(`Sube como mucho ${MAX_FILES} archivos a la vez.`);
  if (files.reduce((n, f) => n + f.bytes.length, 0) > MAX_UPLOAD) throw new ImportError('Los archivos superan los 2 MB.');

  const read = files.map(({ name, bytes, savedAt }) => {
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new ImportError(`${name}: no es un archivo de texto UTF-8.`);
    }
    if (!text.trim()) throw new ImportError(`${name}: está vacío.`);
    const header = text.slice(0, text.search(/\r?\n|$/));
    const kind = /^\s*</.test(text)
      ? (/class="(albumReviewRow|albumBlock)\b/.test(text) && text.includes('albumoftheyear.org') ? 'aoty' : null)
      : ['Book Id', 'Exclusive Shelf'].every(c => header.includes(c)) ? 'goodreads' : null;
    if (!kind) throw new ImportError(`${name}: no lo reconozco. Sirven el CSV de Goodreads y las páginas de notas o reseñas de AOTY guardadas como "solo HTML".`);
    return { name, text, savedAt, kind };
  });

  const kinds = new Set(read.map(f => f.kind));
  if (kinds.size > 1) throw new ImportError('Sube Goodreads y AOTY por separado.');
  if (kinds.has('goodreads')) {
    if (read.length > 1) throw new ImportError('Sube un solo CSV de Goodreads.');
    return db => planGoodreads(read[0].text, db);
  }
  return db => planAoty(read.map(f => ({ name: f.name, html: f.text, savedAt: f.savedAt })), db);
}
