const UA = { 'User-Agent': 'BunnyHub/1.0 (+https://bunnyhub-ten.vercel.app)' };

async function json(path) {
  const res = await fetch(`https://openlibrary.org${path}`, { headers: UA });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Library respondió ${res.status}`);
  return res.json();
}

// Se guarda la URL por ID de portada: las URL por ISBN tienen límite de visitas.
const coverUrl = id => (id > 0 ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : null);

// Primero la edición exacta por ISBN; si no tiene portada, busca por título y autor.
export async function findBookCover({ isbn, title, author }) {
  if (isbn) {
    const edition = await json(`/isbn/${isbn}.json`);
    const url = coverUrl(edition?.covers?.find(id => id > 0));
    if (url) return url;
  }
  const q = new URLSearchParams({ title, author, fields: 'cover_i', limit: '5' });
  const found = await json(`/search.json?${q}`);
  return coverUrl(found?.docs?.find(d => d.cover_i > 0)?.cover_i);
}
