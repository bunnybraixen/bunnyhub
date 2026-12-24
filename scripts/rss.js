import { sql } from '../lib/db.js';
import { syncLetterboxd } from '../lib/sync.js';

const count = await syncLetterboxd();
console.log(`RSS: ${count} películas`);
await sql.end();
