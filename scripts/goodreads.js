import { readFileSync } from 'node:fs';
import { sql } from '../lib/db.js';
import { applyPlan, planGoodreads } from '../lib/import.js';

// Uso: npm run goodreads [-- ruta.csv] [--dry-run]
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const path = args.find(a => !a.startsWith('--')) ?? 'data/goodreads_library_export.csv';
const csv = readFileSync(path, 'utf8');
const plan = dryRun ? await planGoodreads(csv) : await applyPlan(tx => planGoodreads(csv, tx));

const items = (...status) => plan.rows.filter(r => status.includes(r.status)).map(r => r.item);
const books = items('new', 'update', 'same');
if (dryRun) for (const b of books)
  console.log(`${b.watchedOn}${b.usedDateAdded ? '*' : ' '} ${String(b.rating ?? '-').padEnd(4)} ${b.review ? 'reseña' : '  --  '} ${b.title}`);

const reviewed = books.filter(b => b.review).length;
const fallback = books.filter(b => b.usedDateAdded).length;
const hidden = items('hidden');
const blocked = items('blocked');
console.log(`Goodreads: ${books.length} libros para mostrar (${reviewed} con reseña, ${books.length - reviewed} solo con nota)`);
if (hidden.length) console.log(`Ocultos: ${hidden.map(b => b.title).join('; ')}`);
if (blocked.length) console.log(`Bloqueados desde /sync: ${blocked.map(b => b.title).join('; ')}`);
for (const r of plan.rows.filter(r => r.status === 'error')) console.warn(`Error en "${r.item.title}" (${r.item.key}): ${r.problem}`);
console.log(`${fallback} sin fecha de término: se usa la fecha en que se agregaron`);
console.log(dryRun ? 'Prueba: no se guardó nada (* = fecha de agregado)'
  : `${items('new').length} nuevos, ${items('update').length} actualizados, ${items('same').length} sin cambios`);
await sql.end();
