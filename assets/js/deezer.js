// Deezer: открытый каталог артистов, альбомов и песен и официальные 30-секундные отрывки.
// Без ключа. Заголовка CORS для чужих сайтов у API нет, поэтому JSONP (официально поддерживается).
// Целиком песня — только по ссылке в сервисе, где она лицензирована (конституция v1.2.0, принцип I).
import { keepShort } from './filters.js';

const BASE = 'https://api.deezer.com';
const TIMEOUT_MS = 12000;
const CACHE_MS = 10 * 60 * 1000;

export class DeezerError extends Error {
  constructor(message, code = 0) {
    super(message);
    this.name = 'DeezerError';
    this.code = code;
  }
}

// Очередь: лимит Deezer — 50 запросов за 5 секунд, держим не больше 40 и 6 одновременно
const RATE_WINDOW_MS = 5000;
const RATE_LIMIT = 40;
const MAX_ACTIVE = 6;
const stamps = [];
const waiting = [];
let active = 0;

function pump() {
  const now = Date.now();
  while (stamps.length && now - stamps[0] > RATE_WINDOW_MS) stamps.shift();
  while (waiting.length && active < MAX_ACTIVE && stamps.length < RATE_LIMIT) {
    const job = waiting.shift();
    active += 1;
    stamps.push(Date.now());
    job().finally(() => {
      active -= 1;
      pump();
    });
  }
  if (waiting.length && stamps.length >= RATE_LIMIT) setTimeout(pump, RATE_WINDOW_MS - (now - stamps[0]) + 20);
}

function schedule(task) {
  return new Promise((resolve, reject) => {
    waiting.push(() => task().then(resolve, reject));
    pump();
  });
}

let callbackCounter = 0;

function jsonpOnce(url) {
  return new Promise((resolve, reject) => {
    const name = `__arisongDeezer${(callbackCounter += 1)}`;
    const script = document.createElement('script');
    const cleanup = () => {
      clearTimeout(timer);
      delete window[name];
      script.remove();
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new DeezerError('Deezer не отвечает. Проверьте интернет и попробуйте ещё раз.'));
    }, TIMEOUT_MS);
    window[name] = (data) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new DeezerError('Не удалось связаться с Deezer. Проверьте интернет.'));
    };
    script.src = `${url}${url.includes('?') ? '&' : '?'}output=jsonp&callback=${name}`;
    document.head.append(script);
  });
}

async function request(path, params = {}, { cache = true, attempt = 1 } = {}) {
  const url = new URL(BASE + path);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  const key = url.toString();
  if (cache) {
    const hit = responseCache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.promise;
  }
  const promise = schedule(() => jsonpOnce(key)).then(async (data) => {
    if (data?.error) {
      // Код 4 — превышен лимит запросов: подождать и повторить
      if (data.error.code === 4 && attempt < 4) {
        await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
        return request(path, params, { cache: false, attempt: attempt + 1 });
      }
      if (data.error.code === 800) throw new DeezerError('На Deezer такого нет.', 800);
      throw new DeezerError('Deezer ответил ошибкой. Попробуйте ещё раз.', data.error.code);
    }
    return data;
  });
  if (cache) {
    responseCache.set(key, { at: Date.now(), promise });
    promise.catch(() => responseCache.delete(key));
  }
  return promise;
}

const responseCache = new Map();

// Нормализация

function cover(raw) {
  if (!raw) return null;
  const small = raw.cover_medium || raw.picture_medium || null;
  if (!small) return null;
  return {
    small,
    large: raw.cover_big || raw.picture_big || small,
    huge: raw.cover_xl || raw.picture_xl || raw.cover_big || raw.picture_big || small,
    mirrors: [],
  };
}

export function normalizeTrack(raw, album = null) {
  if (!raw?.id || !raw.preview || raw.readable === false) return null;
  const albumRaw = raw.album || album || {};
  const artist = raw.artist || {};
  return {
    id: `dz:${raw.id}`,
    source: 'deezer',
    deezerId: raw.id,
    title: raw.title || raw.title_short || 'Без названия',
    artistName: artist.name || albumRaw.artist?.name || 'Неизвестный артист',
    artistId: '',
    deezerArtistId: artist.id || albumRaw.artist?.id || null,
    artistHref: artist.id ? `#/dz/artist/${artist.id}` : '',
    albumId: albumRaw.id || null,
    albumTitle: albumRaw.title || '',
    artwork: cover(albumRaw),
    duration: Number(raw.duration) || 0,
    explicit: Boolean(raw.explicit_lyrics),
    rank: Number(raw.rank) || 0,
    genre: '',
    plays: 0,
    likes: 0,
    permalink: raw.link || `https://www.deezer.com/track/${raw.id}`,
  };
}

export function normalizeArtist(raw) {
  if (!raw?.id) return null;
  return {
    id: raw.id,
    name: raw.name || 'Артист',
    picture: cover(raw),
    fans: Number(raw.nb_fan) || 0,
    albumCount: Number(raw.nb_album) || 0,
    link: raw.link || `https://www.deezer.com/artist/${raw.id}`,
  };
}

const RECORD_TYPES = { album: 'Альбом', single: 'Сингл', ep: 'EP', compile: 'Сборник' };
export const recordTypeLabel = (type) => RECORD_TYPES[type] || 'Релиз';

export function normalizeAlbum(raw) {
  if (!raw?.id) return null;
  return {
    id: raw.id,
    title: raw.title || 'Альбом',
    cover: cover(raw),
    type: raw.record_type || 'album',
    date: raw.release_date || '',
    year: raw.release_date ? Number(raw.release_date.slice(0, 4)) : null,
    artistName: raw.artist?.name || '',
    artistId: raw.artist?.id || null,
    trackCount: Number(raw.nb_tracks) || 0,
    duration: Number(raw.duration) || 0,
    link: raw.link || `https://www.deezer.com/album/${raw.id}`,
    explicit: Boolean(raw.explicit_lyrics),
  };
}

const tracksOf = (list, album) => keepShort((list || []).map((raw) => normalizeTrack(raw, album)).filter(Boolean));

// Сравнение имён без регистра, диакритики, «ё» и лишних знаков
export function normalizeName(name = '') {
  return String(name)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Лучший артист из выдачи поиска: точное совпадение имени, затем больше поклонников
export function pickArtist(name, candidates) {
  const target = normalizeName(name);
  const list = candidates.filter(Boolean);
  const exact = list.filter((artist) => normalizeName(artist.name) === target);
  const pool = exact.length ? exact : list.filter((artist) => normalizeName(artist.name).includes(target) || target.includes(normalizeName(artist.name)));
  return pool.sort((a, b) => (b.fans || 0) - (a.fans || 0))[0] || null;
}

// Ключ для удаления повторов песни между альбомом и синглом
export function songKey(track) {
  return normalizeName(track.title);
}

export function uniqueSongs(tracks) {
  const seen = new Set();
  return tracks.filter((track) => {
    const key = songKey(track);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Порядок релизов для «Все песни»: альбомы раньше синглов (полная версия песни в приоритете), новые раньше старых
export function sortReleases(albums) {
  const weight = { album: 0, ep: 1, single: 2, compile: 3 };
  return albums.slice().sort((a, b) => (weight[a.type] ?? 4) - (weight[b.type] ?? 4) || (b.date || '').localeCompare(a.date || ''));
}

export const deezer = {
  async search(query) {
    const [tracks, artists, albums] = await Promise.allSettled([
      request('/search/track', { q: query, limit: 30 }),
      request('/search/artist', { q: query, limit: 12 }),
      request('/search/album', { q: query, limit: 12 }),
    ]);
    if ([tracks, artists, albums].every((result) => result.status === 'rejected')) throw tracks.reason;
    return {
      tracks: tracks.status === 'fulfilled' ? tracksOf(tracks.value.data) : [],
      artists: artists.status === 'fulfilled' ? (artists.value.data || []).map(normalizeArtist).filter(Boolean) : [],
      albums: albums.status === 'fulfilled' ? (albums.value.data || []).map(normalizeAlbum).filter(Boolean) : [],
    };
  },
  async searchArtist(name) {
    const data = await request('/search/artist', { q: name, limit: 10 });
    return pickArtist(name, (data.data || []).map(normalizeArtist));
  },
  async artist(id) {
    const artist = normalizeArtist(await request(`/artist/${encodeURIComponent(id)}`));
    if (!artist) throw new DeezerError('Артист не найден.', 800);
    return artist;
  },
  async artistTop(id, { limit = 50 } = {}) {
    const data = await request(`/artist/${encodeURIComponent(id)}/top`, { limit });
    return tracksOf(data.data);
  },
  async artistAlbums(id) {
    const albums = [];
    let index = 0;
    for (let page = 0; page < 10; page += 1) {
      const data = await request(`/artist/${encodeURIComponent(id)}/albums`, { limit: 100, index });
      albums.push(...(data.data || []).map(normalizeAlbum).filter(Boolean));
      if (!data.next) break;
      index += 100;
    }
    return albums;
  },
  async album(id) {
    const album = normalizeAlbum(await request(`/album/${encodeURIComponent(id)}`));
    if (!album) throw new DeezerError('Альбом не найден.', 800);
    return album;
  },
  async albumTracks(album) {
    const raw = { id: album.id, title: album.title, cover_medium: album.cover?.small, cover_big: album.cover?.large, cover_xl: album.cover?.huge, artist: { id: album.artistId, name: album.artistName } };
    const data = await request(`/album/${encodeURIComponent(album.id)}/tracks`, { limit: 300 });
    return tracksOf(data.data, raw);
  },
  // Все песни артиста: треки всех релизов, где он основной исполнитель, без повторов
  async allSongs(artistId, { onProgress } = {}) {
    const albums = sortReleases(await deezer.artistAlbums(artistId));
    let done = 0;
    const lists = await Promise.all(
      albums.map((album) =>
        deezer
          .albumTracks(album)
          .catch(() => [])
          .then((tracks) => {
            done += 1;
            onProgress?.(done, albums.length);
            return tracks.filter((track) => String(track.deezerArtistId) === String(artistId) || String(album.artistId) === String(artistId));
          }),
      ),
    );
    return { albums, tracks: uniqueSongs(lists.flat()) };
  },
  async chart({ limit = 50 } = {}) {
    const data = await request('/chart/0/tracks', { limit });
    return tracksOf(data.data);
  },
  // Свежая ссылка на отрывок: ссылки Deezer со временем истекают
  async previewUrl(deezerId) {
    const data = await request(`/track/${encodeURIComponent(deezerId)}`, {}, { cache: false });
    if (!data?.preview) throw new DeezerError('У этой песни нет отрывка.', 404);
    return data.preview;
  },
};

// «Слушать целиком»: поиск песни или артиста в сервисах, где музыка лицензирована
export function listenElsewhere({ artist = '', title = '', deezerLink = '' } = {}) {
  const query = encodeURIComponent([artist, title].filter(Boolean).join(' '));
  return [
    { label: 'Яндекс Музыка', href: `https://music.yandex.ru/search?text=${query}` },
    { label: 'VK Музыка', href: `https://vk.com/audio?q=${query}` },
    { label: 'Spotify', href: `https://open.spotify.com/search/${query}` },
    { label: 'Apple Music', href: `https://music.apple.com/search?term=${query}` },
    { label: 'Звук', href: `https://zvuk.com/search?query=${query}` },
    { label: 'Deezer', href: deezerLink || `https://www.deezer.com/search/${query}` },
  ];
}
