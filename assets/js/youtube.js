// YouTube: чарты, разбор названий, oEmbed, Data API (ключ владельца), официальный IFrame-плеер.
// Правила (конституция v1.1.0, принцип I): только встроенный плеер, видео видно во время игры,
// реклама не трогается, звук не извлекается. План: specs/002-youtube-hits/plan.md

import { keepShort } from './filters.js';

const DATA_API = 'https://www.googleapis.com/youtube/v3';
const OEMBED = 'https://www.youtube.com/oembed';
const KEY_STORAGE = 'arisong:ytkey';
const PLAYER_HOST = 'https://www.youtube-nocookie.com';

export class YouTubeError extends Error {
  constructor(message, reason = '') {
    super(message);
    this.name = 'YouTubeError';
    this.reason = reason;
  }
}

// Чарты и подборки проверены через RSS YouTube 2026-10-13.
// У YouTube нет официального чарта по России и Кыргызстану, поэтому там подборки кураторов.
export const CHARTS = [
  // Мир: официальные чарты YouTube
  { key: 'global-songs', group: 'world', title: 'Топ-100 песен мира', note: 'Официальный чарт YouTube, раз в неделю', playlistId: 'PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i', official: true, hue: 12 },
  { key: 'global-videos', group: 'world', title: 'Топ-100 клипов мира', note: 'Официальный чарт YouTube, раз в неделю', playlistId: 'PL4fGSI1pDJn5kI81J1fYWK5eZRl1zJ5kM', official: true, hue: 330 },
  { key: 'daily', group: 'world', title: 'Клипы дня', note: 'Официальный чарт YouTube, каждый день', playlistId: 'PL4fGSI1pDJn6t3TXLGiiJdD-sZbrG3tG0', official: true, hue: 28 },
  { key: 'us-songs', group: 'world', title: 'Топ-100 песен США', note: 'Официальный чарт YouTube, раз в неделю', playlistId: 'PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI', official: true, hue: 215 },
  { key: 'kr-videos', group: 'world', title: 'Топ-100 клипов Кореи', note: 'Официальный чарт YouTube, раз в неделю', playlistId: 'PL4fGSI1pDJn5S09aId3dUGp40ygUqmPGc', official: true, hue: 190 },
  // Русские хиты: подборки кураторов
  { key: 'ru-hits', group: 'ru', title: 'Русские хиты', note: 'Подборка канала Redlist', playlistId: 'PLQdn7YisXz3PS9dJjn3H35ohAkXleMoVM', official: false, hue: 355 },
  { key: 'ru-best', group: 'ru', title: 'Лучшие русские клипы', note: 'Подборка канала Redlist', playlistId: 'PL3oW2tjiIxvRzP2cNT-SHoxrw8X5AjYrZ', official: false, hue: 8 },
  { key: 'ru-new', group: 'ru', title: 'Новинки', note: 'Подборка канала Redlist', playlistId: 'PLw-VjHDlEOgvCryKjVsm4EOCEeB_xiGVd', official: false, hue: 20 },
  { key: 'ru-pop', group: 'ru', title: 'Русский поп', note: 'Подборка канала Redlist', playlistId: 'PLI_7Mg2Z_-4LyUPiBzLyAjUEGYNtPQtTZ', official: false, hue: 320 },
  { key: 'ru-rap', group: 'ru', title: 'Русский рэп', note: 'Подборка канала Redlist', playlistId: 'PLI_7Mg2Z_-4Lf1vSDSHqR1j-y5dSeDbNw', official: false, hue: 265 },
  { key: 'ru-tiktok', group: 'ru', title: 'Хиты из TikTok', note: 'Подборка канала Redlist', playlistId: 'PLxXlZmoe5UorCtnXStffSaTNWMYclaU0d', official: false, hue: 175 },
  { key: 'ru-love', group: 'ru', title: 'Песни о любви', note: 'Подборка канала Redlist', playlistId: 'PL6H6TfFpYvpdLHl3GUACE88hgrrayWR5P', official: false, hue: 340 },
  { key: 'ru-2000', group: 'ru', title: 'Хиты 90-х и 2000-х', note: 'Подборка пользователя YouTube', playlistId: 'PLXAfqIM-LFu5zBMsv-wK4h6-OfLtSyBYG', official: false, hue: 40 },
  { key: 'ru-rock', group: 'ru', title: 'Русский рок', note: 'Подборка канала Redlist', playlistId: 'PL6H6TfFpYvpcJoD2-f5zJaRPRBGZcGwPc', official: false, hue: 230 },
  // Местное
  { key: 'kg-hits', group: 'ru', title: 'Кыргызские хиты', note: 'Подборка канала 21Charts', playlistId: 'PLAXmquqAJW9zDeTxsnklMpbcLe-iYnaV0', official: false, hue: 45 },
];

export const chartsOf = (group) => CHARTS.filter((chart) => chart.group === group);

export const chartByKey = (key) => CHARTS.find((chart) => chart.key === key) || null;

// Разбор названий

const NOISE_IN_BRACKETS = /\s*[([]([^)\]]*(official|video|audio|lyric|visuali[sz]er|clip|клип|премьера|mood|mv|m\/v|4k|hd|live|performance|explicit|прем'?ьера|трек 20\d\d|new 20\d\d)[^)\]]*)[)\]]/gi;
const NOISE_AT_END = /\s+(official\s+)?(music\s+)?(video|audio|clip|visuali[sz]er|клип)(\s+20\d\d)?$/i;

export function cleanChannel(name = '') {
  return name
    .replace(/VEVO$/i, '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*(official|music|records|tv)$/i, '')
    .trim();
}

export function parseVideoTitle(raw = '', channel = '') {
  let text = String(raw)
    .replace(NOISE_IN_BRACKETS, '')
    .replace(/\s*\|.*$/, '')
    .replace(/\s*\/\/.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  text = text.replace(NOISE_AT_END, '').trim();
  const match = text.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  // «Песня / Перевод названия / Video Klip»: оставляем только первую часть
  const firstPart = (value) => value.replace(/\s+\/\s+.*$/, '').trim();
  if (match) return { artist: match[1].trim(), title: firstPart(match[2]) };
  return { artist: cleanChannel(channel) || 'YouTube', title: firstPart(text) || raw };
}

// PT1H2M3S → 3723
export function parseIsoDuration(value = '') {
  const match = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  if (!match) return 0;
  const [, days, hours, minutes, seconds] = match.map((part) => Number(part) || 0);
  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}

export function youtubeTrack({ videoId, title, channel = '', duration = 0 }) {
  const parsed = parseVideoTitle(title, channel);
  const thumb = (name) => `https://i.ytimg.com/vi/${videoId}/${name}.jpg`;
  return {
    id: `yt:${videoId}`,
    source: 'youtube',
    videoId,
    title: parsed.title,
    artistName: parsed.artist,
    artistId: '',
    artistHandle: '',
    artwork: { small: thumb('mqdefault'), large: thumb('hq720'), huge: thumb('hq720'), fallbacks: [thumb('mqdefault')], mirrors: [] },
    duration,
    genre: '',
    plays: 0,
    likes: 0,
    permalink: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

// Ключ владельца: только в его браузере

export function getApiKey() {
  try {
    return window.localStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setApiKey(key) {
  try {
    window.localStorage.setItem(KEY_STORAGE, key);
  } catch {
    // Хранилище недоступно: ключ проживёт до закрытия вкладки
  }
  sessionKey = key;
}

export function clearApiKey() {
  try {
    window.localStorage.removeItem(KEY_STORAGE);
  } catch {
    // ничего
  }
  sessionKey = '';
}

let sessionKey = '';
const currentKey = () => getApiKey() || sessionKey;
export const hasApiKey = () => Boolean(currentKey());

async function dataApi(path, params, key = currentKey()) {
  if (!key) throw new YouTubeError('Нужен ключ YouTube.', 'noKey');
  const url = new URL(`${DATA_API}/${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  url.searchParams.set('key', key);
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new YouTubeError('Нет связи с YouTube. Проверьте интернет.', 'network');
  }
  const body = await response.json().catch(() => ({}));
  if (response.ok) return body;
  const reason = body?.error?.errors?.[0]?.reason || body?.error?.status || '';
  const messages = {
    keyInvalid: 'Ключ не подходит. Проверьте, что скопировали его целиком.',
    badRequest: 'Ключ не подходит. Проверьте, что скопировали его целиком.',
    INVALID_ARGUMENT: 'Ключ не подходит. Проверьте, что скопировали его целиком.',
    quotaExceeded: 'Лимит поиска YouTube на сегодня закончился. Он обновится завтра.',
    dailyLimitExceeded: 'Лимит поиска YouTube на сегодня закончился. Он обновится завтра.',
    accessNotConfigured: 'В проекте Google не включён YouTube Data API v3. Включите его и попробуйте снова.',
    SERVICE_DISABLED: 'В проекте Google не включён YouTube Data API v3. Включите его и попробуйте снова.',
    ipRefererBlocked: 'Ключ ограничен другими сайтами. Добавьте этот адрес в ограничения ключа.',
    API_KEY_HTTP_REFERRER_BLOCKED: 'Ключ ограничен другими сайтами. Добавьте этот адрес в ограничения ключа.',
  };
  throw new YouTubeError(messages[reason] || 'YouTube отклонил запрос. Попробуйте позже.', reason);
}

export async function verifyKey(key) {
  await dataApi('videos', { part: 'id', id: 'kJQP7kiw5Fk' }, key);
  return true;
}

// Длительность и возможность встроить: videos.list, 1 единица на 50 видео
async function videoDetails(ids) {
  const details = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const body = await dataApi('videos', { part: 'contentDetails,status,snippet', id: chunk.join(','), maxResults: '50' });
    for (const item of body.items || []) {
      details.set(item.id, {
        duration: parseIsoDuration(item.contentDetails?.duration),
        embeddable: item.status?.embeddable !== false,
        title: item.snippet?.title || '',
        channel: item.snippet?.channelTitle || '',
      });
    }
  }
  return details;
}

const searchCache = new Map();

// Поиск стоит 100 единиц из 10 000 в день, поэтому результаты кешируются
export async function searchVideos(query) {
  return keepShort(await searchVideosRaw(query));
}

function searchVideosRaw(query) {
  const normalized = query.trim().toLowerCase();
  if (searchCache.has(normalized)) return searchCache.get(normalized);
  const promise = (async () => {
    const body = await dataApi('search', {
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      videoCategoryId: '10',
      maxResults: '20',
      q: query,
    });
    const ids = (body.items || []).map((item) => item.id?.videoId).filter(Boolean);
    const details = ids.length ? await videoDetails(ids) : new Map();
    return ids
      .filter((id) => details.get(id)?.embeddable !== false)
      .map((id) => {
        const info = details.get(id) || {};
        return youtubeTrack({ videoId: id, title: info.title, channel: info.channel, duration: info.duration });
      });
  })();
  searchCache.set(normalized, promise);
  promise.catch(() => searchCache.delete(normalized));
  return promise;
}

async function playlistViaApi(playlistId, limit) {
  const ids = [];
  let pageToken = '';
  while (ids.length < limit) {
    const body = await dataApi('playlistItems', { part: 'contentDetails', playlistId, maxResults: '50', ...(pageToken ? { pageToken } : {}) });
    ids.push(...(body.items || []).map((item) => item.contentDetails?.videoId).filter(Boolean));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  const unique = [...new Set(ids)].slice(0, limit);
  const details = await videoDetails(unique);
  return withoutDuplicates(
    unique.filter((id) => details.has(id) && details.get(id).embeddable).map((id) => youtubeTrack({ videoId: id, ...details.get(id) })),
  );
}

// oEmbed: официальное описание видео без ключа. Для закрытых к встраиванию видео отвечает ошибкой
const oembedCache = new Map();

export function oembed(videoId) {
  if (oembedCache.has(videoId)) return oembedCache.get(videoId);
  const url = `${OEMBED}?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
  const promise = fetch(url)
    .then((response) => (response.ok ? response.json() : null))
    .then((body) => (body ? { title: body.title || '', channel: body.author_name || '' } : null))
    .catch(() => null);
  oembedCache.set(videoId, promise);
  return promise;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Загрузка официального IFrame API

let apiPromise = null;

export function loadIframeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    const timer = setTimeout(() => {
      apiPromise = null;
      reject(new YouTubeError('Плеер YouTube не загрузился. Проверьте интернет или блокировщик рекламы.', 'apiLoad'));
    }, 15000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      previous?.();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      clearTimeout(timer);
      apiPromise = null;
      script.remove();
      reject(new YouTubeError('Плеер YouTube не загрузился. Проверьте интернет или блокировщик рекламы.', 'apiLoad'));
    };
    document.head.append(script);
  });
  return apiPromise;
}

// «Читатель» плейлистов: на каждый плейлист свой невидимый плеер, который только получает
// список видео и ничего не воспроизводит, потом удаляется. Уже созданный плеер YouTube не меняет
// список при cuePlaylist (проверено 2026-10-13), поэтому плеер каждый раз новый. Запросы по одному.

let readerChain = Promise.resolve();

function readPlaylistIds(playlistId) {
  const task = readerChain.then(async () => {
    const YT = await loadIframeApi();
    const holder = document.createElement('div');
    holder.className = 'yt-reader';
    holder.setAttribute('aria-hidden', 'true');
    const target = document.createElement('div');
    holder.append(target);
    document.body.append(holder);
    let player = null;
    try {
      return await new Promise((resolve, reject) => {
        let finished = false;
        let poll = null;
        const finish = (ids) => {
          if (finished) return;
          finished = true;
          clearInterval(poll);
          clearTimeout(timer);
          if (ids?.length) resolve(ids.slice());
          else reject(new YouTubeError('Не удалось получить список песен. Попробуйте ещё раз.', 'emptyPlaylist'));
        };
        const timer = setTimeout(() => finish(player?.getPlaylist?.() || null), 10000);
        player = new YT.Player(target, {
          host: PLAYER_HOST,
          width: 200,
          height: 200,
          playerVars: { listType: 'playlist', list: playlistId, autoplay: 0, controls: 0 },
          events: {
            onReady: () => {
              const read = () => {
                const ids = player.getPlaylist?.();
                if (Array.isArray(ids) && ids.length) finish(ids);
              };
              read();
              poll = setInterval(read, 250);
            },
            onError: () => finish(null),
          },
        });
      });
    } finally {
      try {
        player?.destroy();
      } catch {
        // плеер уже удалён
      }
      holder.remove();
    }
  });
  readerChain = task.catch(() => {});
  return task;
}

const playlistCache = new Map();

const PLAYLIST_LIMIT = 100;

// Одна песня часто лежит в подборке дважды: клип и лирик-видео. Оставляем первую
export function withoutDuplicates(tracks) {
  const seen = new Set();
  return tracks.filter((track) => {
    const key = `${track.artistName}|${track.title}`.toLowerCase().replace(/\s+/g, ' ').trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Песни плейлиста (до 100): с ключом через Data API, без ключа через «читателя» и oEmbed
export function playlistTracks(playlistId, { limit = PLAYLIST_LIMIT } = {}) {
  const cacheKey = `${playlistId}:${hasApiKey() ? 'api' : 'embed'}`;
  const cached = playlistCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.promise.then((list) => keepShort(list).slice(0, limit));
  const promise = (async () => {
    if (hasApiKey()) {
      try {
        return await playlistViaApi(playlistId, PLAYLIST_LIMIT);
      } catch (error) {
        if (error.reason !== 'quotaExceeded' && error.reason !== 'dailyLimitExceeded') throw error;
      }
    }
    const ids = [...new Set(await readPlaylistIds(playlistId))].slice(0, PLAYLIST_LIMIT);
    const infos = await mapLimit(ids, 12, (id) => oembed(id));
    return withoutDuplicates(
      ids.map((id, i) => (infos[i] ? youtubeTrack({ videoId: id, title: infos[i].title, channel: infos[i].channel }) : null)).filter(Boolean),
    );
  })();
  playlistCache.set(cacheKey, { at: Date.now(), promise });
  promise.catch(() => playlistCache.delete(cacheKey));
  return promise.then((list) => keepShort(list).slice(0, limit));
}

// Уже загруженные песни плейлиста (без новых запросов): для «Слушать всё вперемешку»
export async function loadedPlaylistTracks(playlistId) {
  const cached = playlistCache.get(`${playlistId}:${hasApiKey() ? 'api' : 'embed'}`);
  if (!cached) return [];
  const settled = await Promise.race([cached.promise.catch(() => []), new Promise((resolve) => setTimeout(() => resolve(null), 0))]);
  return keepShort(settled || []);
}

export const chartTracks = (chart, options) => playlistTracks(chart.playlistId, options);

// Движок воспроизведения YouTube. Окно видео — элемент container (виден во время игры).

const STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

export function createYouTubeEngine({ container, onEvent }) {
  let playerPromise = null;
  let player = null;
  let state = STATE.UNSTARTED;
  let timer = null;
  let volume = 0.8;
  let muted = false;
  let wanted = null; // { videoId, autoplay }
  let retried = false; // повторная попытка автозапуска уже была
  let watchdog = null;

  const emit = (type, payload) => onEvent(engine, type, payload);

  // Первый запуск после создания плеера браузер иногда не пропускает (плеер появился позже нажатия).
  // Пробуем ещё раз, а если не вышло — показываем «Слушать», и следующее нажатие запускает видео.
  function retryAutoplay() {
    if (!player || !wanted?.autoplay) return;
    if (!retried) {
      retried = true;
      player.playVideo();
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (state !== STATE.PLAYING && state !== STATE.BUFFERING) emit('pause');
      }, 2500);
    } else {
      emit('pause');
    }
  }

  function startTicker() {
    stopTicker();
    timer = setInterval(() => emit('time'), 500);
  }
  function stopTicker() {
    clearInterval(timer);
    timer = null;
  }

  function ensurePlayer() {
    if (playerPromise) return playerPromise;
    playerPromise = loadIframeApi().then(
      (YT) =>
        new Promise((resolve) => {
          const target = document.createElement('div');
          container.replaceChildren(target);
          const instance = new YT.Player(target, {
            host: PLAYER_HOST,
            width: '100%',
            height: '100%',
            playerVars: { autoplay: 1, playsinline: 1, rel: 0, controls: 1, fs: 1 },
            events: {
              onReady: () => {
                player = instance;
                player.setVolume(Math.round(volume * 100));
                if (muted) player.mute();
                resolve(instance);
              },
              onStateChange: (event) => {
                const before = state;
                state = event.data;
                if (state === STATE.UNSTARTED && before === STATE.BUFFERING) {
                  setTimeout(retryAutoplay, 250);
                } else if (state === STATE.PLAYING) {
                  clearTimeout(watchdog);
                  startTicker();
                  emit('play');
                  emit('playing');
                } else if (state === STATE.PAUSED || state === STATE.CUED) {
                  stopTicker();
                  emit('pause');
                } else if (state === STATE.BUFFERING) {
                  emit('waiting');
                } else if (state === STATE.ENDED) {
                  stopTicker();
                  emit('ended');
                }
                emit('time');
              },
              onError: (event) => {
                stopTicker();
                emit('error', { code: event.data });
              },
            },
          });
        }),
    );
    playerPromise.catch((error) => {
      playerPromise = null;
      emit('error', { code: 'api', message: error.message });
    });
    return playerPromise;
  }

  const engine = {
    kind: 'youtube',
    // Создать плеер заранее (без видео), чтобы первое нажатие «Слушать» сразу запускало песню
    warmUp() {
      ensurePlayer().catch(() => {});
    },
    async load(track, { autoplay = true } = {}) {
      wanted = { videoId: track.videoId, autoplay };
      retried = false;
      clearTimeout(watchdog);
      state = STATE.UNSTARTED;
      emit('waiting');
      const instance = await ensurePlayer();
      if (wanted?.videoId !== track.videoId) return;
      if (!autoplay) {
        instance.cueVideoById(track.videoId);
        return;
      }
      instance.loadVideoById(track.videoId);
      // Сторож: если через 4 секунды видео так и не пошло, пробуем ещё раз
      watchdog = setTimeout(() => {
        if (wanted?.videoId === track.videoId && state !== STATE.PLAYING && state !== STATE.BUFFERING) retryAutoplay();
      }, 4000);
    },
    play() {
      if (player) player.playVideo();
      else if (wanted) engine.load({ videoId: wanted.videoId }, { autoplay: true });
    },
    pause() {
      player?.pauseVideo();
    },
    stop() {
      wanted = null;
      clearTimeout(watchdog);
      stopTicker();
      if (player && state !== STATE.UNSTARTED) player.stopVideo();
      state = STATE.UNSTARTED;
    },
    restart() {
      player?.seekTo(0, true);
      player?.playVideo();
    },
    seek(seconds) {
      player?.seekTo(seconds, true);
    },
    currentTime: () => (player?.getCurrentTime ? player.getCurrentTime() || 0 : 0),
    duration: () => (player?.getDuration ? player.getDuration() || 0 : 0),
    isPaused: () => state !== STATE.PLAYING && state !== STATE.BUFFERING,
    setVolume(value) {
      volume = value;
      player?.setVolume(Math.round(value * 100));
    },
    setMuted(value) {
      muted = value;
      if (!player) return;
      if (value) player.mute();
      else player.unMute();
    },
  };
  return engine;
}
