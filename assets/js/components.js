// Повторяющиеся части интерфейса: обложки, строки треков, карточки, полки, шапки, состояния
import { h, clear, formatTime, formatCount, hueFromString } from './dom.js';
import { icon } from './icons.js';
import { ctx } from './context.js';
import { openMenu, openDialog, promptText, toast } from './ui.js';
import { go } from './router.js';
import { api } from './api.js';

// Обложка с запасными зеркалами Audius и своей заглушкой

export function cover(artwork, { size = 'small', alt = '', round = false, seed = '', className = '', placeholderIcon = 'musicNotes' } = {}) {
  const wrapper = h('div', {
    class: `cover${round ? ' cover-round' : ''}${className ? ` ${className}` : ''}`,
    style: `--hue: ${hueFromString(seed || alt)}`,
  });
  const showPlaceholder = () => {
    clear(wrapper);
    wrapper.classList.add('cover-empty');
    wrapper.innerHTML = icon(placeholderIcon, { size: 28 });
  };
  const src = artwork?.[size] || artwork?.large || artwork?.small;
  if (!src) {
    showPlaceholder();
    return wrapper;
  }
  const mirrors = [...(artwork.mirrors || [])];
  const fallbacks = [...(artwork.fallbacks || [])];
  const image = h('img', { src, alt, loading: 'lazy', decoding: 'async', draggable: 'false' });
  image.addEventListener('error', () => {
    // Сначала запасные адреса (кадры YouTube), потом зеркала Audius
    const fallback = fallbacks.shift();
    if (fallback) {
      image.src = fallback;
      return;
    }
    const next = mirrors.shift();
    if (!next) {
      showPlaceholder();
      return;
    }
    try {
      const url = new URL(image.src);
      image.src = next.replace(/\/$/, '') + url.pathname;
    } catch {
      showPlaceholder();
    }
  });
  wrapper.append(image);
  return wrapper;
}

// Кнопка «Нравится»: синхронизируется глобально через data-like-id (см. main.js)

export function likeButton(track, { size = 20, className = '' } = {}) {
  const button = h('button', {
    class: `like-button${className ? ` ${className}` : ''}`,
    type: 'button',
    dataset: { likeId: track.id },
    onclick: (event) => {
      event.stopPropagation();
      const liked = ctx.store.toggleLike(track);
      toast(liked ? 'Добавлено в «Любимые треки»' : 'Убрано из «Любимых треков»');
    },
  });
  updateLikeButton(button, ctx.store.isLiked(track.id), size);
  return button;
}

export function updateLikeButton(button, liked, size = Number(button.dataset.size) || 20) {
  button.dataset.size = size;
  button.setAttribute('aria-pressed', String(liked));
  button.setAttribute('aria-label', liked ? 'Убрать из любимых' : 'Добавить в любимые');
  button.innerHTML = icon(liked ? 'heartFill' : 'heart', { size });
}

// Добавление в свой плейлист

export async function addToPlaylistDialog(track) {
  const store = ctx.store;
  const playlists = store.playlists();
  const list = h('ul', { class: 'pick-list' });
  let choose = () => {};

  list.append(
    h(
      'li',
      {},
      h('button', { class: 'pick-item', type: 'button', onclick: () => choose('new') }, h('span', { class: 'pick-icon', html: icon('plus', { size: 22 }) }), h('span', {}, 'Новый плейлист')),
    ),
  );
  for (const playlist of playlists) {
    const has = playlist.trackIds.includes(track.id);
    list.append(
      h(
        'li',
        {},
        h(
          'button',
          { class: 'pick-item', type: 'button', onclick: () => choose(playlist.id) },
          cover(store.playlistTracks(playlist.id)[0]?.artwork, { seed: playlist.id, alt: '' }),
          h('span', { class: 'pick-text' }, h('span', { class: 'ellipsis' }, playlist.name), h('span', { class: 'muted pick-sub' }, has ? 'Уже есть в плейлисте' : `${playlist.trackIds.length} тр.`)),
        ),
      ),
    );
  }
  const result = await openDialog({
    title: 'Добавить в плейлист',
    content: h('div', {}, h('p', { class: 'dialog-text ellipsis' }, `${track.title} · ${track.artistName}`), list),
    actions: [{ label: 'Отмена', value: null }],
    setup: (finish) => {
      choose = finish;
    },
  });
  if (!result) return;
  if (result === 'new') {
    const name = await promptText({ title: 'Новый плейлист', label: 'Название', value: `Мой плейлист № ${playlists.length + 1}`, submitLabel: 'Создать' });
    if (!name) return;
    const playlist = store.createPlaylist(name, [track]);
    toast(`Создан плейлист «${playlist.name}»`, { actionLabel: 'Открыть', onAction: () => go(`/my/${playlist.id}`) });
    return;
  }
  const status = store.addToPlaylist(result, track);
  const playlist = store.getPlaylist(result);
  if (status === 'exists') toast(`Уже в плейлисте «${playlist.name}»`);
  else if (status === 'added') toast(`Добавлено в «${playlist.name}»`, { actionLabel: 'Открыть', onAction: () => go(`/my/${playlist.id}`) });
}

export async function copyText(text, message = 'Ссылка скопирована') {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
  } catch {
    toast('Не удалось скопировать. Ссылка: ' + text, { duration: 7000 });
  }
}

const SOURCE_NAMES = { audius: 'Audius', archive: 'Internet Archive', jamendo: 'Jamendo', youtube: 'YouTube', deezer: 'Deezer' };
export const sourceName = (track) => SOURCE_NAMES[track.source || 'audius'] || 'источнике';

// Куда ведёт имя артиста: своя страница источника, иначе поиск по имени
export function artistHrefOf(track) {
  if (track.artistHref) return track.artistHref;
  if (track.artistId) return `#/artist/${encodeURIComponent(track.artistId)}`;
  return `#/search/${encodeURIComponent(track.artistName)}`;
}

function trackMenuItems(track, { onRemove, removeLabel } = {}) {
  const player = ctx.player;
  const ownPage = Boolean(track.artistId || (track.artistHref && !track.artistHref.startsWith('#/search/')));
  return [
    { label: 'Играть следующим', icon: 'listPlus', onSelect: () => { player.playNext(track); toast('Сыграет следующим'); } },
    { label: 'Добавить в очередь', icon: 'queue', onSelect: () => { player.addToQueue(track); toast('Добавлено в очередь'); } },
    { label: 'Добавить в плейлист', icon: 'plus', onSelect: () => addToPlaylistDialog(track) },
    // Скачивание — только если лицензия или автор разрешает (конституция v2.0.0)
    track.downloadUrl ? { label: 'Скачать', icon: 'downloadSimple', href: track.downloadUrl, external: true, download: true } : null,
    onRemove ? { label: removeLabel || 'Убрать из плейлиста', icon: 'trash', danger: true, onSelect: onRemove } : null,
    'separator',
    { label: ownPage ? 'Перейти к артисту' : 'Найти песни артиста', icon: ownPage ? 'user' : 'magnifyingGlass', href: artistHrefOf(track) },
    track.license?.url ? { label: `Лицензия: ${track.license.label}`, icon: 'globeSimple', href: track.license.url, external: true } : null,
    { label: `Открыть на ${sourceName(track)}`, icon: 'arrowSquareOut', href: track.permalink, external: true },
    { label: 'Скопировать ссылку', icon: 'link', onSelect: () => copyText(track.permalink) },
  ].filter(Boolean);
}

export function openTrackMenu(anchor, track, options) {
  openMenu(anchor, trackMenuItems(track, options), { title: `${track.title} · ${track.artistName}` });
}

// Запуск списка: если трек уже играет, кнопка ставит паузу

export function playFrom(list, index, source) {
  const player = ctx.player;
  const track = list[index];
  if (player.current()?.id === track.id && player.source()?.href === source?.href) {
    player.toggle();
    return;
  }
  player.playList(list, index, { source });
}

// Большая кнопка страницы: тот же источник уже играет → пауза/продолжить, иначе запуск с начала
export function playSource(tracks, source, { shuffle = false } = {}) {
  const player = ctx.player;
  if (!tracks.length) {
    toast('Здесь пока нечего слушать');
    return;
  }
  if (!shuffle && player.current() && player.source()?.href === source.href) {
    player.toggle();
    return;
  }
  player.playList(tracks, shuffle ? null : 0, { source, shuffle });
}

// Строка трека

export function trackRow(track, index, { list, source, numbered = true, showCover = true, showPlays = true, onRemove, removeLabel } = {}) {
  const tracks = list || [track];
  const position = list ? index : 0;
  const play = () => playFrom(tracks, position, source);

  const row = h(
    'li',
    { class: 'track-row', dataset: { trackId: track.id } },
    h(
      'div',
      { class: 'track-index' },
      numbered ? h('span', { class: 'track-number' }, String(index + 1)) : null,
      h('span', { class: 'equalizer', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
      h('button', { class: 'track-play', type: 'button', 'aria-label': `Слушать «${track.title}»`, dataset: { title: track.title }, html: icon('playFill', { size: 18 }), onclick: play }),
    ),
    h(
      'div',
      { class: 'track-main' },
      showCover ? cover(track.artwork, { alt: '', seed: track.id, className: 'track-cover' }) : null,
      h(
        'div',
        { class: 'track-text' },
        h('button', { class: 'track-title ellipsis', type: 'button', onclick: play }, track.title),
        h(
          'a',
          {
            class: 'track-artist ellipsis',
            href: artistHrefOf(track),
          },
          track.downloadUrl ? h('span', { class: 'source-badge', title: 'Можно скачать: меню трека → «Скачать»', html: icon('downloadSimple', { size: 11 }) }) : null,
          track.artistName,
        ),
      ),
    ),
    showPlays ? h('span', { class: 'track-plays muted', title: 'Прослушиваний на Audius' }, track.plays ? formatCount(track.plays) : '') : null,
    likeButton(track, { className: 'track-like' }),
    h('span', { class: 'track-duration muted' }, track.duration ? formatTime(track.duration) : ''),
    h('button', {
      class: 'icon-button track-more',
      type: 'button',
      'aria-haspopup': 'menu',
      'aria-label': `Ещё действия: ${track.title}`,
      html: icon('dotsThree', { size: 22 }),
      onclick: (event) => {
        event.stopPropagation();
        openTrackMenu(event.currentTarget, track, { onRemove, removeLabel });
      },
    }),
  );
  // Нажатие по пустому месту строки тоже запускает трек
  row.addEventListener('click', (event) => {
    if (event.target.closest('button, a')) return;
    play();
  });
  row.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    openTrackMenu({ x: event.clientX, y: event.clientY }, track, { onRemove, removeLabel });
  });
  return row;
}

export function trackList(tracks, { source, numbered = true, showPlays = true, header = true, onRemove, removeLabel, label = 'Треки' } = {}) {
  const list = h('ol', { class: 'track-list', 'aria-label': label });
  tracks.forEach((track, i) =>
    list.append(trackRow(track, i, { list: tracks, source, numbered, showPlays, onRemove: onRemove ? () => onRemove(track) : null, removeLabel })),
  );
  return h(
    'div',
    { class: `track-table${showPlays ? '' : ' no-plays'}` },
    header
      ? h(
          'div',
          { class: 'track-head', 'aria-hidden': 'true' },
          h('span', {}, '#'),
          h('span', {}, 'Название'),
          showPlays ? h('span', { class: 'track-plays' }, 'Прослушивания') : null,
          h('span', {}),
          h('span', { class: 'track-duration', html: icon('clock', { size: 16 }) }),
          h('span', {}),
        )
      : null,
    list,
  );
}

// Карточки

export function card({ title, subtitle, artwork, href, round = false, seed, onPlay, playLabel, trackId, sourceHref }) {
  const playButton = onPlay
    ? h('button', {
        class: 'card-play play-round',
        type: 'button',
        'aria-label': playLabel || `Слушать «${title}»`,
        html: icon('playFill', { size: 22 }),
        dataset: sourceHref ? { sourceHref } : {},
        onclick: (event) => {
          event.stopPropagation();
          event.preventDefault();
          onPlay();
        },
      })
    : null;
  const titleNode = href
    ? h('a', { class: 'card-link', href }, title)
    : h('button', { class: 'card-link', type: 'button', onclick: onPlay }, title);
  return h(
    'article',
    { class: `card${round ? ' card-round' : ''}`, role: 'listitem', dataset: trackId ? { trackId } : {} },
    h('div', { class: 'card-cover' }, cover(artwork, { size: 'large', alt: '', round, seed: seed || title, placeholderIcon: round ? 'user' : 'musicNotes' }), playButton),
    h('h3', { class: 'card-title ellipsis' }, titleNode),
    subtitle ? h('p', { class: 'card-sub' }, subtitle) : null,
  );
}

export function trackCard(track, index, list, source) {
  return card({
    title: track.title,
    subtitle: track.artistName,
    artwork: track.artwork,
    seed: track.id,
    trackId: track.id,
    onPlay: () => playFrom(list, index, source),
  });
}

export function playlistCard(playlist) {
  const href = `#/playlist/${encodeURIComponent(playlist.id)}`;
  return card({
    title: playlist.name,
    subtitle: playlist.ownerName ? `${playlist.isAlbum ? 'Альбом' : 'Плейлист'} · ${playlist.ownerName}` : playlist.isAlbum ? 'Альбом' : 'Плейлист',
    artwork: playlist.artwork,
    href,
    seed: playlist.id,
    sourceHref: href,
    onPlay: async () => {
      const source = { label: playlist.name, href };
      if (ctx.player.current() && ctx.player.source()?.href === href) {
        ctx.player.toggle();
        return;
      }
      try {
        playSource(await api.playlistTracks(playlist.id), source);
      } catch (error) {
        toast(error.message);
      }
    },
  });
}

export function artistCard(artist) {
  return card({
    title: artist.name,
    subtitle: 'Артист',
    artwork: artist.avatar,
    href: `#/artist/${encodeURIComponent(artist.id)}`,
    round: true,
    seed: artist.id,
  });
}

// Полка: заголовок + горизонтальный ряд карточек

export function shelf({ title, href, moreLabel = 'Показать все', id }) {
  const row = h('div', { class: 'shelf-row', role: 'list' });
  const scrollBy = (direction) => row.scrollBy({ left: direction * row.clientWidth * 0.85, behavior: 'smooth' });
  const headingId = id || `shelf-${Math.random().toString(36).slice(2, 8)}`;
  const section = h(
    'section',
    { class: 'shelf', 'aria-labelledby': headingId },
    h(
      'div',
      { class: 'shelf-head' },
      h('h2', { id: headingId }, href ? h('a', { href }, title) : title),
      h(
        'div',
        { class: 'shelf-tools' },
        href ? h('a', { class: 'shelf-more', href }, moreLabel) : null,
        h('button', { class: 'icon-button shelf-arrow', type: 'button', 'aria-label': `Прокрутить «${title}» назад`, html: icon('caretLeft', { size: 18 }), onclick: () => scrollBy(-1) }),
        h('button', { class: 'icon-button shelf-arrow', type: 'button', 'aria-label': `Прокрутить «${title}» вперёд`, html: icon('caretRight', { size: 18 }), onclick: () => scrollBy(1) }),
      ),
    ),
    row,
  );
  return { section, row };
}

// Полка, которая сама грузит данные: скелетон → карточки, ошибка → «Повторить», пусто → полка исчезает
export function asyncShelf(options, load, signal) {
  const { section, row } = shelf(options);
  const fill = async () => {
    clear(row);
    row.append(...skeletonCards(6));
    try {
      const items = await load();
      if (signal?.aborted) return;
      clear(row);
      if (!items.length) {
        section.remove();
        return;
      }
      row.append(...items);
    } catch (error) {
      if (signal?.aborted) return;
      clear(row);
      row.append(inlineError(error, fill));
    }
  };
  fill();
  return section;
}

// Шапка страницы

export function pageHeader({ type, title, meta = [], artwork, round = false, seed, backdrop, placeholderIcon }) {
  const hue = hueFromString(seed || title);
  return h(
    'header',
    { class: `page-header${backdrop ? ' has-backdrop' : ''}`, style: `--hue: ${hue}` },
    backdrop ? h('div', { class: 'page-backdrop', style: `background-image: url("${backdrop}")` }) : null,
    h(
      'div',
      { class: 'page-header-inner' },
      artwork !== undefined ? cover(artwork, { size: 'large', alt: '', round, seed: seed || title, className: 'page-cover', placeholderIcon }) : null,
      h(
        'div',
        { class: 'page-header-text' },
        type ? h('p', { class: 'page-type' }, type) : null,
        h('h1', { class: `page-title${title.length > 28 ? ' is-long' : ''}` }, title),
        meta.length ? h('p', { class: 'page-meta' }, ...meta) : null,
      ),
    ),
  );
}

// Панель действий: большая «Слушать», «Перемешать», дополнительные кнопки
export function actionBar({ onPlay, onShuffle, sourceHref, playLabel = 'Слушать', extra = [] }) {
  return h(
    'div',
    { class: 'action-bar' },
    onPlay
      ? h('button', {
          class: 'play-round play-big',
          type: 'button',
          'aria-label': playLabel,
          dataset: sourceHref ? { sourceHref } : {},
          html: icon('playFill', { size: 26 }),
          onclick: onPlay,
        })
      : null,
    onShuffle
      ? h('button', { class: 'icon-button icon-button-lg', type: 'button', 'aria-label': 'Перемешать и слушать', title: 'Перемешать', html: icon('shuffle', { size: 28 }), onclick: onShuffle })
      : null,
    ...extra,
  );
}

// Состояния

export function skeletonRows(count = 8) {
  return h(
    'div',
    { class: 'skeleton-list', 'aria-hidden': 'true' },
    Array.from({ length: count }, () => h('div', { class: 'skeleton-row' }, h('span', { class: 'skeleton skeleton-cover' }), h('span', { class: 'skeleton-lines' }, h('span', { class: 'skeleton skeleton-line' }), h('span', { class: 'skeleton skeleton-line short' })))),
  );
}

export function skeletonCards(count = 6) {
  return Array.from({ length: count }, () =>
    h('div', { class: 'card card-skeleton', 'aria-hidden': 'true' }, h('span', { class: 'skeleton skeleton-square' }), h('span', { class: 'skeleton skeleton-line' }), h('span', { class: 'skeleton skeleton-line short' })),
  );
}

export function skeletonPage() {
  return h(
    'div',
    { class: 'skeleton-page', 'aria-busy': 'true', 'aria-label': 'Загрузка' },
    h('div', { class: 'skeleton-header' }, h('span', { class: 'skeleton skeleton-hero' }), h('span', { class: 'skeleton-lines' }, h('span', { class: 'skeleton skeleton-line' }), h('span', { class: 'skeleton skeleton-title' }), h('span', { class: 'skeleton skeleton-line short' }))),
    skeletonRows(8),
  );
}

export function errorState(error, onRetry) {
  return h(
    'div',
    { class: 'state state-error', role: 'alert' },
    h('span', { class: 'state-icon', html: icon('warning', { size: 36 }) }),
    h('h2', { class: 'state-title' }, 'Что-то пошло не так'),
    h('p', { class: 'state-text' }, error?.message || 'Не удалось загрузить данные.'),
    onRetry ? h('button', { class: 'button button-primary', type: 'button', onclick: onRetry }, 'Повторить') : null,
  );
}

export function inlineError(error, onRetry) {
  return h(
    'div',
    { class: 'inline-error', role: 'alert' },
    h('span', { html: icon('warning', { size: 20 }) }),
    h('span', {}, error?.message || 'Не удалось загрузить.'),
    onRetry ? h('button', { class: 'button button-ghost button-sm', type: 'button', onclick: onRetry }, 'Повторить') : null,
  );
}

export function emptyState({ iconName = 'musicNotes', title, text, action }) {
  return h(
    'div',
    { class: 'state' },
    h('span', { class: 'state-icon', html: icon(iconName, { size: 36 }) }),
    h('h2', { class: 'state-title' }, title),
    text ? h('p', { class: 'state-text' }, text) : null,
    action || null,
  );
}

export function chips(options, active, onSelect, label) {
  const group = h('div', { class: 'chips', role: 'group', 'aria-label': label });
  for (const option of options) {
    group.append(
      h(
        'button',
        {
          class: 'chip',
          type: 'button',
          'aria-pressed': String(option.value === active),
          onclick: (event) => {
            group.querySelectorAll('.chip').forEach((chip) => chip.setAttribute('aria-pressed', 'false'));
            event.currentTarget.setAttribute('aria-pressed', 'true');
            onSelect(option.value);
          },
        },
        option.label,
      ),
    );
  }
  return group;
}

export function sectionTitle(text, extra) {
  return h('div', { class: 'section-head' }, h('h2', {}, text), extra || null);
}

// Обложка чарта: своя плитка с названием (без логотипов YouTube)
export function chartArt(chart, { className = '' } = {}) {
  return h(
    'div',
    { class: `cover chart-art${className ? ` ${className}` : ''}`, style: `--hue: ${chart.hue}` },
    h('span', { class: 'chart-art-title' }, chart.title),
  );
}

export function chartCard(chart, { href = `#/chart/${chart.key}`, onPlay } = {}) {
  return h(
    'article',
    { class: 'card chart-card', role: 'listitem' },
    h(
      'div',
      { class: 'card-cover' },
      chartArt(chart),
      onPlay
        ? h('button', {
            class: 'card-play play-round',
            type: 'button',
            'aria-label': `Слушать «${chart.title}»`,
            dataset: { sourceHref: href },
            html: icon('playFill', { size: 22 }),
            onclick: (event) => {
              event.stopPropagation();
              onPlay();
            },
          })
        : null,
    ),
    h('h3', { class: 'card-title ellipsis' }, h('a', { class: 'card-link', href }, chart.title)),
    h('p', { class: 'card-sub' }, chart.note),
  );
}

// Свободные источники: релиз Internet Archive, альбом и артист Jamendo

export function licenseBadge(license) {
  if (!license) return null;
  return license.url
    ? h('a', { class: 'license-badge', href: license.url, target: '_blank', rel: 'noopener', title: 'Условия лицензии' }, license.label)
    : h('span', { class: 'license-badge' }, license.label);
}

export function releaseCard(release, { loadTracks } = {}) {
  return card({
    title: release.title,
    subtitle: [release.creator, release.year].filter(Boolean).join(' · '),
    artwork: release.cover,
    href: release.href,
    seed: release.id,
    sourceHref: release.href,
    playLabel: `Слушать «${release.title}»`,
    onPlay: async () => {
      if (ctx.player.current() && ctx.player.source()?.href === release.href) {
        ctx.player.toggle();
        return;
      }
      try {
        playSource(await loadTracks(release), { label: release.title, href: release.href });
      } catch (error) {
        toast(error.message);
      }
    },
  });
}

export function personCard({ name, picture, href, subtitle = 'Артист' }) {
  return card({ title: name, subtitle, artwork: picture, href, round: true, seed: href });
}
