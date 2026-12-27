import { sql } from '../lib/db.js';
import { findAlbumCover } from '../lib/musicbrainz.js';
import { coverQuery } from '../lib/goodreads.js';
import { findBookCover } from '../lib/openlibrary.js';

const { TMDB_TOKEN, IGDB_CLIENT_ID, IGDB_CLIENT_SECRET } = process.env;
const wait = () => new Promise(r => setTimeout(r, 300));
const only = process.argv[2];
const shouldRun = kind => !only || only === kind;

async function json(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${new URL(url).host} respondió ${res.status}`);
  return res.json();
}

// Películas: acepta el token largo o la API key corta de TMDB
if (shouldRun('film')) {
  const token = TMDB_TOKEN?.trim();
  if (!token) console.warn('TMDB_TOKEN está vacío en .env: no se buscan pósters de películas');
  else {
    const short = token.length < 50;
    async function tmdb(path, params = {}) {
      const q = new URLSearchParams(short ? { ...params, api_key: token } : params);
      const res = await fetch(`https://api.themoviedb.org/3${path}?${q}`,
        short ? {} : { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`TMDB respondió ${res.status}`);
      return res.json();
    }
    const films = await sql`select * from work where type = 'film' and poster_url is null`;
    console.log(`Buscando ${films.length} pósters de películas...`);
    let ok = 0;
    try {
      for (const f of films) {
        let movie = f.tmdb_id ? await tmdb(`/movie/${f.tmdb_id}`) : null;
        for (const extra of [f.year ? { year: f.year } : {}, {}]) {
          if (movie?.poster_path) break;
          movie = (await tmdb('/search/movie', { query: f.title, ...extra }))?.results[0];
        }
        if (movie?.poster_path) {
          await sql`update work set poster_url = ${'https://image.tmdb.org/t/p/w342' + movie.poster_path} where id = ${f.id}`;
          ok++;
        } else console.log('Sin póster:', f.title);
        await wait();
      }
    } catch (e) { console.error(e.message); }
    console.log(`TMDB: ${ok} de ${films.length} pósters guardados`);
  }
}

// Juegos: IGDB se autentica con una app de Twitch
if (shouldRun('game')) {
  if (IGDB_CLIENT_ID && IGDB_CLIENT_SECRET) {
    const q = new URLSearchParams({ client_id: IGDB_CLIENT_ID, client_secret: IGDB_CLIENT_SECRET, grant_type: 'client_credentials' });
    const { access_token } = await json(`https://id.twitch.tv/oauth2/token?${q}`, { method: 'POST' });
    const games = await sql`select id, igdb_id from work where type = 'game' and poster_url is null and igdb_id is not null`;
    for (let i = 0; i < games.length; i += 500) {
      const batch = games.slice(i, i + 500);
      const found = await json('https://api.igdb.com/v4/games', {
        method: 'POST',
        headers: { 'Client-ID': IGDB_CLIENT_ID, Authorization: `Bearer ${access_token}` },
        body: `fields cover.image_id; where id = (${batch.map(g => g.igdb_id)}); limit 500;`,
      });
      for (const g of found) if (g.cover)
        await sql`update work set poster_url = ${`https://images.igdb.com/igdb/image/upload/t_cover_big/${g.cover.image_id}.jpg`} where igdb_id = ${g.id}`;
      await wait();
    }
    console.log(`IGDB: ${games.length} juegos revisados`);
  }
}

// Discos: MusicBrainz (MBID) + Cover Art Archive (portada frontal fija)
if (shouldRun('album')) {
  const albums = await sql`
    select id, title
    from work
    where type = 'album'
      and (poster_url is null or poster_url like '%albumoftheyear.org%')
    order by id
  `;
  console.log(`Buscando ${albums.length} carátulas de discos en MusicBrainz + Cover Art Archive...`);
  let ok = 0;
  for (const [i, album] of albums.entries()) {
    try {
      const found = await findAlbumCover(album.title);
      if (found) {
        await sql`update work set poster_url = ${found.coverUrl} where id = ${album.id}`;
        ok++;
      } else {
        console.log('Sin carátula:', album.title);
      }
    } catch (e) {
      console.error(`Error en "${album.title}": ${e.message}`);
    }
    if ((i + 1) % 25 === 0 || i + 1 === albums.length) {
      console.log(`Discos: ${i + 1}/${albums.length} revisados (${ok} guardadas)`);
    }
  }
  console.log(`MusicBrainz/CAA: ${ok} de ${albums.length} carátulas guardadas`);
}

// Libros: Open Library, con el ISBN de la fila original de Goodreads
if (shouldRun('book')) {
  const books = await sql`
    select distinct on (w.id) w.id, w.title, r.payload
    from work w
    join entry e on e.work_id = w.id and e.source = 'goodreads'
    join raw_item r on r.source = 'goodreads' and r.payload->>'Book Id' = e.entry_key
    where w.type = 'book' and w.poster_url is null
    order by w.id, r.imported_at desc
  `;
  console.log(`Buscando ${books.length} portadas de libros en Open Library...`);
  let ok = 0;
  for (const b of books) {
    try {
      const cover = await findBookCover(coverQuery(b.payload));
      if (cover) {
        await sql`update work set poster_url = ${cover} where id = ${b.id}`;
        ok++;
      } else console.log('Sin portada:', b.title);
    } catch (e) {
      console.error(`Error en "${b.title}": ${e.message}`);
    }
    await wait();
    await wait();
  }
  console.log(`Open Library: ${ok} de ${books.length} portadas guardadas`);
}

await sql.end();
