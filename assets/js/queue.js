// Чистая логика очереди: без DOM и звука, поэтому тестируется в Node (tests/queue.test.mjs).
// Модель описана в specs/001-music-player/data-model.md

export const REPEAT_MODES = ['off', 'all', 'one'];

function shuffled(items, random) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createQueue({ random = Math.random } = {}) {
  let original = []; // треки источника в исходном порядке
  let order = []; // индексы original в порядке воспроизведения
  let index = -1; // позиция в order
  let upNext = []; // «Играть следующим» и «В очередь»
  let current = null; // текущий трек (из order или из upNext)
  let shuffle = false;
  let repeat = 'off';
  let source = null; // { label, href }

  const fromOrder = (position) => original[order[position]] ?? null;

  function buildOrder(startIndex) {
    const all = original.map((_, i) => i);
    if (!shuffle) {
      order = all;
      index = startIndex;
      return;
    }
    const rest = all.filter((i) => i !== startIndex);
    order = startIndex >= 0 ? [startIndex, ...shuffled(rest, random)] : shuffled(all, random);
    index = startIndex >= 0 ? 0 : -1;
  }

  return {
    // Загрузить новый источник и начать с трека startIndex
    load(tracks, startIndex = 0, options = {}) {
      original = tracks.slice();
      source = options.source ?? null;
      if (typeof options.shuffle === 'boolean') shuffle = options.shuffle;
      const start = original.length ? Math.min(Math.max(startIndex, 0), original.length - 1) : -1;
      buildOrder(shuffle && options.randomStart ? Math.floor(random() * original.length) : start);
      current = index >= 0 ? fromOrder(index) : null;
      return current;
    },

    current: () => current,
    source: () => source,
    isShuffle: () => shuffle,
    repeatMode: () => repeat,
    isEmpty: () => !current,

    // auto = трек доиграл сам (тогда работает «повтор одного»)
    next({ auto = false } = {}) {
      if (!current) return null;
      if (auto && repeat === 'one') return current;
      if (upNext.length) {
        current = upNext.shift();
        return current;
      }
      if (index + 1 < order.length) {
        index += 1;
        current = fromOrder(index);
        return current;
      }
      if (repeat !== 'off' && order.length) {
        index = 0;
        current = fromOrder(index);
        return current;
      }
      return null;
    },

    hasNext() {
      return Boolean(upNext.length || index + 1 < order.length || (repeat !== 'off' && order.length));
    },

    prev() {
      if (!current) return null;
      // Текущий трек пришёл из «Далее»: назад значит к последнему треку источника
      if (index >= 0 && current !== fromOrder(index)) {
        current = fromOrder(index);
        return current;
      }
      if (index > 0) {
        index -= 1;
        current = fromOrder(index);
        return current;
      }
      if (repeat === 'all' && order.length) {
        index = order.length - 1;
        current = fromOrder(index);
        return current;
      }
      return current;
    },

    setShuffle(on) {
      if (on === shuffle) return;
      shuffle = on;
      const currentOriginal = index >= 0 ? order[index] : -1;
      if (on) {
        const before = order.slice(0, index + 1);
        const rest = original.map((_, i) => i).filter((i) => !before.includes(i));
        order = [...before, ...shuffled(rest, random)];
      } else {
        order = original.map((_, i) => i);
        index = currentOriginal;
      }
    },

    setRepeat(mode) {
      if (REPEAT_MODES.includes(mode)) repeat = mode;
    },

    cycleRepeat() {
      repeat = REPEAT_MODES[(REPEAT_MODES.indexOf(repeat) + 1) % REPEAT_MODES.length];
      return repeat;
    },

    playNext(track) {
      upNext.unshift(track);
    },

    addToQueue(track) {
      upNext.push(track);
    },

    // Что будет дальше: сначала ручная очередь, потом источник
    upcoming() {
      return [
        ...upNext.map((track) => ({ track, manual: true })),
        ...order.slice(index + 1).map((i) => ({ track: original[i], manual: false })),
      ];
    },

    removeUpcoming(position) {
      if (position < upNext.length) {
        upNext.splice(position, 1);
        return;
      }
      const offset = position - upNext.length;
      if (offset >= 0 && index + 1 + offset < order.length) order.splice(index + 1 + offset, 1);
    },

    jumpTo(position) {
      if (position < upNext.length) {
        current = upNext.splice(position, 1)[0];
        return current;
      }
      const offset = position - upNext.length;
      if (offset < 0 || index + 1 + offset >= order.length) return null;
      index += 1 + offset;
      current = fromOrder(index);
      return current;
    },

    snapshot() {
      return {
        original: original.slice(),
        order: order.slice(),
        index,
        upNext: upNext.slice(),
        current,
        shuffle,
        repeat,
        source,
      };
    },

    restore(state) {
      if (!state || !Array.isArray(state.original)) return;
      original = state.original.filter(Boolean);
      order = Array.isArray(state.order) ? state.order.filter((i) => i >= 0 && i < original.length) : original.map((_, i) => i);
      index = Math.min(Number.isInteger(state.index) ? state.index : -1, order.length - 1);
      upNext = Array.isArray(state.upNext) ? state.upNext.filter(Boolean) : [];
      current = state.current || (index >= 0 ? fromOrder(index) : null);
      shuffle = Boolean(state.shuffle);
      repeat = REPEAT_MODES.includes(state.repeat) ? state.repeat : 'off';
      source = state.source ?? null;
    },
  };
}
