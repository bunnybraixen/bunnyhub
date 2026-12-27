import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { sql } from './db.js';

// Acceso al panel /sync: contraseña, sesiones y límite de intentos.
// Cookies y encabezados se manejan en app/sync/session.js.

const scrypt = promisify(scryptCb);
const COST = { N: 2 ** 16, r: 8, p: 2 };
const MAXMEM = 128 * 1024 * 1024;
const sha256 = s => createHash('sha256').update(s).digest();

export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 200;
export const SESSION_DAYS = 7;

// ---------- Contraseña ----------

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password.normalize('NFKC'), salt, 32, { ...COST, maxmem: MAXMEM });
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), hash.toString('base64')].join('$');
}

export async function checkPassword(password, stored) {
  const [, N, r, p, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'base64');
  const got = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64'), expected.length,
    { N: Number(N), r: Number(r), p: Number(p), maxmem: MAXMEM });
  return timingSafeEqual(got, expected);
}

// ---------- Primera vez ----------

const setupToken = () => {
  const token = process.env.SETUP_TOKEN?.trim() ?? '';
  return token.length >= 32 ? token : null;
};
export const setupEnabled = () => setupToken() !== null;

export function checkSetupToken(given) {
  const token = setupToken();
  // Se comparan hashes: mismo largo siempre, tiempo constante
  return token !== null && timingSafeEqual(sha256(given.trim()), sha256(token));
}

// 'missing' si falta db/migrate_005.sql, 'setup' si no hay administrador, 'ready' si ya existe.
export async function adminState() {
  try {
    const [admin] = await sql`select 1 from sync_admin`;
    return admin ? 'ready' : 'setup';
  } catch (e) {
    if (e?.code === '42P01') return 'missing';
    throw e;
  }
}

// La base acepta una sola fila: si llegan dos solicitudes a la vez, gana una.
export async function createAdmin(password) {
  const hash = await hashPassword(password);
  const rows = await sql`
    insert into sync_admin (id, password_hash) values (1, ${hash})
    on conflict do nothing returning id`;
  return rows.length > 0;
}

export async function login(password) {
  const [admin] = await sql`select password_hash from sync_admin`;
  return admin ? checkPassword(password, admin.password_hash) : false;
}

// ---------- Sesiones ----------

const tokenHash = token => sha256(token).toString('hex');

export async function createSession() {
  const token = randomBytes(32).toString('base64url');
  await sql`delete from sync_session where expires_at <= now()`;
  await sql`insert into sync_session (token_hash, expires_at)
    values (${tokenHash(token)}, now() + make_interval(days => ${SESSION_DAYS}))`;
  return token;
}

export async function validSession(token) {
  if (!token) return false;
  try {
    const rows = await sql`select 1 from sync_session where token_hash = ${tokenHash(token)} and expires_at > now()`;
    return rows.length > 0;
  } catch (e) {
    if (e?.code === '42P01') return false;
    throw e;
  }
}

export const endSession = token => sql`delete from sync_session where token_hash = ${tokenHash(token)}`;
export const endAllSessions = () => sql`delete from sync_session`;

// ---------- Límite de intentos ----------

const FREE_ATTEMPTS = 5;
const MAX_WAIT_SECONDS = 3600;

// La IP nunca se guarda: solo un HMAC con una clave que no está en la base.
// En IPv6 se usa el bloque /64, porque una sola conexión dispone de todas sus direcciones.
export function hashIp(ip) {
  let id = ip;
  if (ip.includes(':') && !ip.includes('.')) {
    const [head, tail] = ip.toLowerCase().split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
    id = full.slice(0, 4).map(h => h.replace(/^0+(?=.)/, '')).join(':');
  }
  return createHmac('sha256', sha256(`bunnyhub-ip:${process.env.DATABASE_URL}`)).update(id).digest('hex');
}

// Cuenta el intento ANTES de comprobarlo, en una sola sentencia: así muchas solicitudes a la vez
// no se saltan el límite. Desde el 5.º fallo la espera se duplica: 30 s, 1 min, 2 min… hasta 1 hora.
export async function takeAttempt(ipHash) {
  await sql`delete from sync_attempt where last_at < now() - interval '1 day'`;
  const rows = await sql`
    insert into sync_attempt as a (ip_hash, failures) values (${ipHash}, 1)
    on conflict (ip_hash) do update set
      failures = a.failures + 1,
      last_at = now(),
      blocked_until = case when a.failures + 1 >= ${FREE_ATTEMPTS}
        then now() + make_interval(secs => least(${MAX_WAIT_SECONDS}, 30 * power(2, least(a.failures + 1 - ${FREE_ATTEMPTS}, 10))))
      end
    where a.blocked_until is null or a.blocked_until <= now()
    returning failures`;
  return rows.length > 0;
}

export const clearAttempts = ipHash => sql`delete from sync_attempt where ip_hash = ${ipHash}`;
