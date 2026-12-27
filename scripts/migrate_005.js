import { readFileSync } from 'node:fs';
import { sql } from '../lib/db.js';

await sql.unsafe(readFileSync('db/migrate_005.sql', 'utf8'));
console.log('Migración 005 (panel /sync) lista');
await sql.end();
