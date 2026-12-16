import { readFileSync } from 'node:fs';
import { sql } from '../lib/db.js';
import { save } from '../lib/save.js';
import { decode } from '../lib/text.js';

const games = JSON.parse(readFileSync(process.argv[2] ?? 'data/backloggd.json', 'utf8'));
let count = 0;
for (const g of games) {
  for (const p of Object.values(g.playthroughs ?? {})) {
    if (!p.review?.trim()) continue;
    await save({
      type: 'game',
      title: decode(g.name),
      igdbId: Number(g.id), // Backloggd usa los IDs de IGDB
      key: String(p.id),
      rating: p.rating ?? null,
      scale: 10,
      review: p.review.trim(),
      spoilers: Boolean(p.review_spoilers),
      watchedOn: p.finish_date ?? null,
    }, p, 'backloggd');
    count++;
  }
}
console.log(`Backloggd: ${count} reseñas`);
await sql.end();
