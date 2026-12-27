import { readFileSync, readdirSync, statSync } from 'node:fs';
import { sql } from '../lib/db.js';
import { applyPlan, planAoty } from '../lib/import.js';

// Uso: npm run aoty [-- --dry-run]
// Lee data/aoty/*.html. Agrega y actualiza por ID de disco, igual que /sync: no borra nada.
const dryRun = process.argv.includes('--dry-run');
const dir = 'data/aoty';
const files = readdirSync(dir).filter(f => /\.html?$/i.test(f)).map(name => ({
  name,
  html: readFileSync(`${dir}/${name}`, 'utf8'),
  savedAt: statSync(`${dir}/${name}`).mtime,
}));

const plan = dryRun ? await planAoty(files) : await applyPlan(tx => planAoty(files, tx));
for (const p of plan.pages) console.log(`${p.name}: ${p.count} ${p.kind}`);
if (!plan.rows.length) throw new Error(`No encontré álbumes en ${dir}`);

const rows = status => plan.rows.filter(r => r.status === status);
for (const r of rows('error')) console.warn(`Error en "${r.item.title}" (${r.item.key}): ${r.problem}`);
if (rows('blocked').length) console.log(`Bloqueados desde /sync: ${rows('blocked').map(r => r.item.title).join('; ')}`);
console.log(`AOTY: ${rows('new').length} nuevos, ${rows('update').length} actualizados, ${rows('same').length} sin cambios`);
if (dryRun) console.log('Prueba: no se guardó nada');
await sql.end();
