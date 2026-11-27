// S03 Жанр: тренды выбранного жанра
import { h, clear, hueFromString } from '../dom.js';
import { api, genreLabel } from '../api.js';
import { actionBar, chips, emptyState, errorState, playSource, skeletonRows, trackList } from '../components.js';

const TIME_OPTIONS = [
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
  { value: 'allTime', label: 'Всё время' },
];

export async function render(view, { genre }, { signal }) {
  const label = genreLabel(genre);
  const href = `#/genre/${encodeURIComponent(genre)}`;
  const source = { label, href };
  let tracks = [];

  view.append(
    h(
      'header',
      { class: 'page-header genre-header', style: `--hue: ${hueFromString(genre)}` },
      h('div', { class: 'page-header-inner' }, h('div', { class: 'page-header-text' }, h('p', { class: 'page-type' }, 'Жанр'), h('h1', { class: 'page-title' }, label))),
    ),
  );
  const body = h('div', { class: 'list-body' });
  view.append(
    h(
      'div',
      { class: 'page-body' },
      h('div', { class: 'toolbar' }, actionBar({ onPlay: () => playSource(tracks, source), onShuffle: () => playSource(tracks, source, { shuffle: true }), sourceHref: href, playLabel: `Слушать жанр «${label}»` }), chips(TIME_OPTIONS, 'month', load, 'Период')),
      body,
    ),
  );

  let token = 0;
  async function load(time) {
    const current = (token += 1);
    clear(body);
    body.append(skeletonRows(10));
    try {
      tracks = await api.trending({ genre, time, limit: 50 });
      if (signal.aborted || current !== token) return;
      clear(body);
      body.append(tracks.length ? trackList(tracks, { source }) : emptyState({ title: 'В этом жанре пока пусто', text: 'Попробуйте другой период.' }));
    } catch (error) {
      if (signal.aborted || current !== token) return;
      clear(body);
      body.append(errorState(error, () => load(time)));
    }
  }
  load('month');
  return { title: label };
}
