// S05 Плейлист или альбом с Audius
import { h, countLabel, formatTotal } from '../dom.js';
import { icon } from '../icons.js';
import { api } from '../api.js';
import { ctx } from '../context.js';
import { go } from '../router.js';
import { toast } from '../ui.js';
import { actionBar, emptyState, pageHeader, playSource, skeletonPage, trackList } from '../components.js';

export async function render(view, { id }, { signal }) {
  const loading = skeletonPage();
  view.append(loading);
  const [playlist, tracks] = await Promise.all([api.playlist(id), api.playlistTracks(id)]);
  if (signal.aborted) return {};
  loading.remove();

  const href = `#/playlist/${encodeURIComponent(id)}`;
  const source = { label: playlist.name, href };
  const total = tracks.reduce((sum, track) => sum + track.duration, 0);

  view.append(
    pageHeader({
      type: playlist.isAlbum ? 'Альбом' : 'Плейлист',
      title: playlist.name,
      meta: [
        playlist.ownerId ? h('a', { class: 'meta-strong', href: `#/artist/${encodeURIComponent(playlist.ownerId)}` }, playlist.ownerName) : playlist.ownerName,
        ` · ${countLabel(tracks.length, ['трек', 'трека', 'треков'])}`,
        total ? `, ${formatTotal(total)}` : '',
      ],
      artwork: playlist.artwork,
      seed: playlist.id,
    }),
  );

  const save = h(
    'button',
    {
      class: 'button button-ghost',
      type: 'button',
      onclick: () => {
        const copy = ctx.store.createPlaylist(playlist.name, tracks);
        toast(`Сохранено в медиатеку: «${copy.name}»`, { actionLabel: 'Открыть', onAction: () => go(`/my/${copy.id}`) });
      },
    },
    h('span', { html: icon('plus', { size: 18 }) }),
    'Сохранить к себе',
  );
  const external = h('a', { class: 'icon-button icon-button-lg', href: playlist.url, target: '_blank', rel: 'noopener', 'aria-label': 'Открыть на Audius', title: 'Открыть на Audius', html: icon('arrowSquareOut', { size: 24 }) });

  const body = h('div', { class: 'page-body' });
  body.append(
    actionBar({
      onPlay: tracks.length ? () => playSource(tracks, source) : null,
      onShuffle: tracks.length ? () => playSource(tracks, source, { shuffle: true }) : null,
      sourceHref: href,
      playLabel: `Слушать «${playlist.name}»`,
      extra: tracks.length ? [save, external] : [external],
    }),
  );
  if (playlist.description) body.append(h('p', { class: 'page-description' }, playlist.description));
  body.append(
    tracks.length
      ? trackList(tracks, { source })
      : emptyState({ title: 'В плейлисте нет доступных треков', text: 'Автор мог закрыть треки или удалить их.' }),
  );
  view.append(body);
  return { title: playlist.name };
}
