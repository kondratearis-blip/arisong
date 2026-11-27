// Релиз Internet Archive: #/ia/:id
import { h, countLabel, formatTotal } from '../dom.js';
import { icon } from '../icons.js';
import { archive } from '../archive.js';
import { isShortOnly } from '../filters.js';
import { actionBar, emptyState, licenseBadge, pageHeader, playSource, skeletonPage, trackList } from '../components.js';

export async function render(view, { id }, { signal }) {
  const loading = skeletonPage();
  view.append(loading);
  const release = await archive.release(id);
  if (signal.aborted) return {};
  loading.remove();

  const href = release.href;
  const source = { label: release.title, href };
  const total = release.tracks.reduce((sum, track) => sum + track.duration, 0);
  const hidden = release.totalFiles - release.tracks.length;

  view.append(
    pageHeader({
      type: release.live ? 'Запись концерта · Internet Archive' : 'Релиз · Internet Archive',
      title: release.title,
      meta: [
        h('a', { class: 'meta-strong', href: `#/search/${encodeURIComponent(release.creator)}` }, release.creator),
        release.year ? ` · ${release.year}` : '',
        release.tracks.length ? ` · ${countLabel(release.tracks.length, ['песня', 'песни', 'песен'])}, ${formatTotal(total)}` : '',
      ],
      artwork: release.cover,
      seed: release.id,
    }),
  );

  const extra = [];
  if (release.zipUrl) {
    extra.push(h('a', { class: 'button button-ghost', href: release.zipUrl, target: '_blank', rel: 'noopener', download: true }, h('span', { html: icon('downloadSimple', { size: 18 }) }), 'Скачать альбом'));
  }
  extra.push(h('a', { class: 'icon-button icon-button-lg', href: release.permalink, target: '_blank', rel: 'noopener', 'aria-label': 'Открыть в Internet Archive', title: 'Открыть в Internet Archive', html: icon('arrowSquareOut', { size: 24 }) }));

  const body = h('div', { class: 'page-body' });
  body.append(
    actionBar({
      onPlay: release.tracks.length ? () => playSource(release.tracks, source) : null,
      onShuffle: release.tracks.length ? () => playSource(release.tracks, source, { shuffle: true }) : null,
      sourceHref: href,
      playLabel: `Слушать «${release.title}»`,
      extra,
    }),
    release.license ? h('p', { class: 'license-line' }, 'Лицензия: ', licenseBadge(release.license), '. Слушать и скачивать можно бесплатно, условия использования по ссылке.') : null,
    hidden > 0 && isShortOnly() ? h('p', { class: 'hint hint-top' }, `Скрыто ${countLabel(hidden, ['песня', 'песни', 'песен'])} длиннее 5 минут. Показать их можно в «Настройках».`) : null,
    release.description ? h('p', { class: 'page-description' }, release.description) : null,
    release.tracks.length
      ? trackList(release.tracks, { source, showPlays: false })
      : emptyState({ title: 'Песен для прослушивания нет', text: release.totalFiles ? 'Все песни длиннее 5 минут. Лимит выключается в «Настройках».' : 'В этом релизе нет MP3-файлов.' }),
  );
  view.append(body);
  return { title: release.title };
}
