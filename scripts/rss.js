import { XMLParser } from 'fast-xml-parser';
import { sql } from '../lib/db.js';
import { save } from '../lib/save.js';
import { decode } from '../lib/text.js';

// La descripción trae póster y reseña en HTML; "Watched on ..." significa sin reseña.
function reviewOf(html = '') {
  const text = decode(String(html)
    .replace(/<p>\s*<img[^>]*>\s*<\/p>/g, '')
    .replace(/<p>\s*<em>This review may contain spoilers\.<\/em>\s*<\/p>/g, '')
    .replace(/<br\s*\/?>|<\/p>/g, '\n')
    .replace(/<[^>]+>/g, '')).trim();
  return !text || /^Watched on \w+day/.test(text) ? null : text;
}

const user = process.env.LETTERBOXD_USER;
const res = await fetch(`https://letterboxd.com/${user}/rss/`);
if (!res.ok) throw new Error(`RSS respondió ${res.status}`);

const xml = new XMLParser({ parseTagValue: false }).parse(await res.text());
const items = [xml.rss.channel.item ?? []].flat();
let count = 0;
for (const i of items) {
  if (!i['letterboxd:filmTitle']) continue; // las listas no son películas
  await save({
    title: decode(i['letterboxd:filmTitle']),
    year: Number(i['letterboxd:filmYear']) || 0,
    tmdbId: Number(i['tmdb:movieId']) || null,
    rating: i['letterboxd:memberRating'] ? Number(i['letterboxd:memberRating']) : null,
    review: reviewOf(i.description),
    spoilers: String(i.title).includes('(contains spoilers)'),
    watchedOn: i['letterboxd:watchedDate'] ?? null,
    url: i.link ?? null,
  }, i);
  count++;
}
console.log(`RSS: ${count} películas`);
await sql.end();
