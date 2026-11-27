// S07 Любимые треки
import { h, clear, countLabel, formatTotal } from '../dom.js';
import { icon } from '../icons.js';
import { ctx } from '../context.js';
import { actionBar, emptyState, playSource, trackList } from '../components.js';

const SOURCE = { label: 'Любимые треки', href: '#/liked' };

export async function render(view) {
  const store = ctx.store;
  const meta = h('p', { class: 'page-meta' });
  const body = h('div', { class: 'page-body' });

  view.append(
    h(
      'header',
      { class: 'page-header liked-header' },
      h(
        'div',
        { class: 'page-header-inner' },
        h('div', { class: 'cover cover-liked page-cover', html: icon('heartFill', { size: 72 }) }),
        h('div', { class: 'page-header-text' }, h('p', { class: 'page-type' }, 'Плейлист'), h('h1', { class: 'page-title' }, 'Любимые треки'), meta),
      ),
    ),
    body,
  );

  const draw = () => {
    const tracks = store.likedTracks();
    const total = tracks.reduce((sum, track) => sum + track.duration, 0);
    meta.textContent = tracks.length ? `${countLabel(tracks.length, ['трек', 'трека', 'треков'])}, ${formatTotal(total)}` : 'Пока пусто';
    clear(body);
    if (!tracks.length) {
      body.append(
        emptyState({
          iconName: 'heart',
          title: 'Здесь соберутся треки, которые вам понравились',
          text: 'Нажмите на сердечко рядом с треком, и он появится в этом списке.',
          action: h('a', { class: 'button button-primary', href: '#/' }, 'Найти музыку'),
        }),
      );
      return;
    }
    body.append(
      actionBar({ onPlay: () => playSource(store.likedTracks(), SOURCE), onShuffle: () => playSource(store.likedTracks(), SOURCE, { shuffle: true }), sourceHref: SOURCE.href, playLabel: 'Слушать любимые треки' }),
      trackList(tracks, { source: SOURCE, onRemove: (track) => store.toggleLike(track), removeLabel: 'Убрать из любимых' }),
    );
  };
  draw();
  const off = store.on('likes', draw);
  return { title: 'Любимые треки', cleanup: off };
}
