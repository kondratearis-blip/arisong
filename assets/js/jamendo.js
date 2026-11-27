// Jamendo: около 600 тыс. песен под Creative Commons, целиком и бесплатно.
// Нужен client_id владельца (публичный идентификатор приложения), он вставляется в «Настройках».
// Конституция v2.0.0, принцип I.
import { keepShort } from './filters.js';
import { licenseInfo } from './archive.js';

const BASE = 'https://api.jamendo.com/v3.0';
const KEY_STORAGE = 'arisong:jamendo';
const TIMEOUT_MS = 12000;

export class JamendoError extends Error {
  constructor(message, code = 0) {
    super(message);
    this.name = 'JamendoError';
    this.code = code;
  }
}

let sessionId = '';

export function getClientId() {
  try {
    return window.localStorage.getItem(KEY_STORAGE) || sessionId;
  } catch {
    return sessionId;
  }
}

export function setClientId(id) {
  sessionId = id;
  try {
    window.localStorage.setItem(KEY_STORAGE, id);
  } catch {
    // Хранилище недоступно: идентификатор проживёт до закрытия вкладки
  }
}

export function clearClientId() {
  sessionId = '';
  try {
    window.localStorage.removeItem(KEY_STORAGE);
  } catch {
    // ничего
  }
}

export const hasJamendo = () => Boolean(getClientId());

const cache = new Map();

async function call(path, params = {}, clientId = getClientId()) {
  if (!clientId) throw new JamendoError('Нужен client_id Jamendo.', 'noKey');
  const url = new URL(`${BASE}${path}`);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('format', 'json');
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  const key = url.toString();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.promise;

  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let body;
    try {
      const response = await fetch(key, { signal: controller.signal });
      body = await response.json();
    } catch {
      throw new JamendoError('Не удалось связаться с Jamendo. Проверьте интернет.');
    } finally {
      clearTimeout(timer);
    }
    const status = body?.headers?.status;
    if (status !== 'success') {
      const code = body?.headers?.code;
      if (code === 5) throw new JamendoError('client_id не подходит. Проверьте, что скопировали его целиком.', 5);
      throw new JamendoError('Jamendo ответил ошибкой. Попробуйте ещё раз.', code);
    }
    return body.results || [];
  })();
  cache.set(key, { at: Date.now(), promise });
  promise.catch(() => cache.delete(key));
  return promise;
}

// Картинки Jamendo отдаются нужного размера параметром width
function image(url, width) {
  if (!url) return null;
  return url.replace(/([?&])width=\d+/, `$1width=${width}`);
}

function artworkOf(url) {
  if (!url) return null;
  return { small: image(url, 300), large: image(url, 600), huge: image(url, 600), mirrors: [] };
}

export function normalizeTrack(raw) {
  if (!raw?.id || !raw.audio) return null;
  return {
    id: `jm:${raw.id}`,
    source: 'jamendo',
    jamendoId: raw.id,
    title: raw.name || 'Без названия',
    artistName: raw.artist_name || 'Неизвестный исполнитель',
    artistId: '',
    artistHref: raw.artist_id ? `#/jm/artist/${raw.artist_id}` : '',
    albumId: raw.album_id || null,
    albumTitle: raw.album_name || '',
    artwork: artworkOf(raw.album_image || raw.image),
    duration: Number(raw.duration) || 0,
    genre: '',
    plays: 0,
    likes: 0,
    permalink: raw.shareurl || `https://www.jamendo.com/track/${raw.id}`,
    streamUrl: raw.audio,
    downloadUrl: raw.audiodownload_allowed && raw.audiodownload ? raw.audiodownload : '',
    license: licenseInfo(raw.license_ccurl),
  };
}

export function normalizeAlbum(raw) {
  if (!raw?.id) return null;
  return {
    id: raw.id,
    title: raw.name || 'Альбом',
    artistName: raw.artist_name || '',
    artistId: raw.artist_id || null,
    cover: artworkOf(raw.image),
    year: raw.releasedate ? Number(String(raw.releasedate).slice(0, 4)) || null : null,
    zipUrl: raw.zip_allowed && raw.zip ? raw.zip : '',
    href: `#/jm/album/${raw.id}`,
    permalink: raw.shareurl || `https://www.jamendo.com/album/${raw.id}`,
  };
}

export function normalizeArtist(raw) {
  if (!raw?.id) return null;
  return {
    id: raw.id,
    name: raw.name || 'Артист',
    picture: artworkOf(raw.image),
    href: `#/jm/artist/${raw.id}`,
    permalink: raw.shareurl || `https://www.jamendo.com/artist/${raw.id}`,
  };
}

const TRACK_PARAMS = { audioformat: 'mp32', include: 'licenses' };
const tracksOf = (list) => keepShort((list || []).map(normalizeTrack).filter(Boolean));

export const jamendo = {
  async verify(clientId) {
    await call('/tracks/', { limit: 1 }, clientId);
    return true;
  },
  async popular({ limit = 30, order = 'popularity_week' } = {}) {
    return tracksOf(await call('/tracks/', { ...TRACK_PARAMS, limit, order }));
  },
  async popularAlbums({ limit = 20 } = {}) {
    return (await call('/albums/', { limit, order: 'popularity_week' })).map(normalizeAlbum).filter(Boolean);
  },
  async search(query) {
    const [tracks, albums, artists] = await Promise.allSettled([
      call('/tracks/', { ...TRACK_PARAMS, search: query, limit: 30, order: 'relevance' }),
      call('/albums/', { namesearch: query, limit: 12 }),
      call('/artists/', { namesearch: query, limit: 12 }),
    ]);
    if ([tracks, albums, artists].every((result) => result.status === 'rejected')) throw tracks.reason;
    return {
      tracks: tracks.status === 'fulfilled' ? tracksOf(tracks.value) : [],
      albums: albums.status === 'fulfilled' ? albums.value.map(normalizeAlbum).filter(Boolean) : [],
      artists: artists.status === 'fulfilled' ? artists.value.map(normalizeArtist).filter(Boolean) : [],
    };
  },
  async album(id) {
    const [albums, tracks] = await Promise.all([
      call('/albums/', { id }),
      call('/tracks/', { ...TRACK_PARAMS, album_id: id, limit: 200, order: 'releasedate' }),
    ]);
    const album = normalizeAlbum(albums[0]);
    if (!album) throw new JamendoError('Альбом не найден.', 404);
    return { ...album, tracks: tracksOf(tracks) };
  },
  async artist(id) {
    const [artists, tracks, albums] = await Promise.all([
      call('/artists/', { id }),
      call('/tracks/', { ...TRACK_PARAMS, artist_id: id, limit: 200, order: 'popularity_total' }),
      call('/albums/', { artist_id: id, limit: 50, order: 'releasedate_desc' }),
    ]);
    const artist = normalizeArtist(artists[0]);
    if (!artist) throw new JamendoError('Артист не найден.', 404);
    return { ...artist, tracks: tracksOf(tracks), albums: albums.map(normalizeAlbum).filter(Boolean) };
  },
};
