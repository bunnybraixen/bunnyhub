'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import {
  MAX_PASSWORD, MIN_PASSWORD, adminState, checkSetupToken, clearAttempts, createAdmin,
  endAllSessions, endSession, login, setupEnabled, takeAttempt,
} from '../../lib/auth.js';
import { coverBatch } from '../../lib/covers.js';
import { ImportError, applyPlan, readUpload } from '../../lib/import.js';
import { allowAgain, deleteWork } from '../../lib/library.js';
import { syncSource } from '../../lib/sync.js';
import { clearCookie, clientIpHash, hasSession, readToken, sameOrigin, startSession } from './session.js';

// Cada acción es una puerta pública: todas comprueban el Origin y, salvo entrar
// y crear la contraseña, la sesión.

const DENIED = { ok: false, error: 'Tu sesión terminó. Recarga la página y vuelve a entrar.' };
const FAILED = { ok: false, error: 'No se pudo completar. Intenta de nuevo.' };
const LOGIN_ERROR = { ok: false, error: 'No se pudo entrar. Revisa los datos o espera unos minutos.' };
const SETUP_ERROR = { ok: false, error: 'No se pudo crear. Revisa los datos o espera unos minutos.' };

const allowed = async () => (await sameOrigin()) && (await hasSession());
const field = (formData, name) => {
  const value = formData instanceof FormData ? formData.get(name) : null;
  return typeof value === 'string' ? value : '';
};
const idOf = value => (Number.isInteger(value) && value > 0 && value < 2 ** 31 ? value : null);

// Solo código y mensaje: el error completo podría incluir los parámetros.
function report(where, e) {
  console.error(`/sync ${where}:`, e?.code ?? '', e?.message);
}

function refreshPages() {
  revalidatePath('/');
  revalidatePath('/sync');
}

// ---------- Acceso ----------

export async function createPassword(prevState, formData) {
  if (!(await sameOrigin())) return SETUP_ERROR;
  const password = field(formData, 'password');
  if ([...password].length < MIN_PASSWORD) return { ok: false, error: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.` };
  if (password.length > MAX_PASSWORD) return { ok: false, error: 'La contraseña es demasiado larga.' };
  if (password !== field(formData, 'repeat')) return { ok: false, error: 'Las contraseñas no coinciden.' };
  try {
    if (!setupEnabled() || (await adminState()) !== 'setup') return SETUP_ERROR;
    const ip = await clientIpHash();
    if (!(await takeAttempt(ip))) return SETUP_ERROR;
    if (!checkSetupToken(field(formData, 'setup_token'))) return SETUP_ERROR;
    if (!(await createAdmin(password))) return SETUP_ERROR;
    await clearAttempts(ip);
    await startSession();
  } catch (e) {
    report('crear contraseña', e);
    return SETUP_ERROR;
  }
  refreshPages();
  return { ok: true, error: null };
}

export async function signIn(prevState, formData) {
  if (!(await sameOrigin())) return LOGIN_ERROR;
  const password = field(formData, 'password');
  if (!password || password.length > MAX_PASSWORD) return LOGIN_ERROR;
  try {
    const ip = await clientIpHash();
    if (!(await takeAttempt(ip))) return LOGIN_ERROR;
    if (!(await login(password))) return LOGIN_ERROR;
    await clearAttempts(ip);
    await startSession();
  } catch (e) {
    report('entrar', e);
    return LOGIN_ERROR;
  }
  revalidatePath('/sync');
  return { ok: true, error: null };
}

export async function signOut() {
  if (!(await allowed())) return;
  await endSession(await readToken());
  await clearCookie();
  revalidatePath('/sync');
}

export async function signOutEverywhere() {
  if (!(await allowed())) return;
  await endAllSessions();
  await clearCookie();
  revalidatePath('/sync');
}

// ---------- Importar ----------

async function openUpload(formData) {
  const files = formData instanceof FormData ? formData.getAll('files').filter(f => f instanceof File && f.size > 0) : [];
  const dates = formData instanceof FormData ? formData.getAll('saved_at').map(Number) : [];
  const now = Date.now();
  const read = await Promise.all(files.map(async (f, i) => ({
    name: f.name.slice(0, 120),
    bytes: Buffer.from(await f.arrayBuffer()),
    // Fecha en que se guardó la página de AOTY: completa el año que falta en "Dec 13"
    savedAt: new Date(dates[i] > 0 && dates[i] <= now ? dates[i] : now),
  })));
  const digest = createHash('sha256');
  for (const f of read) digest.update(createHash('sha256').update(f.bytes).digest());
  return { makePlan: readUpload(read), digest: digest.digest('hex') };
}

const LABEL = { new: 'Nuevo', update: 'Actualizado', blocked: 'Bloqueado', hidden: 'Oculto', error: 'Error' };
const SHOWN = 200;

// Al navegador solo va lo que se muestra
function summary(plan) {
  const count = (...s) => plan.rows.filter(r => s.includes(r.status)).length;
  const listed = plan.rows.filter(r => r.status !== 'same');
  const order = ['error', 'new', 'update', 'hidden', 'blocked'];
  listed.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return {
    source: plan.source === 'goodreads' ? 'Goodreads' : 'AOTY',
    pages: plan.pages ?? [],
    counts: { nuevos: count('new'), actualizados: count('update'), omitidos: count('same', 'blocked', 'hidden'), errores: count('error') },
    detail: { same: count('same'), blocked: count('blocked'), hidden: count('hidden') },
    toSave: plan.rows.filter(r => ['new', 'update'].includes(r.status) || (r.status === 'hidden' && r.old)).length,
    more: Math.max(0, listed.length - SHOWN),
    rows: listed.slice(0, SHOWN).map(r => ({
      status: r.status,
      label: LABEL[r.status],
      title: r.item.title.slice(0, 200) || '(sin título)',
      note: r.problem ?? (r.status === 'hidden' && r.old ? 'saldrá de la página' : ''),
      rating: r.item.rating,
      review: Boolean(r.item.review),
    })),
  };
}

export async function previewImport(formData) {
  if (!(await allowed())) return DENIED;
  try {
    const { makePlan, digest } = await openUpload(formData);
    return { ok: true, digest, summary: summary(await makePlan()) };
  } catch (e) {
    if (e instanceof ImportError) return { ok: false, error: e.message };
    report('vista previa', e);
    return FAILED;
  }
}

export async function confirmImport(formData) {
  if (!(await allowed())) return DENIED;
  try {
    const { makePlan, digest } = await openUpload(formData);
    if (digest !== field(formData, 'digest'))
      return { ok: false, error: 'Los archivos cambiaron desde la vista previa. Vuelve a revisarlos.' };
    const plan = await applyPlan(makePlan);
    refreshPages();
    return { ok: true, summary: summary(plan) };
  } catch (e) {
    if (e instanceof ImportError) return { ok: false, error: e.message };
    report('importar', e);
    return { ok: false, error: 'No se guardó nada: hubo un error al importar. Intenta de nuevo.' };
  }
}

// Una fuente por llamada: cada una tiene su propio límite de tiempo y su propio error.
export async function syncNow(name) {
  if (!(await allowed())) return { ...DENIED, denied: true };
  if (!['letterboxd', 'backloggd', 'goodreads'].includes(name)) return FAILED;
  try {
    const result = await syncSource(name);
    revalidatePath('/');
    return { ok: true, ...result };
  } catch (e) {
    report(`sincronizar ${name}`, e);
    // "backloggd.com respondió 403" ayuda a entender qué pasó; otros errores no se muestran
    const known = / respondió \d{3}$|Goodreads/.test(e?.message ?? '');
    return { ok: false, error: known ? e.message : 'No se pudo leer. Intenta de nuevo.' };
  }
}

export async function nextCovers(afterId) {
  if (!(await allowed())) return DENIED;
  try {
    return { ok: true, ...(await coverBatch(idOf(afterId) ?? 0)) };
  } catch (e) {
    report('portadas', e);
    return FAILED;
  }
}

// ---------- Borrar y bloquear ----------

export async function removeWork(id) {
  if (!(await allowed())) return DENIED;
  if (!idOf(id)) return FAILED;
  try {
    const title = await deleteWork(id);
    refreshPages();
    return title === null ? { ok: false, error: 'Esa obra ya no existe.' } : { ok: true, title };
  } catch (e) {
    report('borrar', e);
    return { ok: false, error: 'No se borró nada: hubo un error. Intenta de nuevo.' };
  }
}

export async function unblockWork(id) {
  if (!(await allowed())) return DENIED;
  if (!idOf(id)) return FAILED;
  try {
    const title = await allowAgain(id);
    revalidatePath('/sync');
    return title === null ? { ok: false, error: 'Ese bloqueo ya no existe.' } : { ok: true, title };
  } catch (e) {
    report('permitir', e);
    return FAILED;
  }
}
