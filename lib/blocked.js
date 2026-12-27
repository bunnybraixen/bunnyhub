import { sql } from './db.js';
import { titleKey } from './text.js';

// Obras borradas desde /sync. Todo lo que inserta obras pasa por aquí para no volver a crearlas.

// Candado de Postgres: guardar lo toma compartido; borrar e importar, exclusivo.
// Así una sincronización en curso no puede recrear algo justo mientras se borra.
const LOCK = 7286695;
export const lockLibrary = tx => tx`select pg_advisory_xact_lock(${LOCK})`;

let ready = false; // existe la tabla (db/migrate_005.sql)
async function tablesReady(db) {
  if (!ready) [{ ready }] = await db`select to_regclass('blocked_work') is not null as ready`;
  return ready;
}

// Devuelve las claves bloqueadas de una lista de { key, title, year }.
// Coincide por (source, key) o por tipo + título + año. Si falta el año (0) en cualquiera
// de los dos lados, basta el título; con ambos años, un remake de otro año no se bloquea.
// Lo que ya está en la página nunca se considera bloqueado.
export async function findBlocked(db, { type, source }, items) {
  if (!items.length || !(await tablesReady(db))) return new Set();
  const rows = await db`
    select i.key
    from unnest(${items.map(i => i.key)}::text[], ${items.map(i => titleKey(i.title))}::text[],
      ${items.map(i => i.year || 0)}::int[]) as i(key, title_key, year)
    where not exists (select 1 from entry e where e.source = ${source} and e.entry_key = i.key)
      and (
        exists (select 1 from blocked_key k where k.source = ${source} and k.entry_key = i.key)
        or exists (
          select 1 from blocked_work b
          where b.type = ${type} and b.title_key = i.title_key
            and (i.year = 0 or 0 = any(b.years) or i.year = any(b.years))
        )
      )`;
  return new Set(rows.map(r => r.key));
}

// Ejecuta write(tx) en una transacción, salvo que la obra esté bloqueada. Devuelve si guardó.
export function unlessBlocked({ type, source, ...item }, write) {
  return sql.begin(async tx => {
    // execute() envía el candado primero, sin esperar un viaje de red extra
    const lock = tx`select pg_advisory_xact_lock_shared(${LOCK})`.execute();
    const [, blocked] = await Promise.all([
      lock,
      findBlocked(tx, { type, source }, [item]),
    ]);
    if (blocked.size) return false;
    await write(tx);
    return true;
  });
}
