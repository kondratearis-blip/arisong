// Hash-маршруты: specs/001-music-player/contracts/routes.md

const ROUTES = [
  ['/', 'home'],
  ['/search', 'search'],
  ['/search/:query', 'search'],
  ['/genre/:genre', 'genre'],
  ['/artist/:id', 'artist'],
  ['/playlist/:id', 'playlist'],
  ['/library', 'library'],
  ['/liked', 'liked'],
  ['/my/:id', 'myPlaylist'],
  ['/recent', 'recent'],
  ['/queue', 'queue'],
  ['/about', 'about'],
  ['/chart/:key', 'chart'],
  ['/russian', 'russian'],
  ['/settings', 'settings'],
  ['/ia/:id', 'iaRelease'],
  ['/jm/album/:id', 'jmAlbum'],
  ['/jm/artist/:id', 'jmArtist'],
  ['/collection/:scope', 'collection'],
];

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export function parseHash(hash = window.location.hash) {
  const path = hash.replace(/^#/, '') || '/';
  const segments = path.split('/').filter(Boolean);
  for (const [pattern, name] of ROUTES) {
    const parts = pattern.split('/').filter(Boolean);
    if (parts.length !== segments.length) continue;
    const params = {};
    const match = parts.every((part, i) => {
      if (part.startsWith(':')) {
        params[part.slice(1)] = safeDecode(segments[i]);
        return true;
      }
      return part === segments[i];
    });
    if (match) return { name, params, path };
  }
  return { name: 'notFound', params: {}, path };
}

export function startRouter(onChange) {
  window.addEventListener('hashchange', () => onChange(parseHash()));
  onChange(parseHash());
}

export function go(path) {
  window.location.hash = path;
}

// Перерисовать текущую страницу (кнопка «Повторить»)
export function rerender() {
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

// Сменить адрес без перехода (например, запрос в поиске)
export function replacePath(path) {
  window.history.replaceState(window.history.state, '', `#${path}`);
}
