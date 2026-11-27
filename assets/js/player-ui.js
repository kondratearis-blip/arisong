// Нижний плеер, мини-плеер на телефоне, полноэкранный плеер, очередь, горячие клавиши
import { h, clear, formatTime, isTypingTarget } from './dom.js';
import { icon } from './icons.js';
import { ctx } from './context.js';
import { artistHrefOf, cover, likeButton, openTrackMenu } from './components.js';
import { go } from './router.js';
import { toast } from './ui.js';

const REPEAT_LABELS = {
  off: 'Повтор выключен',
  all: 'Повтор всех треков',
  one: 'Повтор одного трека',
};

const mobileQuery = window.matchMedia('(max-width: 767px)');

function iconButton(name, label, onclick, { size = 20, className = '' } = {}) {
  return h('button', { class: `icon-button ${className}`, type: 'button', 'aria-label': label, title: label, html: icon(name, { size }), onclick });
}

function rangeInput({ label, max = 1, step = 0.01, className = '' }) {
  return h('input', { class: `range ${className}`, type: 'range', min: '0', max: String(max), step: String(step), value: '0', 'aria-label': label });
}

function setRangeFill(input) {
  const max = Number(input.max) || 1;
  input.style.setProperty('--fill', `${(Number(input.value) / max) * 100}%`);
}

// Набор органов управления: используется и в нижней панели, и в полноэкранном плеере
function createControls(player, { large = false } = {}) {
  const size = large ? 26 : 20;
  const shuffle = iconButton('shuffle', 'Перемешать', () => player.toggleShuffle(), { size, className: 'ctrl ctrl-toggle' });
  const prev = iconButton('skipBackFill', 'Предыдущий трек', () => player.prev(), { size, className: 'ctrl' });
  const play = h('button', { class: `play-round ctrl-play${large ? ' play-big' : ''}`, type: 'button', 'aria-label': 'Слушать', html: icon('playFill', { size: large ? 30 : 18 }), onclick: () => player.toggle() });
  const next = iconButton('skipForwardFill', 'Следующий трек', () => player.next(), { size, className: 'ctrl' });
  const repeat = iconButton('repeat', REPEAT_LABELS.off, () => {
    const mode = player.cycleRepeat();
    toast(REPEAT_LABELS[mode]);
  }, { size, className: 'ctrl ctrl-toggle' });

  const seekbar = rangeInput({ label: 'Позиция в треке', max: 1, step: 1, className: 'range-seek' });
  const elapsed = h('span', { class: 'time' }, '0:00');
  const total = h('span', { class: 'time' }, '0:00');
  let seeking = false;
  seekbar.addEventListener('input', () => {
    seeking = true;
    elapsed.textContent = formatTime(seekbar.value);
    setRangeFill(seekbar);
  });
  seekbar.addEventListener('change', () => {
    seeking = false;
    player.seek(Number(seekbar.value));
  });

  const buttons = h('div', { class: 'controls-buttons' }, shuffle, prev, play, next, repeat);
  const progress = h('div', { class: 'controls-progress' }, elapsed, seekbar, total);

  return {
    element: h('div', { class: `controls${large ? ' controls-large' : ''}` }, buttons, progress),
    update() {
      const hasTrack = Boolean(player.current());
      [shuffle, prev, play, next, repeat, seekbar].forEach((node) => {
        node.disabled = !hasTrack;
      });
      const playing = player.isPlaying();
      play.innerHTML = icon(playing ? 'pauseFill' : 'playFill', { size: large ? 30 : 18 });
      play.setAttribute('aria-label', playing ? 'Пауза' : 'Слушать');
      play.classList.toggle('is-buffering', player.isBuffering());
      shuffle.setAttribute('aria-pressed', String(player.isShuffle()));
      const mode = player.repeatMode();
      repeat.setAttribute('aria-pressed', String(mode !== 'off'));
      repeat.setAttribute('aria-label', REPEAT_LABELS[mode]);
      repeat.title = REPEAT_LABELS[mode];
      repeat.innerHTML = icon(mode === 'one' ? 'repeatOnce' : 'repeat', { size });
    },
    updateTime() {
      const duration = player.duration();
      const current = player.currentTime();
      seekbar.max = String(Math.max(1, Math.floor(duration)));
      if (!seeking) {
        seekbar.value = String(Math.floor(current));
        elapsed.textContent = formatTime(current);
        setRangeFill(seekbar);
      }
      total.textContent = formatTime(duration);
      seekbar.setAttribute('aria-valuetext', `${formatTime(current)} из ${formatTime(duration)}`);
    },
  };
}

function volumeControl(player) {
  const mute = iconButton('speakerHigh', 'Выключить звук', () => player.toggleMute(), { className: 'volume-mute' });
  const slider = rangeInput({ label: 'Громкость', max: 1, step: 0.01, className: 'range-volume' });
  slider.addEventListener('input', () => {
    player.setVolume(Number(slider.value));
    setRangeFill(slider);
  });
  return {
    element: h('div', { class: 'volume' }, mute, slider),
    update() {
      const muted = player.isMuted();
      const volume = muted ? 0 : player.volume();
      slider.value = String(volume);
      setRangeFill(slider);
      slider.setAttribute('aria-valuetext', `${Math.round(volume * 100)}%`);
      mute.innerHTML = icon(muted ? 'speakerX' : volume < 0.5 ? 'speakerLow' : 'speakerHigh', { size: 20 });
      mute.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
      mute.title = mute.getAttribute('aria-label');
    },
  };
}

// Список очереди: для панели на десктопе и для страницы #/queue
export function renderQueue(container, { compact = false } = {}) {
  const player = ctx.player;
  clear(container);
  const current = player.current();
  if (!current) {
    container.append(
      h('div', { class: 'state state-small' }, h('span', { class: 'state-icon', html: icon('queue', { size: 32 }) }), h('p', { class: 'state-title' }, 'Очередь пуста'), h('p', { class: 'state-text' }, 'Включите любой трек, и здесь появится то, что зазвучит дальше.')),
    );
    return;
  }
  const row = (track, { position, now = false } = {}) =>
    h(
      'li',
      { class: `queue-row${now ? ' is-now' : ''}`, dataset: { trackId: track.id } },
      h(
        'button',
        {
          class: 'queue-row-main',
          type: 'button',
          'aria-label': now ? `Сейчас играет: ${track.title}` : `Включить «${track.title}»`,
          onclick: () => (now ? player.toggle() : player.jumpTo(position)),
        },
        cover(track.artwork, { alt: '', seed: track.id }),
        h('span', { class: 'queue-row-text' }, h('span', { class: 'queue-row-title ellipsis' }, track.title), h('span', { class: 'queue-row-artist ellipsis' }, track.artistName)),
      ),
      now
        ? h('button', { class: 'icon-button', type: 'button', 'aria-haspopup': 'menu', 'aria-label': `Ещё действия: ${track.title}`, html: icon('dotsThree', { size: 20 }), onclick: (event) => openTrackMenu(event.currentTarget, track) })
        : h('button', { class: 'icon-button', type: 'button', 'aria-label': `Убрать из очереди: ${track.title}`, title: 'Убрать из очереди', html: icon('x', { size: 18 }), onclick: () => player.removeUpcoming(position) }),
    );

  container.append(h('h3', { class: 'queue-heading' }, 'Сейчас играет'), h('ul', { class: 'queue-list' }, row(current, { now: true })));
  const upcoming = player.upcoming();
  const manual = upcoming.filter((item) => item.manual);
  const fromSource = upcoming.filter((item) => !item.manual);
  if (manual.length) {
    container.append(h('h3', { class: 'queue-heading' }, 'Далее в очереди'), h('ul', { class: 'queue-list' }, manual.map((item, i) => row(item.track, { position: i }))));
  }
  if (fromSource.length) {
    const source = player.source();
    const limit = compact ? 30 : 100;
    container.append(
      h('h3', { class: 'queue-heading' }, 'Далее', source?.label ? [' из ', source.href ? h('a', { href: source.href }, source.label) : source.label] : null),
      h('ul', { class: 'queue-list' }, fromSource.slice(0, limit).map((item, i) => row(item.track, { position: manual.length + i }))),
    );
    if (fromSource.length > limit) container.append(h('p', { class: 'muted queue-more' }, `И ещё ${fromSource.length - limit}`));
  }
  if (!upcoming.length) {
    container.append(h('p', { class: 'muted queue-more' }, player.repeatMode() === 'off' ? 'После этого трека музыка остановится.' : 'Дальше очередь начнётся заново.'));
  }
}

export function mountPlayerUI({ app, playerElement, fullscreenElement, queuePanel, videoDock }) {
  const player = ctx.player;

  // Окно видео YouTube видно, пока движок YouTube отвечает за звук
  function syncVideo() {
    document.body.dataset.video = String(player.activeKind() === 'youtube');
    positionDock();
  }

  // В полноэкранном плеере окно видео встаёт на место обложки
  function positionDock() {
    const slot = fullCover.querySelector('.full-video-slot');
    if (fullscreenElement.hidden || !slot) {
      ['--dock-top', '--dock-left', '--dock-width', '--dock-height'].forEach((name) => videoDock.style.removeProperty(name));
      return;
    }
    const rect = slot.getBoundingClientRect();
    videoDock.style.setProperty('--dock-top', `${rect.top}px`);
    videoDock.style.setProperty('--dock-left', `${rect.left}px`);
    videoDock.style.setProperty('--dock-width', `${rect.width}px`);
    videoDock.style.setProperty('--dock-height', `${rect.height}px`);
  }

  // Нижняя панель
  const nowCover = h('div', { class: 'player-cover-slot' });
  const nowTitle = h('span', { class: 'player-title ellipsis' }, 'Ничего не играет');
  const nowArtist = h('span', { class: 'player-artist ellipsis' }, 'Выберите трек');
  const likeSlot = h('div', { class: 'player-like-slot' });
  const openFullscreen = h('button', { class: 'player-expand-area', type: 'button', 'aria-label': 'Открыть плеер на весь экран', onclick: () => openFull() });
  const now = h('div', { class: 'player-now' }, openFullscreen, nowCover, h('div', { class: 'player-meta' }, nowTitle, nowArtist), likeSlot);

  const controls = createControls(player);
  const volume = volumeControl(player);
  const queueButton = iconButton('queue', 'Очередь', () => toggleQueue(), { className: 'ctrl-toggle' });
  const fullButton = iconButton('arrowsOutSimple', 'Плеер на весь экран', () => openFull());
  const side = h('div', { class: 'player-side' }, queueButton, volume.element, fullButton);
  const miniProgress = h('div', { class: 'player-mini-progress', 'aria-hidden': 'true' }, h('span'));

  playerElement.append(now, h('div', { class: 'player-center' }, controls.element), side, miniProgress);

  // Полноэкранный плеер
  const fullControls = createControls(player, { large: true });
  const fullVolume = volumeControl(player);
  const fullCover = h('div', { class: 'full-cover-slot' });
  const fullTitle = h('h2', { class: 'full-title' });
  const fullArtist = h('a', { class: 'full-artist', href: '#/' });
  const fullLike = h('div', { class: 'full-like-slot' });
  const fullSource = h('p', { class: 'full-source ellipsis' });
  const closeButton = iconButton('caretDown', 'Свернуть плеер', () => closeFull(), { size: 26 });
  const fullQueueButton = iconButton('queue', 'Очередь', () => {
    closeFull();
    if (mobileQuery.matches) go('/queue');
    else setQueueOpen(true);
  }, { size: 22 });
  const fullMore = iconButton('dotsThree', 'Ещё действия', (event) => {
    const track = player.current();
    if (track) openTrackMenu(event.currentTarget, track);
  }, { size: 24 });
  fullscreenElement.append(
    h(
      'div',
      { class: 'full-inner', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Плеер' },
      h('div', { class: 'full-top' }, closeButton, h('div', { class: 'full-top-text' }, h('p', { class: 'full-label' }, 'Сейчас играет'), fullSource), fullMore),
      fullCover,
      h('div', { class: 'full-info' }, h('div', { class: 'full-text' }, fullTitle, fullArtist), fullLike),
      fullControls.element,
      h('div', { class: 'full-bottom' }, fullVolume.element, fullQueueButton),
    ),
  );
  fullArtist.addEventListener('click', () => closeFull());

  let lastFocus = null;
  function openFull() {
    if (!player.current()) return;
    lastFocus = document.activeElement;
    fullscreenElement.hidden = false;
    document.body.classList.add('has-fullscreen');
    // Принудительный пересчёт стилей запускает анимацию появления без requestAnimationFrame
    void fullscreenElement.offsetWidth;
    fullscreenElement.classList.add('is-open');
    positionDock();
    // После анимации появления окно видео встаёт точно на место
    setTimeout(positionDock, 260);
    closeButton.focus();
  }
  function closeFull() {
    if (fullscreenElement.hidden) return;
    fullscreenElement.classList.remove('is-open');
    document.body.classList.remove('has-fullscreen');
    fullscreenElement.hidden = true;
    positionDock();
    if (lastFocus?.isConnected) lastFocus.focus();
  }
  fullscreenElement.addEventListener('scroll', positionDock, { passive: true });
  window.addEventListener('resize', positionDock);
  fullscreenElement.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeFull();
    }
    // Фокус не выходит из полноэкранного плеера
    if (event.key === 'Tab') {
      const focusable = [...fullscreenElement.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled)')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  window.addEventListener('hashchange', () => closeFull());

  // Очередь
  function setQueueOpen(open) {
    if (mobileQuery.matches) {
      if (open) go('/queue');
      return;
    }
    app.dataset.queueOpen = String(open);
    queuePanel.hidden = !open;
    queueButton.setAttribute('aria-pressed', String(open));
    if (open) renderQueuePanel();
  }
  function toggleQueue() {
    if (mobileQuery.matches) {
      go('/queue');
      return;
    }
    setQueueOpen(queuePanel.hidden);
  }
  function renderQueuePanel() {
    if (queuePanel.hidden) return;
    const body = h('div', { class: 'queue-body' });
    clear(queuePanel);
    queuePanel.append(
      h('div', { class: 'queue-panel-head' }, h('h2', {}, 'Очередь'), iconButton('x', 'Закрыть очередь', () => setQueueOpen(false), { size: 18 })),
      body,
    );
    renderQueue(body);
  }
  queueButton.setAttribute('aria-pressed', 'false');

  // Обновление
  function updateTrack() {
    const track = player.current();
    app.dataset.hasTrack = String(Boolean(track));
    clear(nowCover);
    clear(likeSlot);
    clear(fullCover);
    clear(fullLike);
    if (!track) {
      nowTitle.textContent = 'Ничего не играет';
      nowArtist.textContent = 'Выберите трек';
      openFullscreen.disabled = true;
      fullButton.disabled = true;
      return;
    }
    openFullscreen.disabled = false;
    fullButton.disabled = false;
    nowCover.append(cover(track.artwork, { alt: '', seed: track.id, className: 'player-cover' }));
    nowTitle.textContent = track.title;
    nowTitle.title = track.title;
    const artistHref = artistHrefOf(track);
    clear(nowArtist);
    nowArtist.append(h('a', { href: artistHref }, track.artistName));
    likeSlot.append(likeButton(track));
    fullCover.append(
      track.source === 'youtube'
        ? h('div', { class: 'full-video-slot', 'aria-hidden': 'true' })
        : cover(track.artwork, { size: 'huge', alt: `Обложка: ${track.title}`, seed: track.id, className: 'full-cover' }),
    );
    fullTitle.textContent = track.title;
    fullArtist.textContent = track.artistName;
    fullArtist.href = artistHref;
    fullLike.append(likeButton(track, { size: 26 }));
    const source = player.source();
    fullSource.textContent = source?.label || 'Arisong';
    fullscreenElement.style.setProperty('--hue', String([...track.id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 0)));
  }

  function updateState() {
    controls.update();
    fullControls.update();
    playerElement.classList.toggle('is-playing', player.isPlaying());
  }

  function updateTime() {
    controls.updateTime();
    if (!fullscreenElement.hidden) fullControls.updateTime();
    const duration = player.duration();
    miniProgress.firstElementChild.style.transform = `scaleX(${duration ? Math.min(1, player.currentTime() / duration) : 0})`;
  }

  function updateVolume() {
    volume.update();
    fullVolume.update();
  }

  player.on('track', () => {
    updateTrack();
    updateState();
    updateTime();
    renderQueuePanel();
    syncVideo();
  });
  player.on('engine', syncVideo);
  player.on('state', updateState);
  player.on('buffering', updateState);
  player.on('time', updateTime);
  player.on('volume', updateVolume);
  player.on('queue', () => {
    updateState();
    renderQueuePanel();
  });

  updateTrack();
  updateState();
  updateTime();
  updateVolume();

  // Горячие клавиши
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target) || document.querySelector('dialog[open], .menu-layer')) return;
    const onControl = event.target instanceof HTMLElement && event.target.closest('button, a, input');
    if (event.code === 'Space' && !onControl) {
      event.preventDefault();
      player.toggle();
    } else if (event.key === 'ArrowRight' && event.shiftKey) {
      event.preventDefault();
      player.next();
    } else if (event.key === 'ArrowLeft' && event.shiftKey) {
      event.preventDefault();
      player.prev();
    } else if ((event.key === 'm' || event.key === 'ь') && !onControl) {
      player.toggleMute();
    } else if (event.key === '/' && !onControl) {
      event.preventDefault();
      go('/search');
    }
  });

  return { openFull, closeFull, setQueueOpen };
}
