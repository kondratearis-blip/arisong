# Data Model: Музыкальный плеер Kuu

## Нормализованные сущности (из API Audius, в памяти)

### Track
| Поле | Тип | Откуда | Примечание |
|------|-----|--------|------------|
| id | string | `id` | короткий хеш Audius (`GEG9ZWx`) |
| title | string | `title` | |
| artistId | string | `user.id` | |
| artistName | string | `user.name` | |
| artistHandle | string | `user.handle` | |
| artwork | {small, large, mirrors[]} | `artwork['150x150']`, `['480x480']`, `.mirrors` | может быть пустым → заглушка |
| duration | number (сек) | `duration` | |
| genre | string | `genre` | |
| plays | number | `play_count` | |
| likes | number | `favorite_count` | |
| permalink | string | `permalink` | ссылка `https://audius.co` + permalink |

Правило: в приложение попадает только трек с `is_streamable === true`,
`is_stream_gated !== true` и `is_delete !== true`.

### Artist
id, name, handle, avatar (`profile_picture['480x480']`), cover (`cover_photo['2000x']`),
bio, followers (`follower_count`), trackCount (`track_count`), verified (`is_verified`).

### RemotePlaylist
id, name (`playlist_name`), ownerId, ownerName (`user.name`), artwork, description,
isAlbum (`is_album`), trackCount (`track_count`), plays (`total_play_count`).

## Локальные сущности (localStorage, схема v1)

| Ключ | Структура | Ограничения |
|------|-----------|-------------|
| `kuu:v` | `1` | версия схемы |
| `kuu:likes` | `[{id, at}]` | новые сверху, без дублей |
| `kuu:playlists` | `[{id, name, createdAt, updatedAt, trackIds: []}]` | имя 1–60 символов, без дублей треков |
| `kuu:recent` | `[{id, at}]` | максимум 50, повтор поднимает трек наверх |
| `kuu:tracks` | `{[id]: Track}` | кеш метаданных для медиатеки, максимум 500, вытесняются те, на кого нет ссылок |
| `kuu:settings` | `{volume: 0..1, muted, shuffle, repeat: 'off'|'all'|'one'}` | |
| `kuu:queue` | `{items: [id], index, sourceLabel, sourceHref}` | восстанавливается без автозапуска |

## Очередь (queue.js)

Состояние: `original[]` (порядок источника), `order[]` (текущий порядок, при «перемешать»
перемешан, текущий трек первый), `index`, `upNext[]` («играть следующим» и «в очередь»),
`repeat`, `shuffle`.

Переходы:
- `next()`: если `repeat === 'one'` при автоокончании → тот же трек; иначе сначала `upNext`,
  затем `order[index + 1]`; в конце: `repeat === 'all'` → к началу, иначе `null`.
- `prev()`: если играет больше 3 с → перемотать в начало (решает плеер); иначе `order[index - 1]`.
- `setShuffle(on)`: перемешать хвост и сохранить текущий трек; выключение возвращает исходный
  порядок, текущий трек остаётся текущим.
- `playNext(track)`: в начало `upNext`; `addToQueue(track)`: в конец `upNext`.
- `remove(i)`: убрать из «Далее».
