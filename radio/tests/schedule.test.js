// Testy logiki harmonogramu. Uruchom: npm test  (albo: node --test radio/tests/)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../schedule.js');

// Stały generator danych testowych (żeby testy były powtarzalne).
const rnd = S.mulberry32(12345);
function makeFiles(prefix, n, minSec, maxSec) {
  return Array.from({ length: n }, (_, i) => ({
    id: `${prefix}${String(i).padStart(3, '0')}`,
    duration: minSec + rnd() * (maxSec - minSec)
  }));
}

const tracks = makeFiles('t', 25, 120, 330);
const jingles = makeFiles('j', 6, 4, 25);
const EPOCH = Date.UTC(2026, 10, 1, 12, 0, 0);
const sch = S.buildSchedule({ seed: 987654321, tracks, jingles });

test('ten sam seed = ta sama kolejność; inny seed = inna', () => {
  const a = S.buildSchedule({ seed: 42, tracks, jingles });
  const b = S.buildSchedule({ seed: 42, tracks, jingles });
  const c = S.buildSchedule({ seed: 43, tracks, jingles });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.items.map(i => i.id), c.items.map(i => i.id));
});

test('kolejność plików na wejściu nie ma znaczenia', () => {
  const shuffled = S.shuffle(tracks, S.mulberry32(7));
  const shuffledJ = S.shuffle(jingles, S.mulberry32(8));
  const a = S.buildSchedule({ seed: 'stacja', tracks, jingles });
  const b = S.buildSchedule({ seed: 'stacja', tracks: shuffled, jingles: shuffledJ });
  assert.deepEqual(a, b);
});

test('każdy utwór występuje w cyklu dokładnie raz', () => {
  const ids = sch.items.filter(i => i.kind === 'track').map(i => i.id).sort();
  assert.deepEqual(ids, tracks.map(t => t.id).sort());
});

test('wstawki co 2–3 utwory i nigdy dwie pod rząd', () => {
  let run = 0;
  let jingleCount = 0;
  for (const item of sch.items) {
    if (item.kind === 'track') run++;
    else {
      jingleCount++;
      assert.ok(run === 2 || run === 3, `przerwa ${run} utworów`);
      run = 0;
    }
  }
  assert.ok(run <= 3);
  assert.ok(jingleCount >= Math.floor(tracks.length / 3));
});

test('łączna długość = suma elementów, starty rosnące', () => {
  const sum = sch.items.reduce((s, i) => s + i.duration, 0);
  assert.equal(sch.total, sum);
  for (let i = 1; i < sch.starts.length; i++) assert.ok(sch.starts[i] > sch.starts[i - 1]);
});

test('wywołania w różnych chwilach tego samego utworu dają ten sam start', () => {
  const r = S.mulberry32(99);
  for (let k = 0; k < 2000; k++) {
    const t1 = EPOCH + Math.floor(r() * 30 * 24 * 3600e3); // dowolna chwila w ciągu 30 dni
    const p1 = S.positionAt(sch, EPOCH, t1);
    const dt = Math.floor(r() * p1.remaining); // druga chwila nadal w tym samym utworze
    const p2 = S.positionAt(sch, EPOCH, t1 + dt);
    assert.equal(p2.index, p1.index);
    assert.equal(p2.cycle, p1.cycle);
    assert.equal(p2.startedAt, p1.startedAt);
    assert.equal(p2.offset - p1.offset, dt);
    assert.ok(p1.offset >= 0 && p1.offset < p1.item.duration);
    assert.equal(p1.startedAt + p1.offset, t1);
  }
});

test('koniec utworu = początek następnego (bez dziur i nakładek)', () => {
  let pos = S.positionAt(sch, EPOCH, EPOCH + 5 * 3600e3);
  for (let k = 0; k < sch.items.length * 3; k++) {
    const atEnd = S.positionAt(sch, EPOCH, pos.endsAt);
    const next = S.nextPosition(sch, EPOCH, pos);
    assert.equal(atEnd.offset, 0);
    assert.equal(atEnd.index, next.index);
    assert.equal(atEnd.startedAt, next.startedAt);
    assert.equal(atEnd.startedAt, pos.endsAt);
    // 1 ms wcześniej to jeszcze poprzedni utwór
    const before = S.positionAt(sch, EPOCH, pos.endsAt - 1);
    assert.equal(before.index, pos.index);
    pos = next;
  }
});

test('słuchacz „przeskakujący” w losowych chwilach widzi spójną oś czasu', () => {
  // Idąc krokami nextPosition od chwili t1 musimy trafić dokładnie w positionAt(t2).
  const r = S.mulberry32(2024);
  for (let k = 0; k < 300; k++) {
    const t1 = EPOCH + Math.floor(r() * 10 * 24 * 3600e3);
    const t2 = t1 + Math.floor(r() * 6 * 3600e3);
    let walk = S.positionAt(sch, EPOCH, t1);
    while (walk.endsAt <= t2) walk = S.nextPosition(sch, EPOCH, walk);
    const direct = S.positionAt(sch, EPOCH, t2);
    assert.equal(walk.index, direct.index);
    assert.equal(walk.startedAt, direct.startedAt);
  }
});

test('playlista powtarza się co pełny cykl', () => {
  for (const t of [EPOCH, EPOCH + 1, EPOCH + 123456789, EPOCH + 9e9]) {
    const a = S.positionAt(sch, EPOCH, t);
    const b = S.positionAt(sch, EPOCH, t + sch.total);
    const c = S.positionAt(sch, EPOCH, t + 7 * sch.total);
    assert.equal(a.index, b.index);
    assert.equal(a.offset, b.offset);
    assert.equal(a.index, c.index);
    assert.equal(a.offset, c.offset);
    assert.equal(b.cycle, a.cycle + 1);
  }
});

test('działa także dla chwil przed epoch', () => {
  const p = S.positionAt(sch, EPOCH, EPOCH - 1);
  assert.equal(p.index, sch.items.length - 1);
  assert.equal(p.cycle, -1);
  assert.equal(p.remaining, 1);
  const q = S.positionAt(sch, EPOCH, EPOCH);
  assert.equal(q.index, 0);
  assert.equal(q.offset, 0);
});

test('różne stacje (różne epoch) grają niezależnie', () => {
  const now = EPOCH + 1e9;
  const s2 = S.buildSchedule({ seed: 1, tracks, jingles });
  const a = S.positionAt(sch, EPOCH, now);
  const b = S.positionAt(s2, EPOCH + 777777, now);
  assert.ok(a && b);
  assert.ok(a.item.id !== b.item.id || a.offset !== b.offset);
});

test('pliki bez znanej długości są pomijane; pusta stacja = null', () => {
  assert.equal(S.buildSchedule({ seed: 1, tracks: [] }), null);
  assert.equal(S.positionAt(null, EPOCH, EPOCH), null);
  const s = S.buildSchedule({
    seed: 1,
    tracks: [{ id: 'a', duration: 0 }, { id: 'b', duration: NaN }, { id: 'c', duration: 100 }]
  });
  assert.equal(s.items.length, 1);
  assert.equal(s.items[0].id, 'c');
});

test('same jingle też tworzą playlistę', () => {
  const s = S.buildSchedule({ seed: 5, tracks: [], jingles });
  assert.equal(s.items.length, jingles.length);
  assert.ok(s.items.every(i => i.kind === 'jingle'));
});

test('upcoming zwraca kolejne elementy w ciągłym czasie', () => {
  const list = S.upcoming(sch, EPOCH, EPOCH + 4242424, 8);
  assert.equal(list.length, 8);
  for (let i = 1; i < list.length; i++) assert.equal(list[i].startedAt, list[i - 1].endsAt);
});
