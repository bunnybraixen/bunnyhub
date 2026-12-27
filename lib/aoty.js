import { parse } from 'node-html-parser';
import { decode } from './text.js';

// Lee una página de reseñas de AOTY guardada desde el navegador.
export function parseAoty(html) {
  return parse(html).querySelectorAll('.albumReviewRow').map(row => {
    const text = s => row.querySelector(s)?.text.trim() ?? '';
    const body = row.querySelector('.albumReviewText');
    const img = row.querySelector('.userReviewImage img');
    const albumId = row.querySelector('.albumTitle a')?.getAttribute('href')?.match(/\/album\/(\d+)/)?.[1];
    const href = row.querySelector('.userReviewImage a')?.getAttribute('href');
    const date = new Date(row.querySelector('.actionContainer[title]')?.getAttribute('title') ?? '');
    const rating = parseInt(text('.rating'), 10);
    const cover = img?.getAttribute('srcset')?.split(' ')[0] ?? img?.getAttribute('src');
    return {
      key: `album:${albumId}`,
      title: `${text('.artistTitle')} - ${text('.albumTitle')}`,
      review: body?.innerHTML.replace(/<br\s*\/?>|<\/p>/g, '\n').replace(/<[^>]+>/g, '').trim() || null,
      rating: Number.isNaN(rating) ? null : rating,
      watchedOn: Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }),
      url: href ? new URL(href, 'https://www.albumoftheyear.org').href : null,
      cover: cover?.startsWith('https://') ? cover : null,
    };
  });
}

// Lee una página de calificaciones. Las fechas sin año son del año en que se guardó.
// Con savedAt, una fecha que quedaría en el futuro pasa al año anterior.
export function parseAotyRatings(html, savedYear, savedAt = null) {
  return parse(html).querySelectorAll('.albumBlock').map(block => {
    const text = s => block.querySelector(s)?.text.trim() ?? '';
    const href = block.querySelector('.image a')?.getAttribute('href') ?? '';
    const img = block.querySelector('.image img');
    const day = text('.ratingText');
    const date = new Date(/\d{4}/.test(day) ? day : `${day}, ${savedYear}`);
    if (savedAt && !/\d{4}/.test(day) && date.getTime() > savedAt.getTime() + 86400000)
      date.setFullYear(date.getFullYear() - 1);
    const rating = parseInt(text('.rating'), 10);
    const cover = img?.getAttribute('srcset')?.split(' ')[0] ?? img?.getAttribute('src');
    return {
      key: `album:${href.match(/\/album\/(\d+)/)?.[1]}`,
      title: `${text('.artistTitle')} - ${text('.albumTitle')}`,
      review: null,
      rating: Number.isNaN(rating) ? null : rating,
      watchedOn: Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-CA'),
      url: href ? new URL(href, 'https://www.albumoftheyear.org').href : null,
      cover: cover?.startsWith('https://') ? cover : null,
    };
  });
}

// Une varias páginas de notas y de reseñas por ID de disco: si está en ambas, manda la reseña.
// files: [{ name, html, savedAt }]. Devuelve también qué se encontró en cada archivo.
export function mergeAoty(files) {
  const albums = new Map();
  const pages = files.map(({ name, html, savedAt }) => {
    const reviews = parseAoty(html);
    const found = reviews.length ? reviews : parseAotyRatings(html, savedAt.getFullYear(), savedAt);
    for (const a of found) {
      const old = albums.get(a.key);
      if (!old) albums.set(a.key, a);
      else if (a.review) albums.set(a.key, { ...old, ...a, cover: a.cover ?? old.cover });
      else old.cover ??= a.cover;
    }
    return { name, kind: reviews.length ? 'reseñas' : 'notas', count: found.length };
  });
  return {
    pages,
    albums: [...albums.values()].map(raw => ({
      ...raw, raw, title: decode(raw.title), review: raw.review && decode(raw.review),
    })),
  };
}
