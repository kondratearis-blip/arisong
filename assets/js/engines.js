// Движок <audio> для треков Audius. Интерфейс совпадает с движком YouTube (youtube.js)

// resolveUrl(track) возвращает адрес звука (или Promise): поток Audius или свежий отрывок Deezer
export function createAudioEngine({ resolveUrl, onEvent }) {
  const audio = new Audio();
  audio.preload = 'metadata';
  const emit = (type, payload) => onEvent(engine, type, payload);
  let loadToken = 0;

  const forward = {
    play: 'play',
    pause: 'pause',
    playing: 'playing',
    waiting: 'waiting',
    canplay: 'canplay',
    ended: 'ended',
    timeupdate: 'time',
    loadedmetadata: 'time',
    durationchange: 'time',
  };
  for (const [domEvent, type] of Object.entries(forward)) audio.addEventListener(domEvent, () => emit(type));
  audio.addEventListener('error', () => {
    // Ошибка без источника бывает после остановки — это не сбой
    if (audio.getAttribute('src')) emit('error', { code: audio.error?.code });
  });

  const engine = {
    kind: 'audius',
    async load(track, { autoplay = true } = {}) {
      const token = (loadToken += 1);
      emit('waiting');
      let url;
      try {
        url = await resolveUrl(track);
      } catch (error) {
        if (token === loadToken) emit('error', { code: 'resolve', message: error?.message });
        return;
      }
      // Пока искали адрес, пользователь мог выбрать другой трек
      if (token !== loadToken) return;
      audio.src = url;
      if (autoplay) await engine.play();
    },
    async play() {
      try {
        await audio.play();
      } catch (error) {
        // Автозапуск запрещён или запрос прерван новым треком
        if (error?.name !== 'AbortError') emit('pause');
      }
    },
    pause() {
      audio.pause();
    },
    stop() {
      loadToken += 1;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    },
    restart() {
      audio.currentTime = 0;
      engine.play();
    },
    seek(seconds) {
      audio.currentTime = seconds;
    },
    currentTime: () => audio.currentTime || 0,
    duration: () => (Number.isFinite(audio.duration) ? audio.duration : 0),
    isPaused: () => audio.paused || audio.ended,
    setVolume(value) {
      audio.volume = value;
    },
    setMuted(value) {
      audio.muted = value;
    },
  };
  return engine;
}
