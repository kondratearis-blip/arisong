// Артист Jamendo: #/jm/artist/:id
import { h, countLabel } from '../dom.js';
import { icon } from '../icons.js';
import { jamendo, hasJamendo } from '../jamendo.js';
import { actionBar, emptyState, pageHeader, playSource, releaseCard, shelf, skeletonPage, trackList } from '../components.js';

// Без client_id каталог Jamendo недоступен: объясняем и ведём в настройки
export function needJamendo(view) {
  view.append(
    emptyState({
      iconName: 'info',
      title: 'Jamendo пока не подключён',
      text: 'Добавьте бесплатный client_id Jamendo в «Настройках», и здесь появятся песни.',
      action: h('a', { class: 'button button-primary', href: '#/settings' }, 'Открыть настройки'),
    }),
  );
  return { title: 'Jamendo' };
}

export async function render(view, { id }, { signal }) {
  if (!hasJamendo()) return needJamendo(view);
  const loading = skeletonPage();
  view.append(loading);
  const artist = await jamendo.artist(id);
  if (signal.aborted) return {};
  loading.remove();

  const href = artist.href;
  const source = { label: artist.name, href };
  view.append(
    pageHeader({
      type: 'Артист · Jamendo',
      title: artist.name,
      meta: [countLabel(artist.tracks.length, ['песня', 'песни', 'песен']), artist.albums.length ? ` · ${countLabel(artist.albums.length, ['альбом', 'альбома', 'альбомов'])}` : ''],
      artwork: artist.picture,
      round: true,
      seed: String(artist.id),
      placeholderIcon: 'user',
    }),
  );

  const body = h(
    'div',
    { class: 'page-body' },
    actionBar({
      onPlay: artist.tracks.length ? () => playSource(artist.tracks, source) : null,
      onShuffle: artist.tracks.length ? () => playSource(artist.tracks, source, { shuffle: true }) : null,
      sourceHref: href,
      playLabel: `Слушать ${artist.name}`,
      extra: [h('a', { class: 'icon-button icon-button-lg', href: artist.permalink, target: '_blank', rel: 'noopener', 'aria-label': 'Открыть на Jamendo', title: 'Открыть на Jamendo', html: icon('arrowSquareOut', { size: 24 }) })],
    }),
  );
  if (artist.albums.length) {
    const { section, row } = shelf({ title: 'Альбомы' });
    row.append(...artist.albums.map((album) => releaseCard({ ...album, creator: album.artistName }, { loadTracks: async (item) => (await jamendo.album(item.id)).tracks })));
    body.append(section);
  }
  body.append(
    h('section', { class: 'page-section', 'aria-labelledby': 'jm-songs' }, h('h2', { id: 'jm-songs' }, 'Все песни'), artist.tracks.length ? trackList(artist.tracks, { source, showPlays: false }) : emptyState({ title: 'Песен пока нет' })),
  );
  view.append(body);
  return { title: artist.name };
}
