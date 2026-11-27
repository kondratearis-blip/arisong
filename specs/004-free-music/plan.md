# Implementation Plan: Платформа свободной музыки

**Branch**: `004-free-music` | **Date**: 2026-10-14 | **Spec**: [spec.md](./spec.md)

## Summary

Два новых клиента рядом с Audius: `archive.js` (Internet Archive: advancedsearch + metadata,
CORS `*`, без ключа) и `jamendo.js` (Jamendo API v3, CORS `*`, client_id из «Настроек»).
Песни Internet Archive и Jamendo — обычные MP3-адреса, играют через тот же движок `<audio>`.
Скачивание — поле `downloadUrl` у трека (Audius `/tracks/{id}/download` при `is_downloadable`,
Jamendo `audiodownload` при `audiodownload_allowed`, Internet Archive — сам файл). YouTube и
Deezer убираются из интерфейса, код движков остаётся для песен, уже сохранённых в медиатеке.

Проверено 2026-10-14: netlabels — 77 070 релизов, freemusicarchive — 16 796, etree — 305 261
записей; `archive.org/compress/{id}` отдаёт ZIP; Jamendo без client_id отвечает ошибкой 5.

## Constitution Check (v2.0.0)

| Принцип | Как выполняется | Статус |
|---------|-----------------|--------|
| I. Только свободная музыка | Только Audius, Internet Archive (CC + etree), Jamendo (CC); скачивание по разрешению, лицензия видна | ✅ |
| II. Своё лицо | Без изменений | ✅ |
| III. Простой стек | Без сервера и пакетов | ✅ |
| IV. Любой экран | Новые страницы на 375/1440 | ✅ |
| V. Проверено | Тесты разбора Internet Archive и Jamendo, браузер | ✅ |

## Source Code

```text
assets/js/archive.js          # поиск, полки по коллекциям, релиз → песни, лицензии
assets/js/jamendo.js          # client_id, песни, альбомы, артисты, проверка ключа
assets/js/pages/ia-release.js # #/ia/:id
assets/js/pages/jm-album.js   # #/jm/album/:id
assets/js/pages/jm-artist.js  # #/jm/artist/:id
tests/free-sources.test.mjs   # разбор файлов релиза, лицензий, нормализация Jamendo
```
