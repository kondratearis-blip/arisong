// Тесты разбора названий YouTube: node --test "tests/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHARTS, chartsOf, cleanChannel, parseIsoDuration, parseVideoTitle, youtubeTrack } from '../assets/js/youtube.js';

test('«Артист - Песня (Official Video)» делится на артиста и песню без пометок', () => {
  assert.deepEqual(parseVideoTitle('Shakira, Burna Boy - Dai Dai (Official Video)', 'shakiraVEVO'), { artist: 'Shakira, Burna Boy', title: 'Dai Dai' });
  assert.deepEqual(parseVideoTitle('Xcho - Уйду (Official Audio)', 'Glass Cage'), { artist: 'Xcho', title: 'Уйду' });
  assert.deepEqual(parseVideoTitle('Sabi, MIA BOYKA - Базовый минимум (Премьера клипа)', ''), { artist: 'Sabi, MIA BOYKA', title: 'Базовый минимум' });
  assert.deepEqual(parseVideoTitle('ELMAN — С неба (feat. TRIDA) (Official Audio)', ''), { artist: 'ELMAN', title: 'С неба (feat. TRIDA)' });
});

test('без дефиса артист берётся из канала, хвост после «|» отбрасывается', () => {
  assert.deepEqual(parseVideoTitle('Casa Tupka Anthemo | @YoYoHoneySingh feat. Priyanshi | Full Video', 'Yo Yo Honey Singh'), { artist: 'Yo Yo Honey Singh', title: 'Casa Tupka Anthemo' });
  assert.deepEqual(parseVideoTitle('ты в моих мыслях навсегда', 'урал гайсин - Topic'), { artist: 'урал гайсин', title: 'ты в моих мыслях навсегда' });
  assert.equal(parseVideoTitle('KALYANI (with Shreya Ghoshal) OFFICIAL MUSIC VIDEO', 'X').title, 'KALYANI (with Shreya Ghoshal)');
  assert.deepEqual(parseVideoTitle('Xamdam Sobirov - Peshta / Хамдам Собиров - Пешта / Video Klip', ''), { artist: 'Xamdam Sobirov', title: 'Peshta' });
  assert.equal(parseVideoTitle('AC/DC - Thunderstruck', '').artist, 'AC/DC');
});

test('название канала чистится от VEVO и Topic', () => {
  assert.equal(cleanChannel('TaylorSwiftVEVO'), 'TaylorSwift');
  assert.equal(cleanChannel('Miyagi - Topic'), 'Miyagi');
});

test('длительность ISO 8601 переводится в секунды', () => {
  assert.equal(parseIsoDuration('PT3M21S'), 201);
  assert.equal(parseIsoDuration('PT1H2M3S'), 3723);
  assert.equal(parseIsoDuration('PT45S'), 45);
  assert.equal(parseIsoDuration('мусор'), 0);
});

test('трек YouTube получает свой id, обложку и ссылку', () => {
  const track = youtubeTrack({ videoId: 'abc123', title: 'A - B (Official Video)', channel: 'AVEVO', duration: 200 });
  assert.equal(track.id, 'yt:abc123');
  assert.equal(track.source, 'youtube');
  assert.equal(track.artistName, 'A');
  assert.equal(track.title, 'B');
  assert.equal(track.permalink, 'https://www.youtube.com/watch?v=abc123');
  assert.match(track.artwork.small, /i\.ytimg\.com\/vi\/abc123\/mqdefault\.jpg$/);
});

test('у каждого чарта уникальный ключ и плейлист, русских подборок не меньше восьми', () => {
  assert.equal(new Set(CHARTS.map((c) => c.key)).size, CHARTS.length);
  assert.equal(new Set(CHARTS.map((c) => c.playlistId)).size, CHARTS.length);
  assert.ok(chartsOf('ru').length >= 8);
  assert.ok(chartsOf('world').every((chart) => chart.official));
});
