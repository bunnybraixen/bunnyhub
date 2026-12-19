import { readFileSync } from 'node:fs';
import { sql } from '../lib/db.js';

await sql.unsafe(readFileSync('db/migrate_003.sql', 'utf8'));
console.log('Migración 003 (comentarios) lista');
await sql.end();
