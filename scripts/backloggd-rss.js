import { sql } from '../lib/db.js';
import { syncBackloggd } from '../lib/sync.js';

const count = await syncBackloggd(process.argv[2]);
console.log(`Backloggd RSS: ${count} reseñas procesadas`);
await sql.end();
