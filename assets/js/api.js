// Клиент открытого API Audius: только чтение, без ключей.
// Контракт: specs/001-music-player/contracts/audius-api.md
import { keepShort } from './filters.js';

const BASE_URL = 'https://api.audius.co/v1';
const APP_NAME = 'ARISONG';
const TIMEOUT_MS = 12000;
const MINUTE = 60 * 1000;

export const AUDIUS_URL = 'https://audius.co';

export class ApiError extends Error {
  constructor(message, { status = 0, cause } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.cause = cause;
  }
}

// Жанры Audius с переводом. Проверено 2026-10-13: у каждого есть тренды за месяц.
export const GENRES = [
  { value: 'Hip-Hop/Rap', label: 'Хип-хоп' },
  { value: 'Electronic', label: 'Электроника' },
  { value: 'Lo-Fi', label: 'Lo-Fi' },
  { value: 'Pop', label: 'Поп' },
  { value: 'R&B/Soul', label: 'R&B и соул' },
  { value: 'Rock', label: 'Рок' },
  { value: 'House', label: 'Хаус' },
  { value: 'Techno', label: 'Техно' },
  { value: 'Trap', label: 'Трэп' },
  { value: 'Ambient', label: 'Эмбиент' },
  { value: 'Jazz', label: 'Джаз' },
  { value: 'Latin', label: 'Латино' },
  { value: 'Alternative', label: 'Альтернатива' },
  { value: 'Dubstep', label: 'Дабстеп' },
  { value: 'Classical', label: 'Классика' },
  { value: 'Soundtrack', label: 'Саундтреки' },
  { value: 'World', label: 'Музыка мира' },
  { value: 'Acoustic', label: 'Акустика' },
  { value: 'Downtempo', label: 'Даунтемпо' },
  { value: 'Metal', label: 'Метал' },
  { value: 'Reggae', label: 'Регги' },
  { value: 'Funk', label: 'Фанк' },
  { value: 'Folk', label: 'Фолк' },
];

export function genreLabel(value) {
  return GENRES.find((genre) => genre.value === value)?.label || value;
}

const cache = new Map();

async function request(path, params = {}, { ttl = 5 * MINUTE } = {}) {
  const url = new URL(BASE_URL + path);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  url.searchParams.set('app_name', APP_NAME);
  const key = url.toString();

  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < ttl) return cached.promise;

  const promise = fetchWithRetry(key).then((body) => body.data);
  cache.set(key, { at: Date.now(), promise });
  promise.catch(() => cache.delete(key));
  return promise;
}

async function fetchWithRetry(url, attempt = 1) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (response.status >= 500 && attempt < 2) return fetchWithRetry(url, attempt + 1);
    if (response.status === 404) throw new ApiError('Не нашли такую страницу у источника музыки.', { status: 404 });
    if (!response.ok) throw new ApiError('Источник музыки ответил ошибкой. Попробуйте ещё раз.', { status: response.status });
    return await response.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (attempt < 2) return fetchWithRetry(url, attempt + 1);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new ApiError(
      offline ? 'Нет подключения к интернету.' : 'Не удалось загрузить музыку. Проверьте интернет и попробуйте ещё раз.',
      { cause: error },
    );
  } finally {
    clearTimeout(timer);
  }
}

// Нормализация ответов

function pickArtwork(artwork) {
  if (!artwork || typeof artwork !== 'object') return null;
  const small = artwork['150x150'] || artwork['480x480'] || null;
  const large = artwork['480x480'] || artwork['1000x1000'] || small;
  const huge = artwork['1000x1000'] || large;
  if (!small && !large) return null;
  return { small, large, huge, mirrors: Array.isArray(artwork.mirrors) ? artwork.mirrors : [] };
}

export function normalizeTrack(raw) {
  if (!raw || !raw.id) return null;
  if (raw.is_streamable === false || raw.is_stream_gated === true || raw.is_delete === true) return null;
  if (raw.is_available === false) return null;
  const user = raw.user || {};
  return {
    id: String(raw.id),
    title: raw.title || 'Без названия',
    artistId: user.id ? String(user.id) : '',
    artistName: user.name || user.handle || 'Неизвестный артист',
    artistHandle: user.handle || '',
    artwork: pickArtwork(raw.artwork),
    duration: Number(raw.duration) || 0,
    genre: raw.genre || '',
    plays: Number(raw.play_count) || 0,
    likes: Number(raw.favorite_count) || 0,
    permalink: raw.permalink ? AUDIUS_URL + raw.permalink : AUDIUS_URL,
    // Скачать можно, только если артист разрешил
    downloadUrl:
      raw.is_downloadable && !raw.is_download_gated
        ? `${BASE_URL}/tracks/${encodeURIComponent(raw.id)}/download?app_name=${APP_NAME}`
        : '',
  };
}

export function normalizeArtist(raw) {
  if (!raw || !raw.id) return null;
  const avatar = raw.profile_picture || null;
  const cover = raw.cover_photo || null;
  return {
    id: String(raw.id),
    name: raw.name || raw.handle || 'Артист',
    handle: raw.handle || '',
    avatar: avatar
      ? { small: avatar['150x150'] || avatar['480x480'], large: avatar['480x480'] || avatar['1000x1000'], huge: avatar['1000x1000'] || avatar['480x480'], mirrors: avatar.mirrors || [] }
      : null,
    cover: cover ? { large: cover['2000x'] || cover['640x'], small: cover['640x'] || cover['2000x'], mirrors: cover.mirrors || [] } : null,
    bio: raw.bio || '',
    followers: Number(raw.follower_count) || 0,
    trackCount: Number(raw.track_count) || 0,
    verified: Boolean(raw.is_verified),
    url: raw.handle ? `${AUDIUS_URL}/${raw.handle}` : AUDIUS_URL,
  };
}

export function normalizePlaylist(raw) {
  if (!raw || !raw.id) return null;
  if (raw.is_private || raw.is_delete || raw.is_stream_gated) return null;
  const user = raw.user || {};
  return {
    id: String(raw.id),
    name: raw.playlist_name || 'Плейлист',
    ownerId: user.id ? String(user.id) : '',
    ownerName: user.name || user.handle || '',
    artwork: pickArtwork(raw.artwork),
    description: raw.description || '',
    isAlbum: Boolean(raw.is_album),
    trackCount: Number(raw.track_count) || (Array.isArray(raw.tracks) ? raw.tracks.length : 0),
    plays: Number(raw.total_play_count) || 0,
    url: raw.permalink ? AUDIUS_URL + raw.permalink : AUDIUS_URL,
  };
}

// Треки длиннее лимита (по умолчанию 5 минут) в каталог не попадают
const tracksOf = (list) => (Array.isArray(list) ? keepShort(list.map(normalizeTrack).filter(Boolean)) : []);
const artistsOf = (list) => (Array.isArray(list) ? list.map(normalizeArtist).filter(Boolean) : []);
const playlistsOf = (list) => (Array.isArray(list) ? list.map(normalizePlaylist).filter(Boolean) : []);

// Без дублей по id (поиск Audius иногда возвращает один трек дважды)
function unique(list) {
  const seen = new Set();
  return list.filter((item) => (seen.has(item.id) ? false : seen.add(item.id)));
}

export const api = {
  // Берём с запасом: часть треков отсеивается по длине
  async trending({ genre, time = 'week', limit = 20 } = {}) {
    return unique(tracksOf(await request('/tracks/trending', { genre, time, limit: limit * 2 }))).slice(0, limit);
  },
  async underground({ limit = 20 } = {}) {
    return unique(tracksOf(await request('/tracks/trending/underground', { limit: limit * 2 }))).slice(0, limit);
  },
  async trendingPlaylists({ time = 'week', limit = 12 } = {}) {
    return unique(playlistsOf(await request('/playlists/trending', { time, limit })));
  },
  async searchTracks(query, { limit = 20 } = {}) {
    return unique(tracksOf(await request('/tracks/search', { query, limit })));
  },
  async searchArtists(query, { limit = 12 } = {}) {
    return unique(artistsOf(await request('/users/search', { query, limit })));
  },
  async searchPlaylists(query, { limit = 12 } = {}) {
    return unique(playlistsOf(await request('/playlists/search', { query, limit })));
  },
  async artist(id) {
    const artist = normalizeArtist(await request(`/users/${encodeURIComponent(id)}`, {}, { ttl: 10 * MINUTE }));
    if (!artist) throw new ApiError('Артист не найден.', { status: 404 });
    return artist;
  },
  async artistTracks(id, { limit = 20 } = {}) {
    return unique(tracksOf(await request(`/users/${encodeURIComponent(id)}/tracks`, { sort: 'plays', limit }, { ttl: 10 * MINUTE })));
  },
  async artistPlaylists(id, { limit = 12 } = {}) {
    const [albums, playlists] = await Promise.all([
      request(`/users/${encodeURIComponent(id)}/albums`, { limit }, { ttl: 10 * MINUTE }).catch(() => []),
      request(`/users/${encodeURIComponent(id)}/playlists`, { limit }, { ttl: 10 * MINUTE }).catch(() => []),
    ]);
    return unique([...playlistsOf(albums), ...playlistsOf(playlists)]);
  },
  async playlist(id) {
    const data = await request(`/playlists/${encodeURIComponent(id)}`, {}, { ttl: 10 * MINUTE });
    const playlist = normalizePlaylist(Array.isArray(data) ? data[0] : data);
    if (!playlist) throw new ApiError('Плейлист не найден или скрыт автором.', { status: 404 });
    return playlist;
  },
  async playlistTracks(id) {
    return tracksOf(await request(`/playlists/${encodeURIComponent(id)}/tracks`, {}, { ttl: 10 * MINUTE }));
  },
  async track(id) {
    const track = normalizeTrack(await request(`/tracks/${encodeURIComponent(id)}`, {}, { ttl: 10 * MINUTE }));
    if (!track) throw new ApiError('Трек недоступен.', { status: 404 });
    return track;
  },
  streamUrl(id) {
    return `${BASE_URL}/tracks/${encodeURIComponent(id)}/stream?app_name=${APP_NAME}`;
  },
};
