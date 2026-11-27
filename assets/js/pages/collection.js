// Коллекция Internet Archive целиком, с подгрузкой: #/collection/:scope
import { h } from '../dom.js';
import { archive, COLLECTIONS } from '../archive.js';
import { emptyState, inlineError, releaseCard, skeletonCards } from '../components.js';

const PAGE_SIZE = 48;

export async function render(view, { scope }, { signal }) {
  const collection = COLLECTIONS[scope];
  if (!collection) {
    view.append(emptyState({ title: 'Такой коллекции нет', action: h('a', { class: 'button button-primary', href: '#/' }, 'На главную') }));
    return { title: 'Коллекция не найдена' };
  }
  const grid = h('div', { class: 'card-grid', role: 'list', 'aria-label': collection.label });
  const more = h('button', { class: 'button button-ghost', type: 'button' }, 'Показать ещё');
  const status = h('div', { class: 'collection-status' });
  view.append(
    h('header', { class: 'simple-header' }, h('div', {}, h('h1', {}, collection.label), h('p', { class: 'muted' }, `${collection.note} · Internet Archive`))),
    h('div', { class: 'page-body' }, grid, status, h('div', { class: 'load-more' }, more)),
  );

  let page = 1;
  const seen = new Set();
  async function load() {
    more.disabled = true;
    status.replaceChildren(...skeletonCards(4));
    try {
      const releases = await archive.search('', { scope, rows: PAGE_SIZE, page });
      if (signal.aborted) return;
      status.replaceChildren();
      const fresh = releases.filter((release) => !seen.has(release.id) && seen.add(release.id));
      grid.append(...fresh.map((release) => releaseCard(release, { loadTracks: async (item) => (await archive.release(item.id)).tracks })));
      page += 1;
      more.hidden = releases.length < PAGE_SIZE;
    } catch (error) {
      if (signal.aborted) return;
      status.replaceChildren(inlineError(error, load));
    } finally {
      more.disabled = false;
    }
  }
  more.addEventListener('click', load);
  await load();
  return { title: collection.label };
}
