import { sql } from '../lib/db.js';

// Borra la contraseña del panel /sync, todas las sesiones y los intentos fallidos.
// Solo se ejecuta desde tu computador, con tu .env. No toca reseñas ni bloqueos.
if (process.env.VERCEL) throw new Error('sync:reset solo se ejecuta desde tu computador');

await sql.begin(async tx => {
  await tx`delete from sync_session`;
  await tx`delete from sync_admin`;
  await tx`delete from sync_attempt`;
});
console.log('Listo: contraseña y sesiones borradas. Entra a /sync con tu SETUP_TOKEN para crear una nueva.');
await sql.end();
