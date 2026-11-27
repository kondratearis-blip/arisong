// Тесты очереди: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from '../assets/js/queue.js';

const make = (n) => Array.from({ length: n }, (_, i) => ({ id: `t${i}` }));
const ids = (list) => list.map((item) => (item.track || item).id);
// Детерминированный «случай» для перемешивания
const seeded = () => {
  let seed = 7;
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
};

test('load начинает с выбранного трека и идёт по порядку', () => {
  const queue = createQueue();
  assert.equal(queue.load(make(4), 1).id, 't1');
  assert.equal(queue.next().id, 't2');
  assert.equal(queue.next().id, 't3');
  assert.equal(queue.next(), null, 'в конце без повтора очередь останавливается');
  assert.equal(queue.current().id, 't3');
});

test('повтор всего возвращает к началу, повтор одного держит трек при автоокончании', () => {
  const queue = createQueue();
  queue.load(make(2), 1);
  queue.setRepeat('all');
  assert.equal(queue.next().id, 't0');
  queue.setRepeat('one');
  assert.equal(queue.next({ auto: true }).id, 't0');
  assert.equal(queue.next().id, 't1', 'ручное «дальше» при повторе одного переключает трек');
});

test('cycleRepeat перебирает off → all → one → off', () => {
  const queue = createQueue();
  assert.deepEqual([queue.cycleRepeat(), queue.cycleRepeat(), queue.cycleRepeat()], ['all', 'one', 'off']);
});

test('«Играть следующим» встаёт перед источником, «В очередь» в конец ручной очереди', () => {
  const queue = createQueue();
  queue.load(make(3), 0);
  queue.addToQueue({ id: 'a' });
  queue.playNext({ id: 'b' });
  assert.deepEqual(ids(queue.upcoming()), ['b', 'a', 't1', 't2']);
  assert.equal(queue.next().id, 'b');
  assert.equal(queue.next().id, 'a');
  assert.equal(queue.next().id, 't1');
});

test('prev после трека из ручной очереди возвращает к треку источника', () => {
  const queue = createQueue();
  queue.load(make(3), 1);
  queue.playNext({ id: 'x' });
  queue.next();
  assert.equal(queue.prev().id, 't1');
  assert.equal(queue.prev().id, 't0');
  assert.equal(queue.prev().id, 't0', 'на первом треке остаёмся на нём');
});

test('перемешивание сохраняет текущий трек и все остальные, выключение возвращает порядок', () => {
  const queue = createQueue({ random: seeded() });
  queue.load(make(6), 2);
  queue.setShuffle(true);
  assert.equal(queue.current().id, 't2');
  const upcoming = ids(queue.upcoming());
  assert.equal(upcoming.length, 3, 'после текущего в перемешанной очереди остаются только не сыгранные');
  assert.deepEqual([...upcoming].sort(), ['t3', 't4', 't5']);
  queue.setShuffle(false);
  assert.deepEqual(ids(queue.upcoming()), ['t3', 't4', 't5']);
  assert.equal(queue.next().id, 't3');
});

test('load с перемешиванием ставит выбранный трек первым', () => {
  const queue = createQueue({ random: seeded() });
  queue.load(make(5), 3, { shuffle: true });
  assert.equal(queue.current().id, 't3');
  assert.deepEqual(ids(queue.upcoming()).sort(), ['t0', 't1', 't2', 't4']);
});

test('removeUpcoming и jumpTo работают по общей позиции в «Далее»', () => {
  const queue = createQueue();
  queue.load(make(4), 0);
  queue.addToQueue({ id: 'm' });
  queue.removeUpcoming(0);
  assert.deepEqual(ids(queue.upcoming()), ['t1', 't2', 't3']);
  queue.removeUpcoming(1);
  assert.deepEqual(ids(queue.upcoming()), ['t1', 't3']);
  assert.equal(queue.jumpTo(1).id, 't3');
  assert.deepEqual(ids(queue.upcoming()), []);
});

test('snapshot и restore переносят состояние', () => {
  const first = createQueue();
  first.load(make(3), 1, { source: { label: 'Тест', href: '#/' } });
  first.addToQueue({ id: 'q' });
  first.setRepeat('all');
  const second = createQueue();
  second.restore(first.snapshot());
  assert.equal(second.current().id, 't1');
  assert.equal(second.repeatMode(), 'all');
  assert.deepEqual(ids(second.upcoming()), ['q', 't2']);
  assert.equal(second.source().label, 'Тест');
});

test('пустая очередь ничего не играет', () => {
  const queue = createQueue();
  assert.equal(queue.load([], 0), null);
  assert.equal(queue.next(), null);
  assert.equal(queue.prev(), null);
});
