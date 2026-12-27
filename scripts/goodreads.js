import { readFileSync } from 'node:fs';
import { sql } from '../lib/db.js';
import { save } from '../lib/save.js';
import { isHidden, parseGoodreads } from '../lib/goodreads.js';

// Uso: npm run goodreads [-- ruta.csv] [--dry-run]
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const path = args.find(a => !a.startsWith('--')) ?? 'data/goodreads_library_export.csv';
const all = parseGoodreads(readFileSync(path, 'utf8'));
const books = all.filter(b => !isHidden(b));
const hidden = all.filter(isHidden);

// Si un libro oculto ya se había importado, sale de la página
if (!dryRun && hidden.length)
  await sql`delete from entry where source = 'goodreads' and entry_key = any(${hidden.map(b => b.key)})`;

let added = 0;
for (const { raw, usedDateAdded, ...b } of books) {
  if (dryRun) {
    console.log(`${b.watchedOn}${usedDateAdded ? '*' : ' '} ${String(b.rating ?? '-').padEnd(4)} ${b.review ? 'reseña' : '  --  '} ${b.title}`);
    continue;
  }
  const [old] = await sql`select work_id from entry where source = 'goodreads' and entry_key = ${b.key}`;
  if (old) {
    // Ya existe: el CSV manda. Se conserva el work para no perder portada ni comentarios.
    await sql.begin(async tx => {
      await tx`update work set title = ${b.title}, year = ${b.year} where id = ${old.work_id}`;
      await tx`update entry set rating = ${b.rating}, review = ${b.review}, spoilers = ${b.spoilers},
        watched_on = ${b.watchedOn} where source = 'goodreads' and entry_key = ${b.key}`;
    });
  } else added++;
  await save({ ...b, type: 'book' }, raw, 'goodreads');
}

const reviewed = books.filter(b => b.review).length;
const fallback = books.filter(b => b.usedDateAdded).length;
console.log(`Goodreads: ${books.length} libros para mostrar (${reviewed} con reseña, ${books.length - reviewed} solo con nota)`);
if (hidden.length) console.log(`Ocultos: ${hidden.map(b => b.title).join('; ')}`);
console.log(`${fallback} sin fecha de término: se usa la fecha en que se agregaron`);
console.log(dryRun ? 'Prueba: no se guardó nada (* = fecha de agregado)' : `${added} nuevos, ${books.length - added} actualizados`);
await sql.end();
