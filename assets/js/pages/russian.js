// Русские хиты: все русские подборки YouTube на одной странице: #/russian
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { ctx } from '../context.js';
import { toast } from '../ui.js';
import { chartsOf, chartTracks, hasApiKey, loadedPlaylistTracks } from '../youtube.js';
import { asyncShelf, trackCard } from '../components.js';

const SOURCE = { label: 'Русские хиты', href: '#/russian' };

// Все уже загруженные песни подборок, без повторов, вперемешку
async function playEverything() {
  const charts = chartsOf('ru');
  let lists = await Promise.all(charts.map((chart) => loadedPlaylistTracks(chart.playlistId)));
  if (!lists.some((list) => list.length)) {
    toast('Собираю русские хиты…');
    lists = [await chartTracks(charts[0]).catch(() => [])];
  }
  const seen = new Set();
  const all = lists.flat().filter((track) => (seen.has(track.videoId) ? false : seen.add(track.videoId)));
  if (!all.length) {
    toast('Не удалось загрузить песни. Проверьте интернет.');
    return;
  }
  ctx.player.playList(all, null, { source: SOURCE, shuffle: true });
  toast(`Играет вперемешку: ${all.length} песен`);
}

export async function render(view, params, { signal }) {
  view.append(
    h(
      'header',
      { class: 'page-header russian-header' },
      h(
        'div',
        { class: 'page-header-inner' },
        h('div', { class: 'cover page-cover cover-russian', html: icon('musicNotes', { size: 72 }) }),
        h('div', { class: 'page-header-text' }, h('p', { class: 'page-type' }, 'Подборки с YouTube'), h('h1', { class: 'page-title' }, 'Русские хиты'), h('p', { class: 'page-meta' }, 'Новинки, поп, рэп, хиты из TikTok, 2000-е, рок и песни о любви')),
      ),
    ),
    h(
      'div',
      { class: 'page-body' },
      h(
        'div',
        { class: 'action-bar' },
        h('button', { class: 'play-round play-big', type: 'button', 'aria-label': 'Слушать все русские хиты вперемешку', dataset: { sourceHref: SOURCE.href }, html: icon('playFill', { size: 26 }), onclick: playEverything }),
        h('span', { class: 'action-label' }, 'Всё вперемешку'),
      ),
      hasApiKey() ? null : h('p', { class: 'hint hint-top' }, 'Не нашли песню? ', h('a', { href: '#/settings' }, 'Добавьте бесплатный ключ YouTube'), ', и в поиске появится любая песня.'),
    ),
  );

  for (const chart of chartsOf('ru')) {
    const href = `#/chart/${chart.key}`;
    view.append(
      asyncShelf({ title: chart.title, href }, async () => {
        const tracks = await chartTracks(chart);
        const source = { label: chart.title, href };
        return tracks.slice(0, 20).map((track, i) => trackCard(track, i, tracks, source));
      }, signal),
    );
  }
  return { title: 'Русские хиты' };
}
