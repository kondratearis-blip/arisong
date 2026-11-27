# Contract: Audius API (что потребляем)

База: `https://api.audius.co/v1`. Каждый запрос получает `app_name=KUU_MUSIC`. Ответ — `{ data }`.

| Метод приложения | Запрос | Параметры | Ответ |
|------------------|--------|-----------|-------|
| `trending({genre, time, limit})` | `GET /tracks/trending` | `genre`, `time=week|month|allTime`, `limit` | Track[] |
| `underground({limit})` | `GET /tracks/trending/underground` | `limit` | Track[] |
| `trendingPlaylists({time, limit})` | `GET /playlists/trending` | `time`, `limit` | RemotePlaylist[] |
| `searchTracks(q)` | `GET /tracks/search` | `query`, `limit=20` | Track[] |
| `searchArtists(q)` | `GET /users/search` | `query`, `limit=12` | Artist[] |
| `searchPlaylists(q)` | `GET /playlists/search` | `query`, `limit=12` | RemotePlaylist[] |
| `artist(id)` | `GET /users/{id}` | | Artist |
| `artistTracks(id)` | `GET /users/{id}/tracks` | `sort=plays`, `limit=20` | Track[] |
| `artistPlaylists(id)` | `GET /users/{id}/playlists` и `/albums` | `limit=12` | RemotePlaylist[] |
| `playlist(id)` | `GET /playlists/{id}` | | RemotePlaylist (`data[0]`) |
| `playlistTracks(id)` | `GET /playlists/{id}/tracks` | | Track[] |
| `track(id)` | `GET /tracks/{id}` | | Track |
| `streamUrl(id)` | `GET /tracks/{id}/stream` | | 302 → MP3 (в `<audio src>`) |

Поведение клиента:
- таймаут 12 с, один повтор при сетевой ошибке или 5xx;
- кеш в памяти: тренды и поиск — 5 мин, артист и плейлист — 10 мин;
- ошибка → исключение `ApiError` с понятным текстом для экрана ошибки.
