import { readFileSync } from 'node:fs';
import { sql } from '../lib/db.js';
await sql.unsafe(readFileSync('db/migrate_002.sql', 'utf8'));
console.log('Migración lista');
await sql.end();
