# Implementation Plan: Каталог артистов на Deezer

**Branch**: `003-artist-catalog` | **Date**: 2026-10-14 | **Spec**: [spec.md](./spec.md)

## Summary

Открытый API Deezer (`https://api.deezer.com`, без ключа). Заголовка CORS для чужих сайтов нет,
поэтому запросы идут через JSONP (`output=jsonp&callback=…`, официально поддерживается).
Очередь запросов: не больше 8 в секунду (лимит Deezer — 50 за 5 секунд). Отрывки — MP3 по ссылке
`preview` (истекает), поэтому ссылка запрашивается заново (`/track/{id}`) перед каждым запуском.
Играет тот же движок `<audio>`, что и Audius.

Списки артистов (исследование по чартам) превращаются скриптом `scripts/build-catalog.mjs`
в `assets/data/artists.json`: имя, страна, жанр, место, id Deezer, фото, число поклонников.
Сопоставление имени с Deezer: точное совпадение без учёта регистра и диакритики, затем больше
поклонников.

## Constitution Check (v1.2.0)

| Принцип | Как выполняется | Статус |
|---------|-----------------|--------|
| I. Легальная музыка | Только официальные отрывки Deezer и ссылки на сервисы; скачивание только Audius с разрешением | ✅ |
| II. Своё лицо | Без изменений | ✅ |
| III. Простой стек | JSONP вместо сервера, данные — статический JSON | ✅ |
| IV. Любой экран | Сетка артистов, страница артиста, альбом на 375/1440 | ✅ |
| V. Проверено | Тесты сопоставления и нормализации, проверка в браузере | ✅ |

## Source Code

```text
assets/data/artists.json        # 2 × 100 артистов с id Deezer
assets/js/deezer.js             # JSONP, очередь, нормализация, поиск, артист, альбомы, все песни, «Слушать целиком»
assets/js/engines.js            # движок <audio> берёт адрес через resolveUrl (Audius — поток, Deezer — свежий отрывок)
assets/js/pages/artists.js      # #/artists/:region — сетка 100
assets/js/pages/dz-artist.js    # #/dz/artist/:id — артист Deezer
assets/js/pages/dz-album.js     # #/dz/album/:id — альбом Deezer
scripts/build-catalog.mjs       # сборка artists.json из списков
tests/deezer.test.mjs           # нормализация и сопоставление имён
```
