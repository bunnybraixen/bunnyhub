'use server';

import { revalidatePath } from 'next/cache';
import { sql } from '../../../lib/db.js';
import { VALID_ANIMAL_IDS, VALID_COLOR_IDS } from '../../../lib/reviews.js';

export async function createComment(prevState, formData) {
  const workId = Number.parseInt(String(formData.get('work_id') ?? ''), 10);
  if (!Number.isFinite(workId) || workId <= 0) {
    return { ok: false, error: 'Reseña no válida.' };
  }

  const authorName = String(formData.get('author_name') ?? '').trim();
  if (!authorName) {
    return { ok: false, error: 'Escribe tu nombre para comentar.' };
  }
  if (authorName.length > 40) {
    return { ok: false, error: 'El nombre no puede superar los 40 caracteres.' };
  }

  const body = String(formData.get('body') ?? '').replace(/\r\n/g, '\n').trim();
  if (!body) {
    return { ok: false, error: 'El comentario no puede estar vacío.' };
  }
  if (body.length > 2000) {
    return { ok: false, error: 'El comentario no puede superar los 2000 caracteres.' };
  }

  const rawColor = String(formData.get('author_color') ?? 'violet');
  const authorColor = VALID_COLOR_IDS.has(rawColor) ? rawColor : 'violet';

  const rawAnimal = String(formData.get('author_animal') ?? 'rabbit');
  const authorAnimal = VALID_ANIMAL_IDS.has(rawAnimal) ? rawAnimal : 'rabbit';

  try {
    const [work] = await sql`select id from work where id = ${workId} limit 1`;
    if (!work) {
      return { ok: false, error: 'La reseña no existe.' };
    }

    await sql`
      insert into comment (work_id, author_name, author_color, author_animal, body)
      values (${workId}, ${authorName}, ${authorColor}, ${authorAnimal}, ${body})
    `;
  } catch (err) {
    if (err?.code === '42P01') {
      return {
        ok: false,
        error: 'Falta crear la tabla de comentarios en la base de datos (ejecuta npm run migrate:comments).',
      };
    }
    console.error('Error guardando comentario:', err);
    return { ok: false, error: 'No se pudo guardar el comentario. Intenta de nuevo.' };
  }

  revalidatePath(`/resena/${workId}`);
  revalidatePath('/');

  return { ok: true, nonce: Date.now(), error: null };
}
