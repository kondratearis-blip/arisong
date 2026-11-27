// S01 Главная: быстрые плитки и полки свободной музыки (Audius, Jamendo, Internet Archive)
import { h, clear, greeting } from '../dom.js';
import { icon } from '../icons.js';
import { api, GENRES, genreLabel } from '../api.js';
import { ctx } from '../context.js';
import { asyncShelf, chips, cover, inlineError, playSource, playlistCard, releaseCard, shelf, skeletonRows, trackCard, trackList } from '../components.js';
import { archive, COLLECTIONS } from '../archive.js';
import { jamendo, hasJamendo } from '../jamendo.js';

// Полка релизов Internet Archive одной коллекции
function archiveShelf(scope, signal) {
  const collection = COLLECTIONS[scope];
  return asyncShelf({ title: collection.label, href: `#/collection/${scope}` }, async () => {
    const releases = await archive.popular(scope, { rows: 20 });
    return releases.map((release) => releaseCard(release, { loadTracks: async (item) => (await archive.release(item.id)).tracks }));
  }, signal);
}

// Jamendo: популярные песни недели и альбомы (если подключён client_id)
function jamendoShelves(signal) {
  if (!hasJamendo()) return [];
  return [
    asyncShelf({ title: 'Популярно на Jamendo' }, async () => {
      const tracks = await jamendo.popular({ limit: 30 });
      return tracks.map((track, i) => trackCard(track, i, tracks, { label: 'Популярно на Jamendo', href: '#/' }));
    }, signal),
    asyncShelf({ title: 'Альбомы недели на Jamendo' }, async () => {
      const albums = await jamendo.popularAlbums({ limit: 20 });
      return albums.map((album) => releaseCard({ ...album, creator: album.artistName }, { loadTracks: async (item) => (await jamendo.album(item.id)).tracks }));
    }, signal),
  ];
}

const TIME_OPTIONS = [
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
  { value: 'allTime', label: 'Всё время' },
];

const HOME_GENRES = ['Hip-Hop/Rap', 'Lo-Fi', 'Electronic'];

function quickTile({ title, href, artwork, seed, special, onPlay, sourceHref }) {
  return h(
    'li',
    { class: 'quick-tile' },
    special ? h('div', { class: 'cover cover-liked', html: icon('heartFill', { size: 22 }) }) : cover(artwork, { alt: '', seed }),
    h('a', { class: 'quick-link ellipsis', href }, title),
    h('button', { class: 'play-round quick-play', type: 'button', 'aria-label': `Слушать «${title}»`, dataset: { sourceHref }, html: icon('playFill', { size: 18 }), onclick: onPlay }),
  );
}

function quickGrid() {
  const store = ctx.store;
  const tiles = [];
  if (store.likeCount()) {
    tiles.push(quickTile({ title: 'Любимые треки', href: '#/liked', special: true, sourceHref: '#/liked', onPlay: () => playSource(store.likedTracks(), { label: 'Любимые треки', href: '#/liked' }) }));
  }
  for (const playlist of store.playlists().slice(0, 5)) {
    const href = `#/my/${playlist.id}`;
    const tracks = store.playlistTracks(playlist.id);
    tiles.push(quickTile({ title: playlist.name, href, artwork: tracks[0]?.artwork, seed: playlist.id, sourceHref: href, onPlay: () => playSource(store.playlistTracks(playlist.id), { label: playlist.name, href }) }));
  }
  if (tiles.length < 2 && store.recentTracks().length) {
    tiles.push(quickTile({ title: 'Недавно слушали', href: '#/recent', artwork: store.recentTracks()[0]?.artwork, seed: 'recent', sourceHref: '#/recent', onPlay: () => playSource(store.recentTracks(), { label: 'Недавно слушали', href: '#/recent' }) }));
  }
  return tiles.length ? h('ul', { class: 'quick-grid', 'aria-label': 'Быстрый доступ' }, tiles) : null;
}

function trendingSection(signal) {
  const body = h('div', { class: 'trend-body' });
  const source = { label: 'В тренде', href: '#/' };
  let token = 0;
  const load = async (time) => {
    const current = (token += 1);
    clear(body);
    body.append(skeletonRows(10));
    try {
      const tracks = await api.trending({ time, limit: 10 });
      if (signal.aborted || current !== token) return;
      clear(body);
      body.append(trackList(tracks, { source: { ...source, label: `В тренде: ${TIME_OPTIONS.find((o) => o.value === time).label.toLowerCase()}` }, header: false, showPlays: false, label: 'Треки в тренде' }));
    } catch (error) {
      if (signal.aborted || current !== token) return;
      clear(body);
      body.append(inlineError(error, () => load(time)));
    }
  };
  load('week');
  return h(
    'section',
    { class: 'trend', 'aria-labelledby': 'trend-title' },
    h('div', { class: 'section-head' }, h('h2', { id: 'trend-title' }, 'В тренде на Audius'), chips(TIME_OPTIONS, 'week', load, 'Период')),
    body,
  );
}

function genreLinks() {
  return h(
    'section',
    { class: 'home-genres', 'aria-labelledby': 'home-genres-title' },
    h('div', { class: 'section-head' }, h('h2', { id: 'home-genres-title' }, 'Жанры'), h('a', { class: 'shelf-more', href: '#/search' }, 'Все жанры')),
    h('ul', { class: 'genre-chips' }, GENRES.slice(0, 12).map((genre) => h('li', {}, h('a', { class: 'chip chip-link', href: `#/genre/${encodeURIComponent(genre.value)}` }, genre.label)))),
  );
}

export async function render(view, params, { signal }) {
  view.append(h('header', { class: 'home-header' }, h('h1', { class: 'home-title' }, greeting())));

  const quick = quickGrid();
  if (quick) view.append(quick);

  view.append(
    trendingSection(signal),
    ...jamendoShelves(signal),
    archiveShelf('netlabels', signal),
    archiveShelf('fma', signal),
    archiveShelf('live', signal),
  );

  const recent = ctx.store.recentTracks().slice(0, 12);
  if (recent.length) {
    const { section, row } = shelf({ title: 'Недавно слушали', href: '#/recent' });
    const source = { label: 'Недавно слушали', href: '#/recent' };
    row.append(...recent.map((track, i) => trackCard(track, i, recent, source)));
    view.append(section);
  }

  view.append(
    asyncShelf({ title: 'Новое и неизвестное' }, async () => {
      const tracks = await api.underground({ limit: 20 });
      return tracks.map((track, i) => trackCard(track, i, tracks, { label: 'Новое и неизвестное', href: '#/' }));
    }, signal),
    asyncShelf({ title: 'Популярные плейлисты' }, async () => (await api.trendingPlaylists({ limit: 16 })).map(playlistCard), signal),
  );

  for (const genre of HOME_GENRES) {
    const href = `#/genre/${encodeURIComponent(genre)}`;
    view.append(
      asyncShelf({ title: genreLabel(genre), href }, async () => {
        const tracks = await api.trending({ genre, time: 'month', limit: 16 });
        return tracks.map((track, i) => trackCard(track, i, tracks, { label: genreLabel(genre), href }));
      }, signal),
    );
  }

  view.append(genreLinks());
  return { title: 'Главная' };
}
