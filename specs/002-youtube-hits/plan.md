# Implementation Plan: Популярные хиты через YouTube

**Branch**: `002-youtube-hits` | **Date**: 2026-10-13 | **Spec**: [spec.md](./spec.md)

## Summary

Второй «движок» плеера на официальном YouTube IFrame Player API. Окно видео фиксированное:
переставляется по CSS (док справа внизу, полоса над мини-плеером на телефоне, место обложки
в полноэкранном плеере) и не переносится по DOM, поэтому iframe не перезагружается. Список
песен чарта без ключа берётся из отдельного невидимого плеера-«читателя» (`cuePlaylist` +
`getPlaylist()`, ничего не воспроизводит), названия — из официального oEmbed YouTube (CORS
открыт, проверено 2026-10-13). С ключом владельца — YouTube Data API v3: `playlistItems`,
`search` (`videoEmbeddable=true`, `videoCategoryId=10`), `videos` для длительности.

## Technical Context

**Language/Version**: как в 001
**Primary Dependencies**: `https://www.youtube.com/iframe_api` (официальный, грузится по требованию), хост плеера `youtube-nocookie.com`
**Storage**: ключ YouTube в `localStorage` (`kuu:ytkey`), кеш названий oEmbed в памяти
**Testing**: `node --test` для разбора названий YouTube (`tests/youtube.test.mjs`); браузер 375/1440
**Constraints**: окно видео ≥ 200×200 во время игры; дневной лимит Data API 10 000 единиц (поиск стоит 100), поэтому поиск YouTube с задержкой 900 мс, от 2 символов и с кешем

## Constitution Check (v1.1.0)

| Принцип | Как выполняется | Статус |
|---------|-----------------|--------|
| I. Легальная музыка | Только официальный встроенный плеер, видео видно, реклама не трогается | ✅ |
| II. Своё лицо | Без изменений | ✅ |
| III. Простой стек | Один официальный скрипт YouTube, без npm | ✅ |
| IV. Любой экран | Док видео на 375/1440 проверяется отдельно | ✅ |
| V. Проверено | Сценарии чарта, поиска с ключом (без ключа — подсказка), смешанной очереди | ✅ |

## Решения

- Чарты (проверены через RSS 2026-10-13):
  - Официальные чарты YouTube: Top 100 Songs Global `PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i`,
    Top 100 Music Videos Global `PL4fGSI1pDJn5kI81J1fYWK5eZRl1zJ5kM`,
    Daily Top Music Videos Global `PL4fGSI1pDJn6t3TXLGiiJdD-sZbrG3tG0`,
    Top 100 Songs United States `PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI`,
    Top 100 Music Videos South Korea `PL4fGSI1pDJn5S09aId3dUGp40ygUqmPGc`.
  - Подборки кураторов: «Хиты 2026 Русские» (Redlist) `PLQdn7YisXz3PS9dJjn3H35ohAkXleMoVM`,
    «Топ Русский Рэп 2026» (Redlist) `PLI_7Mg2Z_-4Lf1vSDSHqR1j-y5dSeDbNw`,
    «Kyrgyz Music 2026» (21Charts) `PLAXmquqAJW9zDeTxsnklMpbcLe-iYnaV0`.
- Разбор названия: «Артист - Песня (Official Video)» → артист и песня без пометок;
  иначе артист = канал без «VEVO» и « - Topic».
- Обложка: `i.ytimg.com/vi/{id}/mqdefault.jpg` (маленькая), `hq720.jpg` с запасом `mqdefault`.

## Source Code

```text
assets/js/youtube.js        # загрузка IFrame API, движок воспроизведения, «читатель» плейлистов, oEmbed, Data API, чарты, разбор названий
assets/js/engines.js        # движок <audio> с тем же интерфейсом, что у YouTube
assets/js/player.js         # переделан на движки
assets/js/pages/chart.js    # страница чарта #/chart/:key
assets/js/pages/settings.js # ключ YouTube #/settings
tests/youtube.test.mjs
```
