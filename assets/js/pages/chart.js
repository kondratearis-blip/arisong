// Чарт или подборка YouTube: #/chart/:key
import { h, countLabel, formatTotal } from '../dom.js';
import { icon } from '../icons.js';
import { chartByKey, chartTracks } from '../youtube.js';
import { actionBar, chartArt, emptyState, playSource, skeletonRows, trackList } from '../components.js';

export async function render(view, { key }, { signal }) {
  const chart = chartByKey(key);
  if (!chart) {
    view.append(emptyState({ iconName: 'playlist', title: 'Такого чарта нет', action: h('a', { class: 'button button-primary', href: '#/' }, 'На главную') }));
    return { title: 'Чарт не найден' };
  }
  const href = `#/chart/${chart.key}`;
  const source = { label: chart.title, href };
  const meta = h('p', { class: 'page-meta' }, chart.note);

  view.append(
    h(
      'header',
      { class: 'page-header', style: `--hue: ${chart.hue}` },
      h('div', { class: 'page-header-inner' }, chartArt(chart, { className: 'page-cover' }), h('div', { class: 'page-header-text' }, h('p', { class: 'page-type' }, chart.official ? 'Чарт YouTube' : 'Подборка с YouTube'), h('h1', { class: `page-title${chart.title.length > 28 ? ' is-long' : ''}` }, chart.title), meta)),
    ),
  );
  const body = h('div', { class: 'page-body' }, h('div', { class: 'action-bar' }), skeletonRows(10));
  view.append(body);

  const tracks = await chartTracks(chart);
  if (signal.aborted) return {};
  const total = tracks.reduce((sum, track) => sum + track.duration, 0);
  meta.textContent = `${chart.note} · ${countLabel(tracks.length, ['песня', 'песни', 'песен'])}${total ? `, ${formatTotal(total)}` : ''}`;

  body.replaceChildren(
    actionBar({
      onPlay: tracks.length ? () => playSource(tracks, source) : null,
      onShuffle: tracks.length ? () => playSource(tracks, source, { shuffle: true }) : null,
      sourceHref: href,
      playLabel: `Слушать «${chart.title}»`,
      extra: [
        h('a', { class: 'button button-ghost', href: `https://www.youtube.com/playlist?list=${chart.playlistId}`, target: '_blank', rel: 'noopener' }, h('span', { html: icon('arrowSquareOut', { size: 18 }) }), 'На YouTube'),
      ],
    }),
    chart.official ? null : h('p', { class: 'hint hint-top' }, 'Официального чарта по этой стране у YouTube нет, поэтому здесь популярная подборка с YouTube. Её обновляет автор подборки.'),
    tracks.length ? trackList(tracks, { source, showPlays: false }) : emptyState({ title: 'Песни не загрузились', text: 'Попробуйте обновить страницу чуть позже.' }),
  );
  return { title: chart.title };
}
