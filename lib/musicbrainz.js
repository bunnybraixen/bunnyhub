const MB_BASE = 'https://musicbrainz.org/ws/2';
const CAA_BASE = 'https://coverartarchive.org';
const USER_AGENT = process.env.MUSICBRAINZ_USER_AGENT?.trim() || 'BunnyHub/1.0 (personal-review-hub)';
const MB_INTERVAL_MS = 1100;

let lastMbRequestAt = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const escapePhrase = s => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const cleanTokens = s =>
  String(s)
    .replace(/[+\-!(){}\[\]^"~*?:\\/•†&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeText = s =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function splitAlbumTitle(fullTitle) {
  const text = String(fullTitle ?? '').trim();
  const idx = text.indexOf(' - ');
  if (idx === -1) return { artist: '', album: text };
  return {
    artist: text.slice(0, idx).trim(),
    album: text.slice(idx + 3).trim(),
  };
}

async function fetchMbJson(path, params) {
  const url = `${MB_BASE}${path}?${new URLSearchParams({ ...params, fmt: 'json' })}`;
  for (let attempt = 1; attempt <= 6; attempt++) {
    const waitNeeded = lastMbRequestAt + MB_INTERVAL_MS - Date.now();
    if (waitNeeded > 0) await sleep(waitNeeded);
    lastMbRequestAt = Date.now();

    let res;
    try {
      res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      });
    } catch (err) {
      if (attempt === 6) throw err;
      await sleep(1200 * attempt);
      continue;
    }

    if (res.status === 503 || res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after')) || 1;
      await sleep(retryAfter * 1000 + 500 * attempt);
      continue;
    }
    if (!res.ok) throw new Error(`MusicBrainz respondió ${res.status}`);
    return res.json();
  }
  throw new Error('MusicBrainz superó los reintentos por límite de peticiones');
}

async function hasFrontCover(kind, mbid) {
  const url = `${CAA_BASE}/${kind}/${mbid}/front-500`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        method: 'HEAD',
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'manual',
      });
    } catch {
      if (attempt === 3) return null;
      await sleep(500 * attempt);
      continue;
    }

    if (res.status === 200 || (res.status >= 300 && res.status < 400)) return url;
    if (res.status === 404 || res.status === 400) return null;
    if (res.status === 503 || res.status === 429) {
      await sleep(1000 * attempt);
      continue;
    }
    return null;
  }
  return null;
}

function typeWeight(primaryType) {
  if (primaryType === 'Album') return 3;
  if (primaryType === 'EP') return 2;
  if (primaryType === 'Single') return 1;
  return 0;
}

function rankReleaseGroups(groups) {
  return [...groups]
    .filter(g => (g.score ?? 0) >= 75)
    .sort((a, b) => {
      const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
      if (Math.abs(scoreDiff) > 5) return scoreDiff;
      return typeWeight(b['primary-type']) - typeWeight(a['primary-type']) || scoreDiff;
    });
}

function artistMatches(candidate, artist) {
  const target = normalizeText(artist);
  if (!target) return true;
  const credits = (candidate['artist-credit'] ?? []).map(c => normalizeText(c.name || c.artist?.name || '')).join(' ');
  const firstWord = target.split(' ')[0];
  return credits.includes(target) || target.includes(credits) || (firstWord.length >= 3 && credits.includes(firstWord));
}

async function tryReleaseGroupQueries(queries, artist) {
  const seenIds = new Set();
  for (const query of queries) {
    const data = await fetchMbJson('/release-group/', { query, limit: '5' });
    const ranked = rankReleaseGroups(data['release-groups'] ?? []);
    for (const rg of ranked) {
      if (seenIds.has(rg.id) || !artistMatches(rg, artist)) continue;
      seenIds.add(rg.id);
      const coverUrl = await hasFrontCover('release-group', rg.id);
      if (coverUrl) return { mbid: rg.id, kind: 'release-group', coverUrl };
    }
  }
  return null;
}

async function tryReleaseFallback(artist, album) {
  if (!album) return null;
  const query = artist
    ? `artist:"${escapePhrase(artist)}" AND release:"${escapePhrase(album)}"`
    : `release:"${escapePhrase(album)}"`;
  const data = await fetchMbJson('/release/', { query, limit: '8' });
  const releases = (data.releases ?? [])
    .filter(r => (r.score ?? 0) >= 80 && artistMatches(r, artist))
    .sort((a, b) => Number(Boolean(b['cover-art-archive']?.front)) - Number(Boolean(a['cover-art-archive']?.front)) || (b.score ?? 0) - (a.score ?? 0));

  for (const rel of releases.slice(0, 5)) {
    const coverUrl = await hasFrontCover('release', rel.id);
    if (coverUrl) return { mbid: rel.id, kind: 'release', coverUrl };
  }
  return null;
}

/**
 * Busca la carátula frontal de un disco ("Artista - Título") en MusicBrainz + Cover Art Archive.
 * @param {string} fullTitle
 * @returns {Promise<{ mbid: string, kind: 'release-group' | 'release', coverUrl: string } | null>}
 */
export async function findAlbumCover(fullTitle) {
  const { artist, album } = splitAlbumTitle(fullTitle);
  if (!album) return null;

  const rgQueries = [];
  if (artist) {
    rgQueries.push(`artist:"${escapePhrase(artist)}" AND releasegroup:"${escapePhrase(album)}"`);
    const cleanArtist = cleanTokens(artist);
    const cleanAlbum = cleanTokens(album);
    if (cleanArtist && cleanAlbum && (cleanArtist !== artist || cleanAlbum !== album)) {
      rgQueries.push(`artist:(${cleanArtist}) AND releasegroup:(${cleanAlbum})`);
    }
  } else {
    rgQueries.push(`releasegroup:"${escapePhrase(album)}"`);
  }

  const fromGroup = await tryReleaseGroupQueries(rgQueries, artist);
  if (fromGroup) return fromGroup;

  return tryReleaseFallback(artist, album);
}
