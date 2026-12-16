import { XMLParser } from 'fast-xml-parser';
import { sql } from '../lib/db.js';
import { save } from '../lib/save.js';

const user = process.env.LETTERBOXD_USER;
const res = await fetch(`https://letterboxd.com/${user}/rss/`);
if (!res.ok) throw new Error(`RSS respondió ${res.status}`);

const xml = new XMLParser({ parseTagValue: false }).parse(await res.text());
const items = [xml.rss.channel.item ?? []].flat();
let count = 0;
for (const i of items) {
  if (!i['letterboxd:filmTitle']) continue; // las listas no son películas
  await save({
    title: i['letterboxd:filmTitle'],
    year: Number(i['letterboxd:filmYear']) || 0,
    tmdbId: Number(i['tmdb:movieId']) || null,
    rating: i['letterboxd:memberRating'] ? Number(i['letterboxd:memberRating']) : null,
    review: null, // el texto del RSS viene en HTML; las reseñas entran por el ZIP
    watchedOn: i['letterboxd:watchedDate'] ?? null,
    url: i.link ?? null,
  }, i);
  count++;
}
console.log(`RSS: ${count} películas`);
await sql.end();
