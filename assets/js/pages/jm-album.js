// Альбом Jamendo: #/jm/album/:id
import { h, countLabel, formatTotal } from '../dom.js';
import { icon } from '../icons.js';
import { jamendo, hasJamendo } from '../jamendo.js';
import { actionBar, emptyState, pageHeader, playSource, skeletonPage, trackList } from '../components.js';
import { needJamendo } from './jm-artist.js';

export async function render(view, { id }, { signal }) {
  if (!hasJamendo()) return needJamendo(view);
  const loading = skeletonPage();
  view.append(loading);
  const album = await jamendo.album(id);
  if (signal.aborted) return {};
  loading.remove();

  const source = { label: album.title, href: album.href };
  const total = album.tracks.reduce((sum, track) => sum + track.duration, 0);
  view.append(
    pageHeader({
      type: 'Альбом · Jamendo',
      title: album.title,
      meta: [
        album.artistId ? h('a', { class: 'meta-strong', href: `#/jm/artist/${album.artistId}` }, album.artistName) : album.artistName,
        album.year ? ` · ${album.year}` : '',
        album.tracks.length ? ` · ${countLabel(album.tracks.length, ['песня', 'песни', 'песен'])}, ${formatTotal(total)}` : '',
      ],
      artwork: album.cover,
      seed: String(album.id),
    }),
  );
  const extra = [];
  if (album.zipUrl) extra.push(h('a', { class: 'button button-ghost', href: album.zipUrl, target: '_blank', rel: 'noopener', download: true }, h('span', { html: icon('downloadSimple', { size: 18 }) }), 'Скачать альбом'));
  extra.push(h('a', { class: 'icon-button icon-button-lg', href: album.permalink, target: '_blank', rel: 'noopener', 'aria-label': 'Открыть на Jamendo', title: 'Открыть на Jamendo', html: icon('arrowSquareOut', { size: 24 }) }));
  view.append(
    h(
      'div',
      { class: 'page-body' },
      actionBar({
        onPlay: album.tracks.length ? () => playSource(album.tracks, source) : null,
        onShuffle: album.tracks.length ? () => playSource(album.tracks, source, { shuffle: true }) : null,
        sourceHref: album.href,
        playLabel: `Слушать «${album.title}»`,
        extra,
      }),
      album.tracks.length ? trackList(album.tracks, { source, showPlays: false }) : emptyState({ title: 'В альбоме нет доступных песен' }),
    ),
  );
  return { title: album.title };
}
