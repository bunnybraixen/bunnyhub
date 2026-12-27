import { parse } from 'csv-parse/sync';
import { decode } from './text.js';

const REQUIRED = ['Book Id', 'Title', 'Author', 'My Rating', 'Date Read', 'Date Added', 'Exclusive Shelf', 'My Review'];

// Libros que no se muestran mientras no tengan reseña (Book Id de Goodreads)
const HIDDEN = new Set([
  '32941147', // Avengers by Jonathan Hickman Omnibus, Vol. 1
  '22259495', // Fantastic Four by Jonathan Hickman Omnibus, Vol. 2
  '17785917', // Fantastic Four by Jonathan Hickman Omnibus, Vol. 1
  '9969571', // Ready Player One
]);
export const isHidden = b => HIDDEN.has(b.key) && !b.review;

const clean = s => decode(s ?? '').replace(/\s+/g, ' ').trim();
// Goodreads escribe los ISBN como ="9780593955970" para que Excel no los rompa
const isbn = s => String(s ?? '').replace(/[^0-9X]/gi, '') || null;
const day = s => String(s ?? '').match(/^(\d{4})\/(\d{2})\/(\d{2})$/)?.slice(1).join('-') ?? null;

function reviewText(html) {
  return decode(String(html ?? '')
    .replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')).trim() || null;
}

// Convierte goodreads_library_export.csv en libros leídos ("to-read" y "currently-reading" quedan fuera).
export function parseGoodreads(csv) {
  const rows = parse(csv, { columns: true, bom: true, skip_empty_lines: true });
  const missing = REQUIRED.filter(c => !(c in (rows[0] ?? {})));
  if (missing.length) throw new Error(`No parece un CSV de Goodreads. Faltan columnas: ${missing.join(', ')}`);

  return rows.filter(r => r['Exclusive Shelf'] === 'read').map(r => {
    // Las notas privadas nunca se guardan en la base
    const { 'Private Notes': _private, ...raw } = r;
    const id = r['Book Id'].trim();
    const finished = day(r['Date Read']);
    return {
      key: id,
      title: `${clean(r.Title)} — ${clean(r.Author)}`,
      year: Number(r['Original Publication Year'] || r['Year Published']) || 0,
      rating: Number(r['My Rating']) || null, // 0 = sin nota
      review: reviewText(r['My Review']),
      spoilers: r.Spoiler?.trim().toLowerCase() === 'true',
      watchedOn: finished ?? day(r['Date Added']), // sin fecha de término: la de agregado
      usedDateAdded: !finished,
      url: `https://www.goodreads.com/book/show/${id}`,
      raw,
    };
  });
}

// Datos para buscar la portada, desde la fila original guardada en raw_item
export const coverQuery = raw => ({
  isbn: isbn(raw.ISBN13) ?? isbn(raw.ISBN),
  title: clean(raw.Title).replace(/\s*\([^()]*#[^()]*\)$/, ''), // sin "(Saga, #1)"
  author: clean(raw.Author),
});
