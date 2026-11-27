// S06 Медиатека: любимое, недавнее, свои плейлисты
import { h, clear, countLabel } from '../dom.js';
import { icon } from '../icons.js';
import { ctx } from '../context.js';
import { go } from '../router.js';
import { promptText, toast } from '../ui.js';
import { cover, playSource } from '../components.js';

export async function createPlaylistFlow() {
  const store = ctx.store;
  const name = await promptText({ title: 'Новый плейлист', label: 'Название', value: `Мой плейлист № ${store.playlists().length + 1}`, submitLabel: 'Создать' });
  if (!name) return;
  const playlist = store.createPlaylist(name);
  toast(`Создан плейлист «${playlist.name}»`);
  go(`/my/${playlist.id}`);
}

function libraryItem({ title, subtitle, href, artwork, seed, special, onPlay }) {
  const playButton = h('button', { class: 'play-round library-play', type: 'button', 'aria-label': `Слушать «${title}»`, dataset: { sourceHref: href }, html: icon('playFill', { size: 20 }), onclick: onPlay });
  const isPhone = window.matchMedia('(max-width: 767px)').matches;
  return h(
    'li',
    { class: 'library-item' },
    h(
      'div',
      { class: 'library-cover' },
      special ? h('div', { class: `cover cover-${special}`, html: icon(special === 'liked' ? 'heartFill' : 'clock', { size: 26 }) }) : cover(artwork, { size: 'large', alt: '', seed, placeholderIcon: 'playlist' }),
      isPhone ? null : playButton,
    ),
    h('div', { class: 'library-item-text' }, h('a', { class: 'library-link ellipsis', href }, title), h('p', { class: 'library-sub ellipsis' }, subtitle)),
    isPhone ? playButton : null,
  );
}

export async function render(view) {
  const store = ctx.store;
  const list = h('ul', { class: 'library-grid', 'aria-label': 'Медиатека' });

  const draw = () => {
    clear(list);
    const liked = store.likedTracks();
    const recent = store.recentTracks();
    list.append(
      libraryItem({ title: 'Любимые треки', subtitle: `Плейлист · ${countLabel(liked.length, ['трек', 'трека', 'треков'])}`, href: '#/liked', special: 'liked', onPlay: () => playSource(store.likedTracks(), { label: 'Любимые треки', href: '#/liked' }) }),
      libraryItem({ title: 'Недавно слушали', subtitle: `История · ${countLabel(recent.length, ['трек', 'трека', 'треков'])}`, href: '#/recent', special: 'recent', onPlay: () => playSource(store.recentTracks(), { label: 'Недавно слушали', href: '#/recent' }) }),
    );
    for (const playlist of store.playlists()) {
      const tracks = store.playlistTracks(playlist.id);
      const href = `#/my/${playlist.id}`;
      list.append(
        libraryItem({
          title: playlist.name,
          subtitle: `Мой плейлист · ${countLabel(tracks.length, ['трек', 'трека', 'треков'])}`,
          href,
          artwork: tracks[0]?.artwork,
          seed: playlist.id,
          onPlay: () => playSource(store.playlistTracks(playlist.id), { label: playlist.name, href }),
        }),
      );
    }
  };
  draw();

  view.append(
    h(
      'header',
      { class: 'simple-header' },
      h('h1', {}, 'Медиатека'),
      h('button', { class: 'button button-primary', type: 'button', onclick: createPlaylistFlow }, h('span', { html: icon('plus', { size: 18 }) }), 'Создать плейлист'),
    ),
    h('div', { class: 'page-body' }, list, store.playlists().length ? null : h('p', { class: 'hint' }, 'Соберите свой плейлист: нажмите «Создать плейлист» или выберите «Добавить в плейлист» в меню любого трека.')),
  );

  const offPlaylists = store.on('playlists', draw);
  const offLikes = store.on('likes', draw);
  const offRecent = store.on('recent', draw);
  return {
    title: 'Медиатека',
    cleanup: () => {
      offPlaylists();
      offLikes();
      offRecent();
    },
  };
}
