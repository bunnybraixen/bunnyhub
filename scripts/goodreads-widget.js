import { sql } from '../lib/db.js';
import { syncGoodreads } from '../lib/goodreads-widget.js';

const count = await syncGoodreads();
console.log(`Goodreads (widget): ${count} libros revisados`);
await sql.end();
