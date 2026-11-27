// S08 Свой плейлист: переименовать, удалить, убрать трек
import { h, clear, countLabel, formatTotal } from '../dom.js';
import { icon } from '../icons.js';
import { ctx } from '../context.js';
import { go } from '../router.js';
import { confirmAction, promptText, toast } from '../ui.js';
import { actionBar, cover, emptyState, playSource, trackList } from '../components.js';

export async function render(view, { id }) {
  const store = ctx.store;
  const href = `#/my/${id}`;

  if (!store.getPlaylist(id)) {
    view.append(emptyState({ iconName: 'playlist', title: 'Плейлист не найден', text: 'Возможно, его удалили или он создан в другом браузере.', action: h('a', { class: 'button button-primary', href: '#/library' }, 'В медиатеку') }));
    return { title: 'Плейлист не найден' };
  }

  const coverSlot = h('div', { class: 'page-cover-slot' });
  const title = h('h1', { class: 'page-title' });
  const meta = h('p', { class: 'page-meta' });
  const body = h('div', { class: 'page-body' });
  const header = h('header', { class: 'page-header' }, h('div', { class: 'page-header-inner' }, coverSlot, h('div', { class: 'page-header-text' }, h('p', { class: 'page-type' }, 'Мой плейлист'), title, meta)));
  view.append(header, body);

  const rename = async () => {
    const playlist = store.getPlaylist(id);
    const name = await promptText({ title: 'Переименовать плейлист', label: 'Название', value: playlist.name });
    if (name && store.renamePlaylist(id, name)) toast('Название сохранено');
  };
  const remove = async () => {
    const playlist = store.getPlaylist(id);
    const ok = await confirmAction({ title: 'Удалить плейлист?', text: `«${playlist.name}» пропадёт из медиатеки. Сами треки никуда не денутся, а лайкнутые останутся в «Любимых».`, confirmLabel: 'Удалить' });
    if (!ok) return;
    store.deletePlaylist(id);
    toast(`Плейлист «${playlist.name}» удалён`);
    go('/library');
  };

  const draw = () => {
    const playlist = store.getPlaylist(id);
    if (!playlist) return;
    const tracks = store.playlistTracks(id);
    const source = { label: playlist.name, href };
    const total = tracks.reduce((sum, track) => sum + track.duration, 0);
    header.style.setProperty('--hue', String(playlist.id.length * 37 % 360));
    coverSlot.replaceChildren(cover(tracks[0]?.artwork, { size: 'large', alt: '', seed: playlist.id, className: 'page-cover', placeholderIcon: 'playlist' }));
    title.textContent = playlist.name;
    title.classList.toggle('is-long', playlist.name.length > 28);
    meta.textContent = tracks.length ? `${countLabel(tracks.length, ['трек', 'трека', 'треков'])}, ${formatTotal(total)}` : 'Пока пусто';
    document.title = `${playlist.name} · Arisong`;
    clear(body);
    body.append(
      actionBar({
        onPlay: tracks.length ? () => playSource(store.playlistTracks(id), source) : null,
        onShuffle: tracks.length ? () => playSource(store.playlistTracks(id), source, { shuffle: true }) : null,
        sourceHref: href,
        playLabel: `Слушать «${playlist.name}»`,
        extra: [
          h('button', { class: 'icon-button icon-button-lg', type: 'button', 'aria-label': 'Переименовать плейлист', title: 'Переименовать', html: icon('pencilSimple', { size: 24 }), onclick: rename }),
          h('button', { class: 'icon-button icon-button-lg', type: 'button', 'aria-label': 'Удалить плейлист', title: 'Удалить', html: icon('trash', { size: 24 }), onclick: remove }),
        ],
      }),
      tracks.length
        ? trackList(tracks, { source, onRemove: (track) => { store.removeFromPlaylist(id, track.id); toast('Трек убран из плейлиста'); }, removeLabel: 'Убрать из этого плейлиста' })
        : emptyState({
            iconName: 'playlist',
            title: 'Плейлист пока пуст',
            text: 'Найдите трек и выберите в его меню «Добавить в плейлист».',
            action: h('a', { class: 'button button-primary', href: '#/search' }, 'Найти музыку'),
          }),
    );
  };
  draw();
  const off = store.on('playlists', draw);
  return { title: store.getPlaylist(id).name, cleanup: off };
}
