import AdmZip from 'adm-zip';
import { parse } from 'csv-parse/sync';
import { sql } from '../lib/db.js';
import { save } from '../lib/save.js';

const path = process.argv[2];
if (!path) {
  console.error('Uso: npm run import -- data/tu-export.zip');
  process.exit(1);
}
const zip = new AdmZip(path);

for (const file of ['ratings.csv', 'diary.csv', 'reviews.csv']) {
  const item = zip.getEntry(file);
  if (!item) { console.warn(`No encontré ${file}`); continue; }
  const rows = parse(item.getData(), { columns: true, bom: true, skip_empty_lines: true });
  for (const [n, r] of rows.entries()) {
    if (n % 25 === 0) console.log(file, n, "/", rows.length);
    await save({
      title: r.Name,
      year: Number(r.Year) || 0,
      tmdbId: null,
      rating: r.Rating ? Number(r.Rating) : null,
      review: r.Review || null,
      watchedOn: r['Watched Date'] || null,
      url: r['Letterboxd URI'] || null,
    }, { file, ...r });
  }
  console.log(`${file}: ${rows.length} filas`);
}
await sql.end();
