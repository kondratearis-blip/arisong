# Research: Музыкальный плеер Kuu

Дата проверки: 2026-10-13.

## 1. Источник музыки

- **Decision**: открытый REST API Audius `https://api.audius.co/v1`, параметр `app_name=KUU_MUSIC`.
- **Rationale**: бесплатно, без ключа и регистрации, полные треки, CORS `*`. Проверено curl:
  `/tracks/trending` (параметры `genre`, `time=week|month|allTime`), `/tracks/trending/underground`,
  `/tracks/search`, `/users/search`, `/playlists/search`, `/playlists/trending`, `/users/{id}`,
  `/users/{id}/tracks`, `/users/{id}/playlists`, `/users/{id}/albums`, `/playlists/{id}`,
  `/playlists/{id}/tracks`, `/tracks/{id}`. Поток `/tracks/{id}/stream` отвечает 302 на узел
  с MP3, и его можно ставить прямо в `<audio src>`.
- **Alternatives considered**: Jamendo (нужен client_id, регистрация), Internet Archive (неудобный
  поиск, мало современной музыки), Spotify Web API (воспроизведение только с Premium, превью
  убраны) — отклонены.

## 2. Доступность треков

- **Decision**: показывать трек, если `is_streamable === true`, `is_stream_gated !== true`
  и `is_delete !== true`.
- **Rationale**: закрытые треки (по подписке на артиста или за плату) не играют без кошелька.

## 3. Обложки

- **Decision**: брать `artwork['480x480']` (в списках `150x150`). Если картинка не загрузилась,
  перебирать `artwork.mirrors`, заменяя хост, затем ставить свою заглушку (градиент по хешу id
  и иконка).
- **Rationale**: узлы контента Audius иногда недоступны, а зеркала приходят прямо в ответе.

## 4. Жанры

- **Decision**: 22 жанра с переводом: Hip-Hop/Rap, Electronic, Lo-Fi, Pop, R&B/Soul, Rock,
  House, Techno, Trap, Ambient, Jazz, Latin, Alternative, Dubstep, Classical, Soundtrack,
  World, Acoustic, Downtempo, Metal, Reggae, Funk, Folk.
- **Rationale**: по каждому за месяц находятся треки (проверено). Drum & Bass вернул 0, поэтому
  его нет.

## 5. Маршрутизация

- **Decision**: hash-маршруты (`#/artist/abc`).
- **Rationale**: работают на любом статическом хостинге и при открытии файла без настройки
  перенаправлений. Ссылкой можно поделиться (FR-017).

## 6. Плеер

- **Decision**: один `<audio preload="metadata">` вне маршрутов. Логика очереди вынесена
  в чистый модуль `queue.js`. Media Session API для экрана блокировки. При `error` потока —
  тост и переход к следующему треку (не больше 3 подряд, потом остановка).
- **Rationale**: музыка не прерывается при переходах между страницами. Чистую очередь можно
  тестировать в Node.

## 7. Хранение

- **Decision**: `localStorage` с префиксом `kuu:` и версией схемы. Метаданные треков из медиатеки
  кешируются там же (`kuu:tracks`, до 500 штук), чтобы «Любимые» открывались без запросов.
  Каждое обращение обёрнуто в try/catch. Если хранилище недоступно, всё работает в памяти,
  и один раз показывается подсказка.

## 8. Оформление

- **Decision**: только тёмная тема (`color-scheme: dark`).
- **Rationale**: в музыкальных плеерах фон — обложки, светлая тема гасит их. Свой акцент —
  киноварь `#EC6446`. Он из другого семейства, чем зелёный Spotify, оранжевый SoundCloud
  и жёлтый Яндекс Музыки, и отсылает к красному войлоку шырдака. Текст на акценте тёмный:
  белый не проходит AA.
- **Шрифты**: Unbounded (заголовки, широкий гротеск с кириллицей) и Onest (интерфейс), оба OFL,
  хранятся локально.
- **Иконки**: Phosphor (MIT), regular и fill, встроены как SVG.
- **Alternatives considered**: бирюза Иссык-Куля (слишком близко к зелёному оригинала),
  золото флага (похоже на Яндекс Музыку).

## 9. Локальный сервер

- **Decision**: `scripts/serve.mjs` на встроенных модулях Node, порт 5173.
- **Rationale**: ES-модули не работают через `file://`, а Node уже установлен.
