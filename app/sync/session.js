import { cookies, headers } from 'next/headers';
import { SESSION_DAYS, createSession, hashIp, validSession } from '../../lib/auth.js';

const COOKIE = 'bunnyhub_sync';
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/sync',
};

export const readToken = async () => (await cookies()).get(COOKIE)?.value ?? '';
export const hasSession = async () => validSession(await readToken());

export async function startSession() {
  const token = await createSession();
  (await cookies()).set(COOKIE, token, { ...options, maxAge: SESSION_DAYS * 86400 });
}

export async function clearCookie() {
  (await cookies()).set(COOKIE, '', { ...options, maxAge: 0 });
}

// Next deja pasar las solicitudes sin Origin; aquí se rechazan.
export async function sameOrigin() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  try {
    return Boolean(host) && new URL(h.get('origin')).host === host;
  } catch {
    return false;
  }
}

// Vercel escribe x-real-ip y no deja falsificarlo. Fuera de Vercel no hay un encabezado
// confiable, así que todos los intentos comparten el mismo límite.
export async function clientIpHash() {
  const ip = process.env.VERCEL ? (await headers()).get('x-real-ip') : null;
  return hashIp(ip?.trim() || 'local');
}
