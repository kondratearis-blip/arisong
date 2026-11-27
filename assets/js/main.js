// Точка входа: хранилище, плеер, оболочка, роутер
import { h, clear, countLabel } from './dom.js';
import { icon } from './icons.js';
import { api } from './api.js';
import { ctx } from './context.js';
import { createStore, browserStorage } from './store.js';
import { createPlayer } from './player.js';
import { startRouter } from './router.js';
import { toast } from './ui.js';
import { cover, emptyState, errorState, updateLikeButton } from './components.js';
import { mountPlayerUI } from './player-ui.js';
import { createPlaylistFlow } from './pages/library.js';
import { setShortOnly } from './filters.js';
import * as chart from './pages/chart.js';
import * as russian from './pages/russian.js';
import * as settingsPage from './pages/settings.js';
import * as iaRelease from './pages/ia-release.js';
import * as jmAlbum from './pages/jm-album.js';
import * as jmArtist from './pages/jm-artist.js';
import * as collection from './pages/collection.js';
import * as home from './pages/home.js';
import * as search from './pages/search.js';
import * as genre from './pages/genre.js';
import * as artist from './pages/artist.js';
import * as playlist from './pages/playlist.js';
import * as library from './pages/library.js';
import * as liked from './pages/liked.js';
import * as myPlaylist from './pages/my-playlist.js';
import * as recent from './pages/recent.js';
import * as queuePage from './pages/queue.js';
import * as about from './pages/about.js';

const notFound = {
  async render(view) {
    view.append(emptyState({ iconName: 'warning', title: 'Такой страницы нет', text: 'Ссылка устарела или в ней опечатка.', action: h('a', { class: 'button button-primary', href: '#/' }, 'На главную') }));
    return { title: 'Страница не найдена' };
  },
};

const PAGES = { home, search, genre, artist, playlist, library, liked, myPlaylist, recent, queue: queuePage, about, chart, russian, settings: settingsPage, iaRelease, jmAlbum, jmArtist, collection, notFound };

// Какой пункт меню подсвечивать
const NAV_SECTION = { home: 'home', chart: 'home', russian: 'home', iaRelease: 'search', jmAlbum: 'search', jmArtist: 'search', collection: 'search', search: 'search', genre: 'search', library: 'library', liked: 'library', myPlaylist: 'library', recent: 'library', queue: 'library' };

const { storage, persistent } = browserStorage();
const store = createStore({ storage, persistent });
setShortOnly(store.settings().shortOnly);
const player = createPlayer({ store, api, notify: (message) => toast(message), videoContainer: document.getElementById('video-frame') });
ctx.store = store;
ctx.player = player;

const app = document.getElementById('app');
const main = document.getElementById('main');
const view = document.getElementById('view');
const sidebarList = document.getElementById('sidebar-list');

mountPlayerUI({
  app,
  playerElement: document.getElementById('player'),
  fullscreenElement: document.getElementById('fullscreen-player'),
  queuePanel: document.getElementById('queue-panel'),
  videoDock: document.getElementById('video-dock'),
});

// Сайдбар: любимое, недавнее, свои плейлисты

function sidebarItem({ href, title, subtitle, artwork, seed, special }) {
  return h(
    'li',
    {},
    h(
      'a',
      { class: 'sidebar-item', href, dataset: { sourceHref: href } },
      special ? h('div', { class: `cover cover-${special}`, html: icon(special === 'liked' ? 'heartFill' : 'clock', { size: 18 }) }) : cover(artwork, { alt: '', seed, placeholderIcon: 'playlist' }),
      h('span', { class: 'sidebar-item-text' }, h('span', { class: 'sidebar-item-title ellipsis' }, title), h('span', { class: 'sidebar-item-sub ellipsis' }, subtitle)),
    ),
  );
}

function renderSidebar() {
  clear(sidebarList);
  sidebarList.append(
    sidebarItem({ href: '#/liked', title: 'Любимые треки', subtitle: countLabel(store.likeCount(), ['трек', 'трека', 'треков']), special: 'liked' }),
    sidebarItem({ href: '#/recent', title: 'Недавно слушали', subtitle: 'История', special: 'recent' }),
  );
  for (const item of store.playlists()) {
    const tracks = store.playlistTracks(item.id);
    sidebarList.append(sidebarItem({ href: `#/my/${item.id}`, title: item.name, subtitle: `Мой плейлист · ${tracks.length} тр.`, artwork: tracks[0]?.artwork, seed: item.id }));
  }
  markCurrentLinks();
  syncPlaying();
}

document.getElementById('sidebar-create').addEventListener('click', createPlaylistFlow);
store.on('playlists', renderSidebar);
store.on('likes', () => {
  renderSidebar();
  document.querySelectorAll('[data-like-id]').forEach((button) => updateLikeButton(button, store.isLiked(button.dataset.likeId)));
});

// Подсветка текущего трека и кнопок «Слушать» по всему интерфейсу

function syncPlaying() {
  const current = player.current();
  const playing = player.isPlaying();
  const sourceHref = player.source()?.href;
  document.querySelectorAll('[data-track-id]').forEach((element) => {
    const isCurrent = element.dataset.trackId === current?.id;
    element.classList.toggle('is-current', isCurrent);
    element.classList.toggle('is-playing', isCurrent && playing);
    const button = element.querySelector('.track-play');
    if (button) {
      const active = isCurrent && playing;
      button.innerHTML = icon(active ? 'pauseFill' : 'playFill', { size: 18 });
      button.setAttribute('aria-label', active ? 'Пауза' : `Слушать «${button.dataset.title}»`);
    }
  });
  document.querySelectorAll('.play-round[data-source-href]').forEach((button) => {
    const active = Boolean(current) && playing && button.dataset.sourceHref === sourceHref;
    if (!button.dataset.label) button.dataset.label = button.getAttribute('aria-label');
    const size = button.classList.contains('play-big') ? 26 : button.classList.contains('quick-play') ? 18 : 22;
    button.innerHTML = icon(active ? 'pauseFill' : 'playFill', { size });
    button.setAttribute('aria-label', active ? 'Пауза' : button.dataset.label);
    button.classList.toggle('is-active', active);
  });
  document.querySelectorAll('.sidebar-item').forEach((item) => {
    item.classList.toggle('is-playing', Boolean(current) && playing && item.dataset.sourceHref === sourceHref);
  });
}

player.on('track', syncPlaying);
player.on('state', syncPlaying);

// Навигация

function markCurrentLinks(route = currentRoute) {
  if (!route) return;
  const section = NAV_SECTION[route.name];
  document.querySelectorAll('.nav-link[data-nav]').forEach((link) => {
    if (link.dataset.nav === section) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const hash = `#${route.path}`;
  document.querySelectorAll('.sidebar-item').forEach((item) => {
    if (item.getAttribute('href') === hash) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
}

let currentRoute = null;
let controller = null;
let cleanup = null;
let firstRender = true;

async function showRoute(route) {
  controller?.abort();
  cleanup?.();
  cleanup = null;
  controller = new AbortController();
  const { signal } = controller;
  currentRoute = route;
  markCurrentLinks(route);

  const root = h('div', { class: `page page-${route.name}` });
  clear(view);
  view.append(root);
  main.scrollTo({ top: 0, behavior: 'instant' });

  const page = PAGES[route.name] || notFound;
  try {
    const result = await page.render(root, route.params, { signal });
    if (signal.aborted) {
      result?.cleanup?.();
      return;
    }
    cleanup = result?.cleanup || null;
    document.title = result?.title ? `${result.title} · Arisong` : 'Arisong: свободная музыка целиком и бесплатно';
  } catch (error) {
    if (signal.aborted) return;
    clear(root);
    root.append(errorState(error, () => showRoute(route)));
    document.title = 'Ошибка · Arisong';
  }
  syncPlaying();
  // После перехода фокус на заголовок страницы, чтобы экранный диктор начал с него
  if (!firstRender) root.querySelector('h1')?.setAttribute('tabindex', '-1');
  if (!firstRender && !root.querySelector('.search-input')) root.querySelector('h1')?.focus({ preventScroll: true });
  firstRender = false;
}

renderSidebar();
startRouter(showRoute);

if (!persistent) {
  setTimeout(() => toast('Браузер не разрешает сохранять данные: медиатека сбросится после закрытия вкладки.', { duration: 7000 }), 1200);
}
