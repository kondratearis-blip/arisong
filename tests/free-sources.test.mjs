// Тесты свободных источников: node --test "tests/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanFileTitle, licenseInfo, normalizeFileTrack, normalizeRelease, parseLength, pickAudioFiles } from '../assets/js/archive.js';
import { normalizeTrack as jamendoTrack } from '../assets/js/jamendo.js';
import { normalizeTrack as audiusTrack } from '../assets/js/api.js';
import { setShortOnly } from '../assets/js/filters.js';

test('лицензии Creative Commons читаются по ссылке', () => {
  assert.equal(licenseInfo('http://creativecommons.org/licenses/by-nc-sa/4.0/').label, 'CC BY-NC-SA 4.0');
  assert.equal(licenseInfo('https://creativecommons.org/licenses/by/3.0/us/').label, 'CC BY 3.0');
  assert.equal(licenseInfo('http://creativecommons.org/publicdomain/zero/1.0/').label, 'Общественное достояние');
  assert.equal(licenseInfo('', { live: true }).label, 'Запись концерта с разрешения группы');
  assert.equal(licenseInfo(''), null);
});

test('длительность Internet Archive: секунды и «мм:сс»', () => {
  assert.equal(parseLength('256.78'), 257);
  assert.equal(parseLength('04:16'), 256);
  assert.equal(parseLength('1:02:03'), 3723);
  assert.equal(parseLength(undefined), 0);
});

test('название песни из имени файла без номера и подчёркиваний', () => {
  assert.equal(cleanFileTitle('01_the_swedish_rhapsody.mp3'), 'the swedish rhapsody');
  assert.equal(cleanFileTitle('gd1977-05-08d1t03.mp3'), 'gd1977-05-08d1t03');
  assert.equal(cleanFileTitle('folder/07 - Morning Light.mp3'), 'Morning Light');
});

test('из файлов релиза берётся один набор MP3 лучшего качества по порядку треков', () => {
  const files = [
    { name: 'b.flac', format: 'Flac' },
    { name: '02_b.mp3', format: 'VBR MP3', track: '2' },
    { name: '01_a.mp3', format: 'VBR MP3', track: '1/10' },
    { name: '01_a_64kb.mp3', format: '64Kbps MP3', track: '1' },
    { name: 'sample.mp3', format: 'VBR MP3' },
  ];
  assert.deepEqual(pickAudioFiles(files).map((file) => file.name), ['01_a.mp3', '02_b.mp3']);
  assert.deepEqual(pickAudioFiles([{ name: 'x.ogg', format: 'Ogg Vorbis' }]), []);
});

test('трек Internet Archive получает адрес файла и скачивание по свободной лицензии', () => {
  const release = normalizeRelease({ identifier: 'NS050', title: 'Another Day', creator: ['No-Source'], licenseurl: 'http://creativecommons.org/licenses/by-nc-sa/4.0/', collection: ['netlabels'] });
  const track = normalizeFileTrack({ name: 'disc 1/01 Intro.mp3', title: 'Intro', length: '03:10' }, release);
  assert.equal(track.id, 'ia:NS050/disc 1/01 Intro.mp3');
  assert.equal(track.streamUrl, 'https://archive.org/download/NS050/disc%201/01%20Intro.mp3');
  assert.equal(track.downloadUrl, track.streamUrl);
  assert.equal(track.duration, 190);
  assert.equal(track.artistName, 'No-Source');
  assert.equal(release.license.label, 'CC BY-NC-SA 4.0');
});

test('песня Jamendo: поток, скачивание только с разрешения, лицензия', () => {
  const raw = { id: '123', name: 'Song', artist_name: 'Band', artist_id: '9', album_name: 'LP', album_id: '5', album_image: 'https://usercontent.jamendo.com?type=album&id=5&width=300', duration: 200, audio: 'https://prod-1.storage.jamendo.com/?trackid=123&format=mp32', audiodownload: 'https://prod-1.storage.jamendo.com/download/track/123/mp32/', audiodownload_allowed: true, license_ccurl: 'http://creativecommons.org/licenses/by-sa/3.0/', shareurl: 'https://www.jamendo.com/track/123' };
  const track = jamendoTrack(raw);
  assert.equal(track.id, 'jm:123');
  assert.equal(track.artistHref, '#/jm/artist/9');
  assert.equal(track.streamUrl, raw.audio);
  assert.equal(track.downloadUrl, raw.audiodownload);
  assert.equal(track.license.label, 'CC BY-SA 3.0');
  assert.match(track.artwork.large, /width=600/);
  assert.equal(jamendoTrack({ ...raw, audiodownload_allowed: false }).downloadUrl, '');
  assert.equal(jamendoTrack({ ...raw, audio: '' }), null);
});

test('трек Audius: скачивание только при разрешении артиста', () => {
  setShortOnly(true);
  const raw = { id: 'abc', title: 'T', user: { id: 'u1', name: 'A' }, is_streamable: true, duration: 120 };
  assert.equal(audiusTrack(raw).downloadUrl, '');
  assert.match(audiusTrack({ ...raw, is_downloadable: true }).downloadUrl, /\/tracks\/abc\/download\?app_name=ARISONG$/);
  assert.equal(audiusTrack({ ...raw, is_downloadable: true, is_download_gated: true }).downloadUrl, '');
});
