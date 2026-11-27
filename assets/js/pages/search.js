// S02 Поиск по свободной музыке: Jamendo (если подключён), Audius, Internet Archive
import { h, clear, debounce, hueFromString } from '../dom.js';
import { icon } from '../icons.js';
import { api, GENRES } from '../api.js';
import { replacePath } from '../router.js';
import { archive, COLLECTIONS } from '../archive.js';
import { jamendo, hasJamendo } from '../jamendo.js';
import { artistCard, chips, emptyState, errorState, inlineError, personCard, playlistCard, releaseCard, shelf, skeletonCards, skeletonRows, trackList } from '../components.js';

const archiveTracks = async (item) => (await archive.release(item.id)).tracks;
const jamendoTracks = async (item) => (await jamendo.album(item.id)).tracks;

function browseGrid() {
  const collections = Object.entries(COLLECTIONS).map(([scope, collection]) =>
    h('li', {}, h('a', { class: 'genre-tile genre-tile-hits', href: `#/collection/${scope}`, style: `--hue: ${hueFromString(scope)}` }, h('span', {}, collection.label))),
  );
  const genres = GENRES.map((genre) =>
    h('li', {}, h('a', { class: 'genre-tile', href: `#/genre/${encodeURIComponent(genre.value)}`, style: `--hue: ${hueFromString(genre.value)}` }, h('span', {}, genre.label))),
  );
  return h(
    'section',
    { class: 'browse', 'aria-labelledby': 'browse-title' },
    h('h2', { id: 'browse-title', class: 'browse-title' }, 'Обзор'),
    h('ul', { class: 'genre-grid' }, collections, genres),
  );
}

function jamendoHint() {
  return h(
    'div',
    { class: 'hint hint-top key-hint' },
    h('span', { html: icon('info', { size: 20 }) }),
    h('p', {}, 'Ещё около 600 тысяч песен целиком даёт Jamendo. ', h('a', { href: '#/settings' }, 'Подключите его бесплатно в «Настройках»'), '.'),
  );
}

const cardGrid = (cards) => h('div', { class: 'card-grid', role: 'list' }, cards);

export async function render(view, params, { signal }) {
  const initial = params.query || '';
  const input = h('input', {
    class: 'search-input',
    type: 'search',
    name: 'q',
    value: initial,
    placeholder: 'Песня, артист или альбом',
    'aria-label': 'Поиск музыки',
    autocomplete: 'off',
    spellcheck: 'false',
    enterkeyhint: 'search',
  });
  const form = h(
    'form',
    { class: 'search-form', role: 'search', onsubmit: (event) => { event.preventDefault(); input.blur(); run(input.value.trim()); } },
    h('span', { class: 'search-icon', html: icon('magnifyingGlass', { size: 22 }) }),
    input,
  );
  const results = h('div', { class: 'search-results', 'aria-live': 'polite' });
  view.append(h('header', { class: 'search-header' }, h('h1', { class: 'visually-hidden' }, 'Поиск'), form), results);

  let token = 0;
  let lastQuery = null;
  async function run(query) {
    if (query === lastQuery) return;
    lastQuery = query;
    const current = (token += 1);
    clear(results);
    replacePath(query ? `/search/${encodeURIComponent(query)}` : '/search');
    document.title = query ? `Поиск: ${query} · Arisong` : 'Поиск · Arisong';
    if (!query) {
      if (!hasJamendo()) results.append(jamendoHint());
      results.append(browseGrid());
      return;
    }
    results.append(skeletonRows(6));
    // Internet Archive бывает медленным: его релизы догружаются отдельным блоком и не держат выдачу
    const releasesPromise = archive.search(query, { rows: 24 });
    const [jm, tracksResult, artistsResult, playlistsResult] = await Promise.allSettled([
      hasJamendo() ? jamendo.search(query) : Promise.resolve(null),
      api.searchTracks(query),
      api.searchArtists(query),
      api.searchPlaylists(query),
    ]);
    if (signal.aborted || current !== token) return;
    clear(results);

    const jamendoData = jm.status === 'fulfilled' && jm.value ? jm.value : { tracks: [], albums: [], artists: [] };
    const tracks = tracksResult.value || [];
    const artists = artistsResult.value || [];
    const playlists = playlistsResult.value || [];
    const all = [jm, tracksResult, artistsResult, playlistsResult];
    const archiveSlot = h('div', { class: 'archive-slot' });
    const fillArchive = () => {
      const { section, row } = shelf({ title: 'Релизы Internet Archive' });
      row.append(...skeletonCards(6));
      archiveSlot.replaceChildren(section);
      releasesPromise.then(
        (releases) => {
          if (signal.aborted || current !== token) return;
          if (!releases.length) {
            archiveSlot.replaceChildren();
            return;
          }
          row.replaceChildren(...releases.map((release) => releaseCard(release, { loadTracks: archiveTracks })));
        },
        (error) => {
          if (signal.aborted || current !== token) return;
          row.replaceChildren(inlineError(error));
        },
      );
    };
    if (all.every((result) => result.status === 'rejected')) {
      results.append(errorState(tracksResult.reason, () => { lastQuery = null; run(query); }));
      return;
    }
    const nothing = !jamendoData.tracks.length && !jamendoData.albums.length && !jamendoData.artists.length && !tracks.length && !artists.length && !playlists.length;
    if (!hasJamendo()) results.append(jamendoHint());
    if (nothing) {
      fillArchive();
      results.append(archiveSlot);
      results.append(emptyState({ iconName: 'magnifyingGlass', title: `По запросу «${query}» ничего не нашлось`, text: 'Здесь только свободная музыка, известных артистов с лейблов в ней почти нет. Попробуйте жанр или настроение: lofi, jazz, techno, piano.' }));
      return;
    }

    const source = { label: `Поиск: ${query}`, href: `#/search/${encodeURIComponent(query)}` };
    const songs = [...jamendoData.tracks, ...tracks];
    const tabs = [
      { value: 'all', label: 'Всё' },
      songs.length ? { value: 'songs', label: 'Песни' } : null,
      jamendoData.albums.length ? { value: 'albums', label: 'Альбомы' } : null,
      artists.length || jamendoData.artists.length ? { value: 'artists', label: 'Артисты' } : null,
      playlists.length ? { value: 'playlists', label: 'Плейлисты' } : null,
    ].filter(Boolean);

    const panel = h('div', { class: 'search-panel' });
    const show = (tab) => {
      clear(panel);
      if (tab === 'all') {
        if (jm.status === 'rejected') panel.append(inlineError(jm.reason));
        if (songs.length) {
          panel.append(h('section', { class: 'page-section search-songs', 'aria-labelledby': 'songs-title' }, h('h2', { id: 'songs-title' }, 'Песни'), trackList(songs.slice(0, 8), { source, header: false, showPlays: false, numbered: false })));
        }
        if (jamendoData.albums.length) {
          const { section, row } = shelf({ title: 'Альбомы Jamendo' });
          row.append(...jamendoData.albums.map((album) => releaseCard({ ...album, creator: album.artistName }, { loadTracks: jamendoTracks })));
          panel.append(section);
        }
        panel.append(archiveSlot);
        if (artists.length || jamendoData.artists.length) {
          const { section, row } = shelf({ title: 'Артисты' });
          row.append(...jamendoData.artists.map((artist) => personCard({ name: artist.name, picture: artist.picture, href: artist.href, subtitle: 'Артист Jamendo' })), ...artists.map(artistCard));
          panel.append(section);
        }
        if (playlists.length) {
          const { section, row } = shelf({ title: 'Плейлисты Audius' });
          row.append(...playlists.map(playlistCard));
          panel.append(section);
        }
      } else if (tab === 'songs') {
        panel.append(trackList(songs, { source, showPlays: false }));
      } else if (tab === 'albums') {
        panel.append(cardGrid(jamendoData.albums.map((album) => releaseCard({ ...album, creator: album.artistName }, { loadTracks: jamendoTracks }))));
      } else if (tab === 'artists') {
        panel.append(cardGrid([...jamendoData.artists.map((artist) => personCard({ name: artist.name, picture: artist.picture, href: artist.href, subtitle: 'Артист Jamendo' })), ...artists.map(artistCard)]));
      } else {
        panel.append(cardGrid(playlists.map(playlistCard)));
      }
    };
    fillArchive();
    results.append(chips(tabs, 'all', show, 'Что показать'), panel);
    show('all');
  }

  const search = debounce((value) => run(value.trim()), 350);
  input.addEventListener('input', () => search(input.value));
  run(initial);
  if (!initial && window.matchMedia('(min-width: 768px)').matches) input.focus();
  return { title: initial ? `Поиск: ${initial}` : 'Поиск' };
}
