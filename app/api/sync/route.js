import { syncIfStale } from '../../../lib/sync.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// La llama el cron de Vercel (vercel.json). Si CRON_SECRET está definido en Vercel,
// el cron envía "Authorization: Bearer <CRON_SECRET>" y la sincronización es forzada.
// Cualquier otra llamada solo sincroniza si ya pasó el intervalo mínimo.
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  const force = Boolean(secret) && request.headers.get('authorization') === `Bearer ${secret}`;
  try {
    const result = await syncIfStale({ force });
    return Response.json({ ok: true, ...result });
  } catch (e) {
    console.error('Sync:', e);
    return Response.json({ ok: false, error: 'No se pudo sincronizar' }, { status: 500 });
  }
}
