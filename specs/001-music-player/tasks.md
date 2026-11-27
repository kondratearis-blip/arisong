# Tasks: Музыкальный плеер Kuu

**Input**: Design documents from `/specs/001-music-player/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: автотесты только для чистой логики (очередь, хранилище); интерфейс проверяется в браузере по quickstart.md.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Создать структуру папок по plan.md и README.md в корне
- [x] T002 [P] Локальный сервер scripts/serve.mjs и .claude/launch.json (порт 5173)
- [x] T003 [P] Скачать шрифты Onest и Unbounded (woff2, кириллица и латиница) в assets/fonts/
- [x] T004 [P] Собрать иконки Phosphor (MIT) в assets/js/icons.js
- [x] T005 [P] Токены дизайна replica/design/tokens.json и проверка contrast.py, затем assets/css/tokens.css

## Phase 2: Foundational (блокирует все истории)

- [x] T006 assets/css/base.css и assets/css/layout.css: оболочка (сайдбар, основная область, плеер, нижнее меню)
- [x] T007 index.html: оболочка, SEO, Open Graph, favicon, manifest
- [x] T008 [P] assets/js/dom.js: h(), форматирование времени и чисел, склонения
- [x] T009 [P] assets/js/api.js: клиент Audius по contracts/audius-api.md
- [x] T010 [P] assets/js/queue.js и tests/queue.test.mjs
- [x] T011 [P] assets/js/store.js и tests/store.test.mjs
- [x] T012 assets/js/router.js: маршруты по contracts/routes.md, 404
- [x] T013 assets/js/ui.js: тосты, модалки, контекстное меню, подтверждение
- [x] T014 assets/js/components.js и assets/css/components.css: строка трека, список, карточка, полка, шапка, скелетоны, ошибка, пусто, обложка с зеркалами и заглушкой
- [x] T015 assets/js/player.js: audio, очередь, ошибки потока, Media Session, сохранение настроек
- [x] T016 assets/js/main.js: старт, связывание

**Checkpoint**: оболочка открывается, роутер переключает экраны, тесты зелёные.

## Phase 3: User Story 1 - Открыл и слушаю (P1) 🎯 MVP

**Goal**: главная с подборками, трек играет одним нажатием, нижний плеер, автопереход.
**Independent Test**: quickstart, сценарии 1–2.

- [x] T017 [US1] assets/js/player-ui.js: нижний плеер (обложка, название, артист, кнопки, перемотка, громкость)
- [x] T018 [US1] assets/js/pages/home.js: полки «В тренде» (чипы неделя/месяц/всё время), «Новое и неизвестное», плейлисты, жанры, «Недавнее»
- [x] T019 [US1] assets/js/pages/genre.js: тренды жанра
- [x] T020 [US1] assets/css/pages.css: шапки страниц, полки, жанры

## Phase 4: User Story 2 - Поиск (P2)

- [x] T021 [US2] assets/js/pages/search.js: поле с задержкой 300 мс, вкладки «Всё/Треки/Артисты/Плейлисты», плитки жанров, «Ничего не нашлось»

## Phase 5: User Story 3 - Медиатека (P3)

- [x] T022 [US3] Лайк в строке трека и в плеере (components.js, player-ui.js)
- [x] T023 [P] [US3] assets/js/pages/liked.js и assets/js/pages/recent.js
- [x] T024 [P] [US3] assets/js/pages/library.js: свои плейлисты, «Создать», фильтры
- [x] T025 [US3] assets/js/pages/my-playlist.js: переименовать, удалить с подтверждением, убрать трек
- [x] T026 [US3] Меню трека: «Добавить в плейлист» (новый или существующий), «Уже в плейлисте»
- [x] T027 [US3] Сайдбар: список своих плейлистов, обновление по событиям store

## Phase 6: User Story 4 - Артист и плейлист (P4)

- [x] T028 [P] [US4] assets/js/pages/artist.js: шапка, «Слушать», популярные треки, плейлисты и альбомы
- [x] T029 [P] [US4] assets/js/pages/playlist.js: шапка, «Слушать», «Перемешать», треки

## Phase 7: User Story 5 - Очередь и полноэкранный плеер (P5)

- [x] T030 [US5] Меню трека: «Играть следующим», «Добавить в очередь», «Открыть на Audius», «Скопировать ссылку»
- [x] T031 [US5] Панель очереди (десктоп) и assets/js/pages/queue.js (телефон)
- [x] T032 [US5] Перемешать и повтор в плеере
- [x] T033 [US5] Полноэкранный плеер на телефоне, мини-плеер, горячие клавиши

## Phase 8: Polish

- [x] T034 [P] assets/js/pages/about.js: откуда музыка, атрибуция, хранение данных
- [x] T035 [P] Иконки assets/img (favicon.svg, icon-192/512.png, og.png 1200×630)
- [x] T036 Бренд: replica/brand.md, replica/brand.json, sweep.py → clean
- [x] T037 Проверка в браузере по quickstart.md на 375 и 1440, консоль без ошибок
- [x] T038 Обновить replica/features.csv (колонка clone) и replica/build-log.md

## Dependencies & Execution Order

- Setup → Foundational → US1 (MVP) → US2…US5 (можно в любом порядке после US1) → Polish.
- Внутри Foundational T008–T011 параллельны; T014 зависит от T008 и T013; T015 от T010–T011.

## Parallel Example

```text
T008 dom.js | T009 api.js | T010 queue.js+тест | T011 store.js+тест
```

## Implementation Strategy

MVP — фазы 1–3 (главная + плеер). Затем поиск и медиатека, затем остальное, затем полировка
и проверка.
