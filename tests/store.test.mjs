// Тесты медиатеки: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, memoryStorage } from '../assets/js/store.js';

const track = (id) => ({ id, title: `Трек ${id}`, artistName: 'Артист' });

test('лайк добавляет трек наверх «Любимых», повторный снимает', () => {
  const store = createStore();
  assert.equal(store.toggleLike(track('a')), true);
  store.toggleLike(track('b'));
  assert.deepEqual(store.likedTracks().map((t) => t.id), ['b', 'a']);
  assert.equal(store.toggleLike(track('a')), false);
  assert.equal(store.isLiked('a'), false);
});

test('данные переживают «перезагрузку» с тем же хранилищем', () => {
  const storage = memoryStorage();
  const first = createStore({ storage });
  first.toggleLike(track('a'));
  const playlist = first.createPlaylist('Вечер');
  first.addToPlaylist(playlist.id, track('b'));
  first.updateSettings({ volume: 0.3, repeat: 'one' });

  const second = createStore({ storage });
  assert.equal(second.isLiked('a'), true);
  assert.equal(second.getPlaylist(playlist.id).name, 'Вечер');
  assert.deepEqual(second.playlistTracks(playlist.id).map((t) => t.id), ['b']);
  assert.equal(second.settings().volume, 0.3);
  assert.equal(second.settings().repeat, 'one');
});

test('плейлист: без дублей, переименование, удаление трека и плейлиста', () => {
  const store = createStore();
  const playlist = store.createPlaylist('  Дорога  ');
  assert.equal(playlist.name, 'Дорога', 'пробелы по краям убираются');
  assert.equal(store.addToPlaylist(playlist.id, track('a')), 'added');
  assert.equal(store.addToPlaylist(playlist.id, track('a')), 'exists');
  assert.equal(store.renamePlaylist(playlist.id, ''), false, 'пустое имя не принимается');
  assert.equal(store.renamePlaylist(playlist.id, 'Трасса'), true);
  store.removeFromPlaylist(playlist.id, 'a');
  assert.deepEqual(store.playlistTracks(playlist.id), []);
  store.deletePlaylist(playlist.id);
  assert.equal(store.getPlaylist(playlist.id), null);
});

test('пустое имя нового плейлиста заменяется на номер, длинное обрезается до 60', () => {
  const store = createStore();
  assert.equal(store.createPlaylist('').name, 'Мой плейлист № 1');
  assert.equal(store.createPlaylist('я'.repeat(80)).name.length, 60);
});

test('история: без повторов, свежие сверху, не больше 50', () => {
  const store = createStore();
  for (let i = 0; i < 55; i += 1) store.addRecent(track(`t${i}`));
  store.addRecent(track('t10'));
  const recent = store.recentTracks();
  assert.equal(recent.length, 50);
  assert.equal(recent[0].id, 't10');
  assert.equal(recent.filter((t) => t.id === 't10').length, 1);
});

test('события сообщают об изменениях', () => {
  const store = createStore();
  const events = [];
  store.on('*', (event) => events.push(event));
  store.toggleLike(track('a'));
  store.createPlaylist('X');
  store.addRecent(track('b'));
  assert.deepEqual(events, ['likes', 'playlists', 'recent']);
});

test('битые данные в хранилище не ломают запуск', () => {
  const storage = memoryStorage();
  storage.setItem('arisong:likes', '{не json');
  const store = createStore({ storage });
  assert.deepEqual(store.likedTracks(), []);
});

test('очередь сохраняется и восстанавливается', () => {
  const storage = memoryStorage();
  const store = createStore({ storage });
  const list = [track('a'), track('b'), track('c')];
  store.saveQueue({ original: list, order: [0, 1, 2], index: 1, upNext: [track('z')], current: list[1], source: { label: 'Тест', href: '#/' } });
  const restored = createStore({ storage }).loadQueue();
  assert.equal(restored.current.id, 'b');
  assert.deepEqual(restored.original.map((t) => t.id), ['a', 'b', 'c']);
  assert.equal(restored.index, 1);
  assert.deepEqual(restored.upNext.map((t) => t.id), ['z']);
});
