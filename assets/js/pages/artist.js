// S04 Артист: шапка, популярные треки, альбомы и плейлисты, описание
import { h, countLabel, formatCount } from '../dom.js';
import { icon } from '../icons.js';
import { api } from '../api.js';
import { actionBar, emptyState, pageHeader, playSource, playlistCard, shelf, skeletonPage, trackList } from '../components.js';

export async function render(view, { id }, { signal }) {
  const loading = skeletonPage();
  view.append(loading);
  const artist = await api.artist(id);
  const [tracksResult, playlistsResult] = await Promise.allSettled([api.artistTracks(id), api.artistPlaylists(id)]);
  if (signal.aborted) return {};
  loading.remove();

  const tracks = tracksResult.status === 'fulfilled' ? tracksResult.value : [];
  const playlists = playlistsResult.status === 'fulfilled' ? playlistsResult.value : [];
  const href = `#/artist/${encodeURIComponent(id)}`;
  const source = { label: artist.name, href };

  view.append(
    pageHeader({
      type: artist.verified ? 'Подтверждённый артист' : 'Артист',
      title: artist.name,
      meta: [countLabel(artist.followers, ['подписчик', 'подписчика', 'подписчиков']), artist.trackCount ? ` · ${formatCount(artist.trackCount)} тр.` : ''],
      artwork: artist.avatar,
      round: true,
      seed: artist.id,
      backdrop: artist.cover?.large,
      placeholderIcon: 'user',
    }),
  );

  const body = h('div', { class: 'page-body' });
  body.append(
    actionBar({
      onPlay: tracks.length ? () => playSource(tracks, source) : null,
      onShuffle: tracks.length ? () => playSource(tracks, source, { shuffle: true }) : null,
      sourceHref: href,
      playLabel: `Слушать ${artist.name}`,
      extra: [h('a', { class: 'button button-ghost', href: artist.url, target: '_blank', rel: 'noopener' }, h('span', { html: icon('arrowSquareOut', { size: 18 }) }), 'На Audius')],
    }),
  );

  if (tracks.length) {
    const listSlot = h('div');
    let expanded = false;
    const toggle = h('button', { class: 'button button-ghost button-sm', type: 'button' });
    const renderList = () => {
      listSlot.replaceChildren(trackList(expanded ? tracks : tracks.slice(0, 5), { source, header: false }));
      toggle.textContent = expanded ? 'Свернуть' : 'Показать ещё';
      toggle.setAttribute('aria-expanded', String(expanded));
    };
    toggle.addEventListener('click', () => {
      expanded = !expanded;
      renderList();
    });
    renderList();
    body.append(h('section', { class: 'page-section', 'aria-labelledby': 'popular-title' }, h('h2', { id: 'popular-title' }, 'Популярные треки'), listSlot, tracks.length > 5 ? toggle : null));
  } else {
    body.append(emptyState({ title: 'У артиста пока нет доступных треков', text: 'Возможно, треки доступны только по подписке на Audius.' }));
  }

  if (playlists.length) {
    const { section, row } = shelf({ title: 'Альбомы и плейлисты' });
    row.append(...playlists.map(playlistCard));
    body.append(section);
  }

  if (artist.bio) {
    body.append(
      h(
        'section',
        { class: 'page-section about-artist', 'aria-labelledby': 'bio-title' },
        h('h2', { id: 'bio-title' }, 'Об артисте'),
        h('p', { class: 'bio' }, artist.bio),
        artist.handle ? h('p', { class: 'muted' }, `@${artist.handle} на Audius`) : null,
      ),
    );
  }
  view.append(body);
  return { title: artist.name };
}
