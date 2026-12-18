import { readFileSync, readdirSync, statSync } from 'node:fs';
import { sql } from '../lib/db.js';
import { save } from '../lib/save.js';
import { parseAoty, parseAotyRatings } from '../lib/aoty.js';
import { decode } from '../lib/text.js';

const dir = 'data/aoty';
const albums = new Map(); // une reseñas y notas por ID de álbum
for (const name of readdirSync(dir).filter(f => /\.html?$/i.test(f))) {
  const path = `${dir}/${name}`;
  const html = readFileSync(path, 'utf8');
  const reviews = parseAoty(html);
  const found = reviews.length ? reviews : parseAotyRatings(html, statSync(path).mtime.getFullYear());
  console.log(`${name}: ${found.length} ${reviews.length ? 'reseñas' : 'notas'}`);
  for (const a of found) {
    const old = albums.get(a.key);
    // Si está en ambos, manda la versión con reseña
    if (!old) albums.set(a.key, a);
    else if (a.review) albums.set(a.key, { ...old, ...a, cover: a.cover ?? old.cover });
    else old.cover ??= a.cover;
  }
}
if (!albums.size) throw new Error(`No encontré álbumes en ${dir}`);

// Los discos se reconstruyen completos desde los HTML, conservando carátulas de Cover Art Archive
const savedCovers = new Map(
  (await sql`select title, poster_url from work where type = 'album' and poster_url like '%coverartarchive.org%'`)
    .map(r => [r.title, r.poster_url])
);
await sql`delete from entry where source = 'aoty'`;
await sql`delete from work where type = 'album'`;
let n = 0;
for (const a of albums.values()) {
  if (n++ % 25 === 0) console.log(n - 1, '/', albums.size);
  const title = decode(a.title);
  await save({ ...a, type: 'album', title, scale: 100, review: a.review && decode(a.review) }, a, 'aoty');
  const coverUrl = savedCovers.get(title);
  if (coverUrl) await sql`update work set poster_url = ${coverUrl} where type = 'album' and title = ${title}`;
}
console.log(`Listo: ${albums.size} discos`);
await sql.end();
