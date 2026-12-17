import { parse } from 'node-html-parser';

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
export function parseAotyRatings(html, savedYear) {
  return parse(html).querySelectorAll('.albumBlock').map(block => {
    const text = s => block.querySelector(s)?.text.trim() ?? '';
    const href = block.querySelector('.image a')?.getAttribute('href') ?? '';
    const img = block.querySelector('.image img');
    const day = text('.ratingText');
    const date = new Date(/\d{4}/.test(day) ? day : `${day}, ${savedYear}`);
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
