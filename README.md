# Arisong

Платформа свободной музыки в браузере: песни целиком, бесплатно, без рекламы и регистрации.
Сценарии как у Spotify (главная с полками, поиск, медиатека, очередь, полноэкранный плеер),
своё оформление. Ставится на телефон как приложение (PWA).

## Откуда музыка

Только источники, где музыку можно слушать целиком законно:

- **Audius**: независимые артисты, открытый API без ключа.
- **Internet Archive**: релизы нетлейблов и Free Music Archive под Creative Commons,
  записи живых концертов (Live Music Archive). Без ключа.
- **Jamendo**: около 600 тыс. песен под Creative Commons. Нужен бесплатный client_id
  (devportal.jamendo.com), он вставляется на странице «Настройки» и хранится в браузере.

Песен звёзд мейджор-лейблов здесь почти нет: их нельзя раздавать бесплатно.

**Скачивание**: в меню песни «Скачать» появляется, только если автор или лицензия разрешает
(Audius `is_downloadable`, Jamendo `audiodownload_allowed`, Internet Archive — свободная
лицензия). У альбомов Internet Archive и Jamendo есть «Скачать альбом» (ZIP).

По умолчанию скрыто всё длиннее 5 минут (переключатель в «Настройках»).

## Запуск локально

```powershell
node scripts/serve.mjs
```

Открыть http://localhost:5173. Сборка не нужна, зависимостей нет (Node нужен только для
локального сервера: ES-модули не работают через двойной щелчок по файлу).

## Тесты

```powershell
node --test "tests/*.test.mjs"
```

Логика очереди и медиатеки, разбор Internet Archive, Jamendo, Audius, лицензии.

## Публикация

Любой бесплатный статический хостинг (Netlify, Cloudflare Pages, GitHub Pages). Публикуются
`index.html`, `manifest.webmanifest` и папка `assets/`. Остальное (`specs/`, `replica/`,
`tests/`, `scripts/`, `.specify/`, `.claude/`) нужно только для разработки.

## Устройство

- `assets/js/main.js` — старт, маршруты, сайдбар.
- `assets/js/player.js` — очередь и движки: `engines.js` (`<audio>`: Audius, Internet Archive,
  Jamendo). Движки YouTube (`youtube.js`) и Deezer (`deezer.js`) остались только для песен,
  сохранённых в медиатеке раньше, в интерфейсе их нет.
- `assets/js/archive.js`, `jamendo.js`, `api.js` (Audius) — клиенты источников.
- `assets/js/queue.js`, `store.js`, `filters.js` — очередь, медиатека в `localStorage`, лимит длины.
- `assets/js/pages/` — экраны. `assets/css/` — токены, оболочка, компоненты, страницы.
- `specs/` — спецификации Spec Kit: 001 плеер, 002 хиты YouTube (заменено), 003 каталог Deezer
  (заменено), 004 свободная музыка. Правила проекта — `.specify/memory/constitution.md` (v2.0.0).

## Ограничения

- Internet Archive иногда недоступен или медленный: его полки показывают «Повторить», остальное работает.
- Медиатека хранится в браузере: на другом устройстве её не будет.
- Шрифты Unbounded и Onest — SIL OFL, иконки Phosphor — MIT.
