// S09 Недавно слушали
import { h, clear, countLabel } from '../dom.js';
import { icon } from '../icons.js';
import { ctx } from '../context.js';
import { actionBar, emptyState, playSource, trackList } from '../components.js';

const SOURCE = { label: 'Недавно слушали', href: '#/recent' };

export async function render(view) {
  const store = ctx.store;
  const meta = h('p', { class: 'page-meta' });
  const body = h('div', { class: 'page-body' });
  view.append(
    h(
      'header',
      { class: 'page-header recent-header' },
      h(
        'div',
        { class: 'page-header-inner' },
        h('div', { class: 'cover cover-recent page-cover', html: icon('clock', { size: 72 }) }),
        h('div', { class: 'page-header-text' }, h('p', { class: 'page-type' }, 'История'), h('h1', { class: 'page-title' }, 'Недавно слушали'), meta),
      ),
    ),
    body,
  );

  const draw = () => {
    const tracks = store.recentTracks();
    meta.textContent = tracks.length ? `Последние ${countLabel(tracks.length, ['трек', 'трека', 'треков'])}` : 'Пока пусто';
    clear(body);
    if (!tracks.length) {
      body.append(emptyState({ iconName: 'clock', title: 'Вы ещё ничего не слушали', text: 'Включите любой трек, и он появится здесь.', action: h('a', { class: 'button button-primary', href: '#/' }, 'На главную') }));
      return;
    }
    body.append(
      actionBar({ onPlay: () => playSource(store.recentTracks(), SOURCE), onShuffle: () => playSource(store.recentTracks(), SOURCE, { shuffle: true }), sourceHref: SOURCE.href, playLabel: 'Слушать недавние' }),
      trackList(tracks, { source: SOURCE }),
    );
  };
  draw();
  // История обновляется, пока страница открыта, но без перерисовки во время клика по треку
  let pending = false;
  const off = store.on('recent', () => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      draw();
    }, 1500);
  });
  return { title: 'Недавно слушали', cleanup: off };
}
