// Плеер: очередь и два движка (Audius через <audio>, YouTube через официальный плеер),
// ошибки воспроизведения, управление с экрана блокировки
import { createQueue } from './queue.js';
import { createAudioEngine } from './engines.js';
import { createYouTubeEngine } from './youtube.js';
import { fitsLength, isTooLong, rememberLong } from './filters.js';
import { deezer } from './deezer.js';

const MAX_ERRORS_IN_ROW = 3;

const YT_ERROR_TEXT = {
  2: 'Видео недоступно',
  5: 'Видео не воспроизводится в этом браузере',
  100: 'Видео удалено или скрыто',
  101: 'Автор запретил проигрывать видео на других сайтах',
  150: 'Автор запретил проигрывать видео на других сайтах',
  api: 'Плеер YouTube не загрузился',
};

export function createPlayer({ store, api, notify = () => {}, videoContainer }) {
  const queue = createQueue();
  const listeners = new Map();
  let active = null; // движок, который сейчас отвечает за звук
  let loadedId = null;
  let errorStreak = 0;
  let recentMarkedId = null;
  let buffering = false;
  let saveTimer = null;
  let lastPositionUpdate = 0;
  let lengthCheckedId = null; // для какого трека уже сверили длину с лимитом

  const emit = (event, payload) => {
    for (const fn of listeners.get(event) || []) fn(payload);
  };

  const settings = store.settings();
  let volume = clamp(settings.volume);
  let muted = Boolean(settings.muted);

  const engines = {
    // Audius и отрывки Deezer играют через один <audio>
    audius: createAudioEngine({
      // Internet Archive и Jamendo дают прямой адрес MP3, Audius — поток, Deezer — свежий отрывок
      resolveUrl: (track) => {
        if (track.streamUrl) return track.streamUrl;
        if (track.source === 'deezer') return deezer.previewUrl(track.deezerId);
        return api.streamUrl(track.id);
      },
      onEvent: handleEngineEvent,
    }),
    youtube: createYouTubeEngine({ container: videoContainer, onEvent: handleEngineEvent }),
  };
  for (const engine of Object.values(engines)) {
    engine.setVolume(volume);
    engine.setMuted(muted);
  }
  const engineFor = (track) => (track.source === 'youtube' ? engines.youtube : engines.audius);
  // Плеер YouTube готовим заранее, когда страница уже загрузилась
  setTimeout(() => engines.youtube.warmUp(), 2000);

  // Очередь прошлого визита (без автозапуска)
  queue.setRepeat(settings.repeat);
  const saved = store.loadQueue();
  if (saved) queue.restore({ ...saved, shuffle: settings.shuffle, repeat: settings.repeat });
  else queue.setShuffle(Boolean(settings.shuffle));

  function clamp(value) {
    return Math.min(1, Math.max(0, Number(value) || 0));
  }

  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.saveQueue(queue.snapshot()), 400);
  }

  function setBuffering(value) {
    if (buffering === value) return;
    buffering = value;
    emit('buffering', value);
  }

  // Загрузить трек в нужный движок. Если трек уже загружен — начать сначала
  function loadTrack(track, autoplay) {
    const engine = engineFor(track);
    if (active && active !== engine) active.stop();
    const switched = active !== engine;
    active = engine;
    if (loadedId === track.id) {
      if (switched) emit('engine', engine.kind);
      if (autoplay) engine.restart();
      return;
    }
    loadedId = track.id;
    recentMarkedId = null;
    lengthCheckedId = null;
    // Сначала показываем окно видео, потом создаём в нём плеер YouTube
    if (switched) emit('engine', engine.kind);
    engine.load(track, { autoplay });
  }

  function startCurrent({ autoplay = true } = {}) {
    let track = queue.current();
    // Треки длиннее лимита (известные заранее) пропускаем сразу
    let skipped = 0;
    while (track && !fitsLength(track) && skipped < 200) {
      skipped += 1;
      track = queue.next();
    }
    if (skipped) notify(skipped === 1 ? 'Пропустил трек длиннее 5 минут' : `Пропустил треков длиннее 5 минут: ${skipped}`);
    if (!track) {
      active?.pause();
      emit('state');
      return;
    }
    loadTrack(track, autoplay);
    emit('track', track);
    emit('queue');
    emit('time');
    updateMediaSession(track);
    persist();
  }

  function skipAfterError(message) {
    setBuffering(false);
    errorStreak += 1;
    if (errorStreak < MAX_ERRORS_IN_ROW && queue.hasNext()) {
      notify(`${message}. Включаю следующий трек`);
      if (queue.next()) startCurrent();
    } else {
      notify(`${message}. Попробуйте другой трек или позже`);
      loadedId = null;
      emit('state');
    }
  }

  function handleEngineEvent(engine, type, payload) {
    if (engine !== active) return;
    switch (type) {
      case 'play':
      case 'pause':
        emit('state');
        if (type === 'pause') setBuffering(false);
        break;
      case 'playing': {
        errorStreak = 0;
        setBuffering(false);
        const track = queue.current();
        if (track && recentMarkedId !== track.id) {
          recentMarkedId = track.id;
          store.addRecent(track);
        }
        emit('state');
        break;
      }
      case 'waiting':
        setBuffering(true);
        break;
      case 'canplay':
        setBuffering(false);
        break;
      case 'time': {
        // Длина песни YouTube без ключа становится известна только после запуска
        const track = queue.current();
        if (track && lengthCheckedId !== track.id && engine.duration() > 0) {
          lengthCheckedId = track.id;
          if (isTooLong(track, engine.duration())) {
            rememberLong(track);
            notify(`«${track.title}» длиннее 5 минут, пропускаю`);
            if (queue.next()) startCurrent();
            else {
              engine.pause();
              emit('state');
            }
            break;
          }
        }
        emit('time');
        const now = Date.now();
        if (now - lastPositionUpdate > 1000) {
          lastPositionUpdate = now;
          updatePositionState();
        }
        break;
      }
      case 'ended': {
        const next = queue.next({ auto: true });
        if (next) startCurrent();
        else {
          emit('state');
          emit('time');
        }
        break;
      }
      case 'error': {
        const track = queue.current();
        const message = track?.source === 'youtube' ? YT_ERROR_TEXT[payload?.code] || 'Видео не проигрывается' : 'Трек недоступен';
        skipAfterError(message);
        break;
      }
      default:
        break;
    }
  }

  // Экран блокировки и шторка уведомлений (для треков Audius)
  function updateMediaSession(track) {
    if (!('mediaSession' in navigator)) return;
    const artwork = [];
    if (track.artwork?.small) artwork.push({ src: track.artwork.small, sizes: '150x150', type: 'image/jpeg' });
    if (track.artwork?.large) artwork.push({ src: track.artwork.large, sizes: '480x480', type: 'image/jpeg' });
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artistName, album: 'Arisong', artwork });
    } catch {
      // Старые браузеры без MediaMetadata
    }
  }

  function updatePositionState() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    const duration = controls.duration();
    if (!duration) return;
    try {
      navigator.mediaSession.setPositionState({ duration, playbackRate: 1, position: Math.min(controls.currentTime(), duration) });
    } catch {
      // Позиция вне длительности на границе трека
    }
  }

  if ('mediaSession' in navigator) {
    const handlers = {
      play: () => controls.play(),
      pause: () => controls.pause(),
      previoustrack: () => controls.prev(),
      nexttrack: () => controls.next(),
      seekbackward: (details) => controls.seek(controls.currentTime() - (details?.seekOffset || 10)),
      seekforward: (details) => controls.seek(controls.currentTime() + (details?.seekOffset || 10)),
      seekto: (details) => controls.seek(details.seekTime),
    };
    for (const [action, handler] of Object.entries(handlers)) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Действие не поддерживается браузером
      }
    }
  }

  const isLoaded = () => Boolean(active) && loadedId === queue.current()?.id;

  const controls = {
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event).delete(fn);
    },

    // Состояние
    current: () => queue.current(),
    source: () => queue.source(),
    activeKind: () => (isLoaded() ? active.kind : null),
    isPlaying: () => isLoaded() && !active.isPaused(),
    isBuffering: () => buffering,
    currentTime: () => (isLoaded() ? active.currentTime() : 0),
    duration: () => (isLoaded() && active.duration() > 0 ? active.duration() : queue.current()?.duration || 0),
    volume: () => volume,
    isMuted: () => muted || volume === 0,
    isShuffle: () => queue.isShuffle(),
    repeatMode: () => queue.repeatMode(),
    upcoming: () => queue.upcoming(),
    hasNext: () => queue.hasNext(),

    // Запуск
    playList(tracks, index = 0, { source = null, shuffle } = {}) {
      if (!tracks.length) return;
      if (typeof shuffle === 'boolean' && shuffle !== queue.isShuffle()) store.updateSettings({ shuffle });
      queue.load(tracks, index ?? 0, { source, shuffle, randomStart: shuffle === true && index === null });
      errorStreak = 0;
      startCurrent();
    },
    play() {
      const track = queue.current();
      if (!track) return;
      if (!isLoaded()) loadTrack(track, true);
      else active.play();
    },
    pause: () => active?.pause(),
    toggle() {
      if (!queue.current()) return;
      if (controls.isPlaying()) active.pause();
      else controls.play();
    },
    next() {
      if (queue.next()) startCurrent();
    },
    prev() {
      if (controls.currentTime() > 3) {
        active.seek(0);
        emit('time');
        return;
      }
      if (queue.prev()) startCurrent();
    },
    seek(seconds) {
      const duration = controls.duration();
      if (!duration || !isLoaded()) return;
      active.seek(Math.min(Math.max(0, seconds), duration - 0.25));
      emit('time');
    },
    setVolume(value) {
      volume = clamp(value);
      if (volume > 0) muted = false;
      for (const engine of Object.values(engines)) {
        engine.setVolume(volume);
        engine.setMuted(muted);
      }
      store.updateSettings({ volume, muted });
      emit('volume');
    },
    toggleMute() {
      if (muted || volume === 0) {
        muted = false;
        if (volume === 0) volume = 0.5;
      } else {
        muted = true;
      }
      for (const engine of Object.values(engines)) {
        engine.setVolume(volume);
        engine.setMuted(muted);
      }
      store.updateSettings({ volume, muted });
      emit('volume');
    },
    toggleShuffle() {
      queue.setShuffle(!queue.isShuffle());
      store.updateSettings({ shuffle: queue.isShuffle() });
      emit('queue');
      persist();
    },
    cycleRepeat() {
      const mode = queue.cycleRepeat();
      store.updateSettings({ repeat: mode });
      emit('queue');
      persist();
      return mode;
    },

    // Очередь
    playNext(track) {
      if (!queue.current()) {
        controls.playList([track], 0);
        return;
      }
      queue.playNext(track);
      emit('queue');
      persist();
    },
    addToQueue(track) {
      if (!queue.current()) {
        controls.playList([track], 0);
        return;
      }
      queue.addToQueue(track);
      emit('queue');
      persist();
    },
    removeUpcoming(position) {
      queue.removeUpcoming(position);
      emit('queue');
      persist();
    },
    jumpTo(position) {
      if (queue.jumpTo(position)) startCurrent();
    },
  };

  if (queue.current()) {
    // Трек прошлого визита виден в плеере, звук загрузится по нажатию «Слушать»
    queueMicrotask(() => {
      emit('track', queue.current());
      updateMediaSession(queue.current());
    });
  }

  return controls;
}
