# Implementation Plan: Музыкальный плеер Kuu

**Branch**: `001-music-player` | **Date**: 2026-10-13 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-music-player/spec.md`

## Summary

Одностраничное веб-приложение (SPA) со сценариями Spotify и своим оформлением. Музыка берётся
из открытого API Audius: тренды, поиск, артисты, плейлисты, поток MP3 по ссылке
`/v1/tracks/{id}/stream`. Медиатека (лайки, свои плейлисты, история) хранится в `localStorage`.
Сборки, сервера и зависимостей нет: статические файлы открываются с любого бесплатного хостинга.

## Technical Context

**Language/Version**: HTML5, CSS (custom properties, grid), JavaScript ES2022 (ES-модули в браузере)

**Primary Dependencies**: нет. Иконки Phosphor (MIT) встроены как SVG-строки, шрифты Onest и Unbounded (OFL) лежат локально в woff2

**Storage**: `localStorage` (ключи `kuu:*`), в памяти — кеш ответов API с TTL

**Testing**: `node --test` для чистой логики очереди и хранилища (встроенный в Node раннер, без пакетов); проверка в браузере на 375 и 1440 px; `contrast.py` и `sweep.py` из навыков replica

**Target Platform**: последние Chrome, Edge, Firefox, Safari (десктоп и мобильные)

**Project Type**: статическое веб-приложение (SPA с hash-маршрутами)

**Performance Goals**: первый экран < 2,5 с (LCP), первая музыка ≤ 5 с от открытия, ответ на нажатие < 100 мс

**Constraints**: без фреймворков и сборщика; без ключей и регистрации; офлайн не нужен; без трекеров

**Scale/Scope**: 12 экранов (S01–S12 из `replica/recon.md`), 1 пользователь на устройство

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Принцип | Как выполняется | Статус |
|---------|-----------------|--------|
| I. Только легальная музыка | Только `api.audius.co`, фильтр `is_streamable && !is_stream_gated`, ссылка на трек на audius.co в меню трека и на странице «О сервисе» | ✅ |
| II. Своё лицо | Название Kuu, свой акцент (киноварь `#EC6446`), шрифты Onest и Unbounded, иконки Phosphor, свои тексты. Финальная проверка `sweep.py` | ✅ |
| III. Простой стек | Чистые HTML/CSS/JS, без сервера и npm. Локальный сервер для разработки — скрипт на Node без пакетов | ✅ |
| IV. Удобно на любом экране | Мобильная раскладка с нижним меню, проверка 375/1440, фокус, aria, reduced-motion | ✅ |
| V. Проверено в браузере | Сценарии из `quickstart.md` проходятся во встроенном браузере, консоль чистая | ✅ |

Повторная проверка после проектирования: нарушений нет, таблица Complexity Tracking не нужна.

## Project Structure

### Documentation (this feature)

```text
specs/001-music-player/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── audius-api.md     # какие методы Audius и какие поля используем
│   └── routes.md         # маршруты приложения (публичные ссылки)
└── tasks.md
```

### Source Code (repository root)

```text
index.html                  # оболочка: сайдбар, основная область, плеер, нижнее меню, SEO
manifest.webmanifest        # установка на телефон как приложение
assets/
├── css/
│   ├── tokens.css          # цвета, шрифты, отступы, радиусы, тени, анимация
│   ├── base.css            # сброс, типографика, фокус, утилиты
│   ├── layout.css          # сетка оболочки, сайдбар, плеер, мобильная раскладка
│   ├── components.css      # кнопки, строки треков, карточки, полки, меню, модалки, тосты, скелетоны
│   └── pages.css           # шапки страниц, поиск, жанры, очередь, полноэкранный плеер
├── fonts/                  # onest-*.woff2, unbounded-*.woff2
├── img/                    # favicon.svg, icon-192.png, icon-512.png, og.png
└── js/
    ├── main.js             # старт, связывание оболочки, роутера, плеера
    ├── router.js           # hash-маршруты, параметры, скролл наверх
    ├── api.js              # клиент Audius: таймауты, повтор, кеш, нормализация
    ├── store.js            # localStorage: лайки, плейлисты, история, настройки, кеш треков; события
    ├── queue.js            # чистая логика очереди (перемешать, повтор, следующий/предыдущий)
    ├── player.js           # <audio>, связь с очередью, Media Session, ошибки потока
    ├── dom.js              # h() для создания элементов, форматирование
    ├── icons.js            # SVG Phosphor
    ├── ui.js               # тосты, модалки, контекстное меню, подтверждение
    ├── components.js       # строка трека, список, карточка, полка, шапка, скелетоны, ошибка, пусто
    ├── player-ui.js        # нижний плеер, полноэкранный плеер, панель очереди, горячие клавиши
    └── pages/
        ├── home.js  search.js  genre.js  artist.js  playlist.js
        ├── library.js  liked.js  my-playlist.js  recent.js  queue.js  about.js
scripts/
└── serve.mjs               # локальный статический сервер (Node, без пакетов)
tests/
├── queue.test.mjs
└── store.test.mjs
replica/                    # recon, features.csv, design, brand (документы replica-*)
README.md
```

**Structure Decision**: одна статическая папка без сборки. Логика, которую можно проверить
без браузера (`queue.js`, `store.js` с подменой хранилища), отделена от DOM и тестируется
через `node --test`.

## Complexity Tracking

Нарушений конституции нет.
