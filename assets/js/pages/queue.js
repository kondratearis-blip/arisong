// S10 Очередь (страница для телефона и узких экранов)
import { h } from '../dom.js';
import { ctx } from '../context.js';
import { renderQueue } from '../player-ui.js';

export async function render(view) {
  const body = h('div', { class: 'queue-body queue-page-body' });
  view.append(h('header', { class: 'simple-header' }, h('h1', {}, 'Очередь')), h('div', { class: 'page-body' }, body));
  const draw = () => renderQueue(body, { compact: true });
  draw();
  const offTrack = ctx.player.on('track', draw);
  const offQueue = ctx.player.on('queue', draw);
  return {
    title: 'Очередь',
    cleanup: () => {
      offTrack();
      offQueue();
    },
  };
}
