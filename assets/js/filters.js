// Ограничение длины: по просьбе владельца (2026-10-13) по умолчанию только треки до 5 минут.
// Переключается в «Настройках». Если длительность неизвестна (YouTube без ключа),
// трек показывается, а плеер пропускает его, когда узнает длину.

export const LENGTH_LIMIT_SECONDS = 5 * 60;

let shortOnly = true;
const longIds = new Set(); // треки, которые оказались длинными при запуске

export function setShortOnly(value) {
  shortOnly = Boolean(value);
}

export const isShortOnly = () => shortOnly;

export function rememberLong(track) {
  if (track?.id) longIds.add(track.id);
}

export function isTooLong(track, duration = track?.duration) {
  return shortOnly && Number(duration) > LENGTH_LIMIT_SECONDS;
}

export function fitsLength(track) {
  if (!shortOnly) return true;
  if (longIds.has(track.id)) return false;
  return !isTooLong(track);
}

export const keepShort = (tracks) => tracks.filter(fitsLength);
