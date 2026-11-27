// Internet Archive: свободная музыка без ключа. Только коллекции со свободными лицензиями:
// нетлейблы и Free Music Archive под Creative Commons, записи концертов Live Music Archive (etree).
// Конституция v2.0.0, принцип I.
import { keepShort } from './filters.js';

const SEARCH = 'https://archive.org/advancedsearch.php';
const META = 'https://archive.org/metadata/';
const DOWNLOAD = 'https://archive.org/download/';
const DETAILS = 'https://archive.org/details/';
const TIMEOUT_MS = 8000;

export class ArchiveError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ArchiveError';
  }
}

export const COLLECTIONS = {
  netlabels: {
    label: 'Нетлейблы',
    note: 'Электроника, эмбиент, инди. Creative Commons',
    query: 'collection:netlabels AND mediatype:audio AND licenseurl:*creativecommons*',
  },
  fma: {
    label: 'Free Music Archive',
    note: 'Инди, фолк, хип-хоп, классика. Creative Commons',
    query: 'collection:freemusicarchive AND mediatype:audio AND licenseurl:*creativecommons*',
  },
  live: {
    label: 'Живые концерты',
    note: 'Записи концертов с разрешения групп',
    query: 'collection:etree AND mediatype:etree',
  },
};

const FREE_SCOPE = `(${Object.values(COLLECTIONS).map((collection) => `(${collection.query})`).join(' OR ')})`;

async function getJson(url, attempt = 1) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (response.status >= 500 && attempt < 2) return getJson(url, attempt + 1);
    if (!response.ok) throw new ArchiveError('Internet Archive ответил ошибкой. Попробуйте ещё раз.');
    return await response.json();
  } catch (error) {
    if (error instanceof ArchiveError) throw error;
    if (attempt < 2) return getJson(url, attempt + 1);
    throw new ArchiveError('Не удалось связаться с Internet Archive. Проверьте интернет.');
  } finally {
    clearTimeout(timer);
  }
}

const cache = new Map();
function cached(key, load, ttl = 10 * 60 * 1000) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.promise;
  const promise = load();
  cache.set(key, { at: Date.now(), promise });
  promise.catch(() => cache.delete(key));
  return promise;
}

// Лицензии

const CC_NAMES = { by: 'BY', nc: 'NC', nd: 'ND', sa: 'SA' };

export function licenseInfo(url = '', { live = false, streamOnly = false } = {}) {
  // Часть концертов Live Music Archive группы разрешили только слушать, без скачивания
  if (streamOnly) return { label: 'Концерт: только слушать', url: 'https://archive.org/details/etree', downloadable: false };
  const text = String(url || '');
  if (/publicdomain|\/zero\//i.test(text)) return { label: 'Общественное достояние', url: text, downloadable: true };
  const match = text.match(/creativecommons\.org\/licenses\/([a-z-]+)\/([\d.]+)/i);
  if (match) {
    const parts = match[1].split('-').map((part) => CC_NAMES[part.toLowerCase()] || part.toUpperCase());
    return { label: `CC ${parts.join('-')} ${match[2]}`, url: text, downloadable: true };
  }
  if (live) return { label: 'Концерт с разрешения группы', url: 'https://archive.org/details/etree', downloadable: true };
  return text ? { label: 'Свободная лицензия', url: text, downloadable: true } : null;
}

// Песни релиза

// 256.78 → 257; «04:16» → 256; «1:02:03» → 3723
export function parseLength(value) {
  if (value === undefined || value === null || value === '') return 0;
  const text = String(value);
  if (text.includes(':')) return text.split(':').reduce((total, part) => total * 60 + (Number(part) || 0), 0);
  return Math.round(Number(text) || 0);
}

// «01_the_swedish_rhapsody.mp3» → «the swedish rhapsody»
export function cleanFileTitle(name = '') {
  return String(name)
    .split('/')
    .pop()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/^(d\d+)?\s*t?\d{1,3}[\s.\-)]+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Качество формата Internet Archive: VBR и «320Kbps MP3» лучше «64Kbps MP3»
function formatRank(format = '') {
  if (format === 'VBR MP3') return 1000;
  const match = /^(\d+)Kbps MP3$/i.exec(format);
  if (match) return Number(match[1]);
  return format === 'MP3' ? 500 : 1;
}

const leadingNumber = (value) => {
  const number = parseInt(String(value ?? '').split('/')[0], 10);
  return Number.isFinite(number) ? number : null;
};

// Номер диска: поле disc или «d2t05» в имени файла концерта
function discOf(file) {
  const disc = leadingNumber(file.disc);
  if (disc !== null) return disc;
  const match = /(?:^|[^a-z])d(\d+)t\d+/i.exec(file.name || '');
  return match ? Number(match[1]) : 0;
}

// Из всех файлов релиза — один набор MP3 по порядку дисков и треков.
// Оригиналы загрузившего берутся целиком (у них бывает разный битрейт),
// иначе — лучший из форматов, которые сделал Internet Archive.
export function pickAudioFiles(files = []) {
  const mp3 = files.filter((file) => /\.mp3$/i.test(file.name || '') && !/_sample|\bsample\b/i.test(file.name) && String(file.private) !== 'true');
  if (!mp3.length) return [];
  let chosen = mp3.filter((file) => file.source === 'original');
  if (!chosen.length) {
    const best = Math.max(...mp3.map((file) => formatRank(file.format)));
    chosen = mp3.filter((file) => formatRank(file.format) === best);
  }
  const track = (file) => leadingNumber(file.track) ?? Infinity;
  return chosen
    .slice()
    .sort((a, b) => discOf(a) - discOf(b) || track(a) - track(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

// Описание из HTML Internet Archive в обычный текст с абзацами
export function plainText(html = '') {
  return String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (match, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (match, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&(#39|apos);/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Запрос к поиску Internet Archive без операторов Lucene: «A - B» и «AC/DC» ищутся как обычный текст
export function escapeQuery(text = '') {
  return String(text)
    .replace(/[+\-=&|><!(){}[\]^"~*?:\\/]/g, ' ')
    .replace(/\b(AND|OR|NOT|TO)\b/g, (word) => word.toLowerCase())
    .replace(/\s+/g, ' ')
    .trim();
}

const joinCreator = (value) => (Array.isArray(value) ? value.join(', ') : value || '');
const firstText = (value) => (Array.isArray(value) ? value[0] : value) || '';

function coverOf(id) {
  const url = `https://archive.org/services/img/${encodeURIComponent(id)}`;
  return { small: url, large: url, huge: url, mirrors: [] };
}

export function normalizeRelease(doc) {
  if (!doc?.identifier) return null;
  const collections = [].concat(doc.collection || []);
  const live = collections.includes('etree') || doc.mediatype === 'etree';
  const streamOnly = collections.includes('stream_only');
  return {
    id: doc.identifier,
    title: firstText(doc.title) || doc.identifier,
    creator: joinCreator(doc.creator) || 'Неизвестный исполнитель',
    year: doc.year ? Number(doc.year) : doc.date ? Number(String(doc.date).slice(0, 4)) || null : null,
    downloads: Number(doc.downloads) || 0,
    license: licenseInfo(firstText(doc.licenseurl), { live, streamOnly }),
    live,
    cover: coverOf(doc.identifier),
    href: `#/ia/${encodeURIComponent(doc.identifier)}`,
    permalink: `${DETAILS}${doc.identifier}`,
  };
}

export function fileUrl(id, name) {
  return `${DOWNLOAD}${encodeURIComponent(id)}/${String(name).split('/').map(encodeURIComponent).join('/')}`;
}

export function normalizeFileTrack(file, release) {
  const artist = joinCreator(file.creator || file.artist) || release.creator;
  const url = fileUrl(release.id, file.name);
  return {
    id: `ia:${release.id}/${file.name}`,
    source: 'archive',
    title: file.title || cleanFileTitle(file.name) || 'Без названия',
    artistName: artist,
    artistId: '',
    artistHref: `#/search/${encodeURIComponent(artist)}`,
    albumTitle: release.title,
    archiveId: release.id,
    artwork: release.cover,
    duration: parseLength(file.length),
    genre: '',
    plays: 0,
    likes: 0,
    permalink: release.permalink,
    streamUrl: url,
    downloadUrl: release.license?.downloadable ? url : '',
    license: release.license,
  };
}

const FIELDS = ['identifier', 'title', 'creator', 'date', 'year', 'downloads', 'licenseurl', 'collection', 'mediatype'];

export const archive = {
  async search(query, { scope = 'all', rows = 24, page = 1, sort = 'downloads desc' } = {}) {
    const scopeQuery = scope === 'all' ? FREE_SCOPE : `(${COLLECTIONS[scope].query})`;
    const safe = escapeQuery(query);
    const q = safe ? `(${safe}) AND ${scopeQuery}` : scopeQuery;
    const url = new URL(SEARCH);
    url.searchParams.set('q', q);
    FIELDS.forEach((field) => url.searchParams.append('fl[]', field));
    url.searchParams.append('sort[]', sort);
    url.searchParams.set('rows', String(rows));
    url.searchParams.set('page', String(page));
    url.searchParams.set('output', 'json');
    const key = url.toString();
    return cached(key, async () => {
      const body = await getJson(key);
      return (body.response?.docs || []).map(normalizeRelease).filter(Boolean);
    });
  },
  popular(scope, { rows = 20 } = {}) {
    return archive.search('', { scope, rows });
  },
  // В кеше — полный список песен; лимит 5 минут применяется при каждом обращении,
  // чтобы переключатель в «Настройках» срабатывал сразу
  async release(id) {
    const data = await cached(`release:${id}`, async () => {
      const body = await getJson(`${META}${encodeURIComponent(id)}`);
      if (!body?.metadata) throw new ArchiveError('Релиз не найден в Internet Archive.');
      const meta = body.metadata;
      const release = normalizeRelease({ ...meta, identifier: meta.identifier || id });
      const files = pickAudioFiles(body.files || []);
      const formats = [...new Set(files.map((file) => file.format).filter(Boolean))];
      return {
        ...release,
        description: plainText(firstText(meta.description)).slice(0, 800),
        allTracks: files.map((file) => normalizeFileTrack(file, release)),
        // ZIP только из выбранных MP3, без гигабайтов FLAC и оригиналов концертов
        zipUrl:
          release.license?.downloadable && files.length && formats.length
            ? `https://archive.org/compress/${encodeURIComponent(release.id)}/formats=${encodeURIComponent(formats.join(','))}&file=/${encodeURIComponent(release.id)}.zip`
            : '',
      };
    });
    return { ...data, tracks: keepShort(data.allTracks), totalFiles: data.allTracks.length };
  },
};
