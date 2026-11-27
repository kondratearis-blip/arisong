// Медиатека в браузере: лайки, свои плейлисты, история, настройки, очередь.
// Хранилище подменяется в тестах (tests/store.test.mjs). Схема: specs/001-music-player/data-model.md

const PREFIX = 'arisong:';
const SCHEMA_VERSION = 1;
const RECENT_LIMIT = 50;
const TRACK_CACHE_LIMIT = 500;
const NAME_LIMIT = 60;

// shortOnly: только треки до 5 минут (просьба владельца 2026-10-13), выключается в настройках
export const DEFAULT_SETTINGS = { volume: 0.8, muted: false, shuffle: false, repeat: 'off', shortOnly: true };

// localStorage, если доступен; иначе память (приватный режим, запрет cookies)
export function browserStorage() {
  try {
    const test = `${PREFIX}test`;
    window.localStorage.setItem(test, '1');
    window.localStorage.removeItem(test);
    return { storage: window.localStorage, persistent: true };
  } catch {
    return { storage: memoryStorage(), persistent: false };
  }
}

export function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

export function createStore({ storage = memoryStorage(), persistent = false, now = () => Date.now() } = {}) {
  const listeners = new Map();

  function read(key, fallback) {
    try {
      const raw = storage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      storage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Переполнение или запрет записи: работаем дальше с данными в памяти
    }
  }

  function emit(event) {
    for (const fn of listeners.get(event) || []) fn();
    for (const fn of listeners.get('*') || []) fn(event);
  }

  if (read('v', null) === null) write('v', SCHEMA_VERSION);

  let likes = read('likes', []);
  let playlists = read('playlists', []);
  let recent = read('recent', []);
  let tracks = read('tracks', {});
  let settings = { ...DEFAULT_SETTINGS, ...read('settings', {}) };
  let queueState = read('queue', null);

  const likedIds = () => new Set(likes.map((like) => like.id));

  function cacheTrack(track) {
    if (track?.id) tracks[track.id] = track;
  }

  // Выбрасываем из кеша треки, на которые больше никто не ссылается
  function pruneTracks() {
    const ids = Object.keys(tracks);
    if (ids.length <= TRACK_CACHE_LIMIT) return;
    const keep = new Set([
      ...likes.map((like) => like.id),
      ...recent.map((item) => item.id),
      ...playlists.flatMap((playlist) => playlist.trackIds),
      ...(queueState ? [...(queueState.ids || []), ...(queueState.upNext || []), queueState.current] : []),
    ]);
    for (const id of ids) if (!keep.has(id)) delete tracks[id];
  }

  function saveTracks() {
    pruneTracks();
    write('tracks', tracks);
  }

  const resolve = (ids) => ids.map((id) => tracks[id]).filter(Boolean);
  const cleanName = (name) => String(name || '').trim().slice(0, NAME_LIMIT);
  const makeId = () => `p${now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  return {
    persistent,

    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event).delete(fn);
    },

    getTrack: (id) => tracks[id] || null,
    rememberTracks(list) {
      list.forEach(cacheTrack);
      saveTracks();
    },

    // Лайки
    isLiked: (id) => likedIds().has(id),
    likeCount: () => likes.length,
    likedTracks: () => resolve(likes.map((like) => like.id)),
    toggleLike(track) {
      if (likedIds().has(track.id)) {
        likes = likes.filter((like) => like.id !== track.id);
      } else {
        cacheTrack(track);
        likes = [{ id: track.id, at: now() }, ...likes];
        saveTracks();
      }
      write('likes', likes);
      emit('likes');
      return likedIds().has(track.id);
    },

    // Свои плейлисты
    playlists: () => playlists.slice(),
    getPlaylist: (id) => playlists.find((playlist) => playlist.id === id) || null,
    playlistTracks(id) {
      const playlist = playlists.find((item) => item.id === id);
      return playlist ? resolve(playlist.trackIds) : [];
    },
    createPlaylist(name, initialTracks = []) {
      const title = cleanName(name) || `Мой плейлист № ${playlists.length + 1}`;
      initialTracks.forEach(cacheTrack);
      const ids = [...new Set(initialTracks.map((track) => track.id))];
      const playlist = { id: makeId(), name: title, createdAt: now(), updatedAt: now(), trackIds: ids };
      playlists = [playlist, ...playlists];
      if (ids.length) saveTracks();
      write('playlists', playlists);
      emit('playlists');
      return playlist;
    },
    renamePlaylist(id, name) {
      const title = cleanName(name);
      if (!title) return false;
      playlists = playlists.map((item) => (item.id === id ? { ...item, name: title, updatedAt: now() } : item));
      write('playlists', playlists);
      emit('playlists');
      return true;
    },
    deletePlaylist(id) {
      playlists = playlists.filter((item) => item.id !== id);
      write('playlists', playlists);
      emit('playlists');
    },
    addToPlaylist(id, track) {
      const playlist = playlists.find((item) => item.id === id);
      if (!playlist) return 'missing';
      if (playlist.trackIds.includes(track.id)) return 'exists';
      cacheTrack(track);
      playlists = playlists.map((item) =>
        item.id === id ? { ...item, trackIds: [...item.trackIds, track.id], updatedAt: now() } : item,
      );
      saveTracks();
      write('playlists', playlists);
      emit('playlists');
      return 'added';
    },
    removeFromPlaylist(id, trackId) {
      playlists = playlists.map((item) =>
        item.id === id ? { ...item, trackIds: item.trackIds.filter((t) => t !== trackId), updatedAt: now() } : item,
      );
      write('playlists', playlists);
      emit('playlists');
    },

    // История
    addRecent(track) {
      cacheTrack(track);
      recent = [{ id: track.id, at: now() }, ...recent.filter((item) => item.id !== track.id)].slice(0, RECENT_LIMIT);
      saveTracks();
      write('recent', recent);
      emit('recent');
    },
    recentTracks: () => resolve(recent.map((item) => item.id)),

    // Настройки плеера
    settings: () => ({ ...settings }),
    updateSettings(patch) {
      settings = { ...settings, ...patch };
      write('settings', settings);
      emit('settings');
    },

    // Очередь: храним id, треки лежат в кеше
    saveQueue(snapshot) {
      if (!snapshot?.current) {
        queueState = null;
        write('queue', null);
        return;
      }
      // Длинные источники урезаем до окна вокруг текущего трека
      const start = Math.max(0, snapshot.index - 20);
      const orderWindow = snapshot.order.slice(start, start + 150);
      const originalIds = orderWindow.map((i) => snapshot.original[i]?.id).filter(Boolean);
      const all = [...orderWindow.map((i) => snapshot.original[i]), ...snapshot.upNext, snapshot.current];
      all.forEach(cacheTrack);
      queueState = {
        ids: originalIds,
        index: snapshot.index - start,
        upNext: snapshot.upNext.map((track) => track.id),
        current: snapshot.current.id,
        source: snapshot.source,
      };
      saveTracks();
      write('queue', queueState);
    },
    loadQueue() {
      const saved = read('queue', null);
      if (!saved?.current || !tracks[saved.current]) return null;
      const original = resolve(saved.ids || []);
      return {
        original,
        order: original.map((_, i) => i),
        index: Math.min(saved.index ?? -1, original.length - 1),
        upNext: resolve(saved.upNext || []),
        current: tracks[saved.current],
        source: saved.source || null,
      };
    },
  };
}
