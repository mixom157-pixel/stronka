/*
 * Harmonogram stacji radiowych – czysta logika, bez DOM.
 * Działa w przeglądarce (window.RadioSchedule) i w Node (require).
 *
 * Zasada: każda stacja ma stały epoch i seed. Kolejność utworów (i wstawek)
 * jest wyznaczana deterministycznie z seeda, więc w każdej chwili można
 * policzyć, co „leci teraz”:
 *   pozycja = (now - epoch) mod łączna_długość_playlisty
 * Wszystkie czasy w milisekundach (liczby całkowite).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RadioSchedule = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Zamienia seed (liczba lub tekst) na uint32. */
  function hashSeed(seed) {
    if (typeof seed === 'number' && isFinite(seed)) return seed >>> 0;
    var s = String(seed);
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /** Mały, szybki, deterministyczny PRNG (mulberry32). Zwraca [0, 1). */
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Tasowanie Fishera–Yatesa z podanym PRNG (zwraca nową tablicę). */
  function shuffle(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function byId(a, b) {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  /** Utwór nadaje się do harmonogramu, jeśli ma id i znaną długość (> 0,5 s). */
  function playable(list) {
    return (list || []).filter(function (f) {
      return f && f.id && typeof f.duration === 'number' && isFinite(f.duration) && f.duration > 0.5;
    });
  }

  function toItem(f, kind) {
    return { id: f.id, kind: kind, duration: Math.max(1, Math.round(f.duration * 1000)) };
  }

  /**
   * Buduje harmonogram jednego cyklu stacji.
   * @param {object} o
   * @param {number|string} o.seed     seed stacji
   * @param {Array<{id:string,duration:number}>} o.tracks  utwory (duration w sekundach)
   * @param {Array<{id:string,duration:number}>} [o.jingles] jingle / wstawki DJ-a
   * @param {number} [o.gapMin=2] min. liczba utworów między wstawkami
   * @param {number} [o.gapMax=3] maks. liczba utworów między wstawkami
   * @returns {{items:Array, starts:number[], total:number}|null}
   */
  function buildSchedule(o) {
    var gapMin = o.gapMin || 2;
    var gapMax = Math.max(gapMin, o.gapMax || 3);
    var rng = mulberry32(hashSeed(o.seed));

    // Sortowanie po id = wynik nie zależy od kolejności, w jakiej przyszły dane.
    var tracks = shuffle(playable(o.tracks).sort(byId), rng);
    var jingles = shuffle(playable(o.jingles).sort(byId), rng);

    var items = [];
    if (tracks.length) {
      var nextGap = function () {
        return gapMin + Math.floor(rng() * (gapMax - gapMin + 1));
      };
      var gap = nextGap();
      var since = 0;
      var ji = 0;
      for (var i = 0; i < tracks.length; i++) {
        items.push(toItem(tracks[i], 'track'));
        since++;
        if (jingles.length && since >= gap) {
          items.push(toItem(jingles[ji % jingles.length], 'jingle'));
          ji++;
          since = 0;
          gap = nextGap();
        }
      }
    } else if (jingles.length) {
      // Same wstawki – stacja i tak „gra”.
      for (var k = 0; k < jingles.length; k++) items.push(toItem(jingles[k], 'jingle'));
    }

    if (!items.length) return null;

    var starts = new Array(items.length);
    var total = 0;
    for (var n = 0; n < items.length; n++) {
      starts[n] = total;
      total += items[n].duration;
    }
    return { items: items, starts: starts, total: total };
  }

  /** Indeks ostatniego elementu, którego start <= t (wyszukiwanie binarne). */
  function findIndex(starts, t) {
    var lo = 0;
    var hi = starts.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  function makePos(schedule, epoch, cycle, index) {
    var item = schedule.items[index];
    var startedAt = epoch + cycle * schedule.total + schedule.starts[index];
    return {
      index: index,
      item: item,
      cycle: cycle,
      startedAt: startedAt,
      endsAt: startedAt + item.duration
    };
  }

  /**
   * Co leci na stacji w chwili `now`.
   * @returns {{index:number,item:object,cycle:number,startedAt:number,endsAt:number,offset:number,remaining:number}|null}
   */
  function positionAt(schedule, epoch, now) {
    if (!schedule || !schedule.total) return null;
    var elapsed = now - epoch;
    var cycle = Math.floor(elapsed / schedule.total);
    var inCycle = elapsed - cycle * schedule.total; // zawsze w [0, total) – działa też przed epoch
    var index = findIndex(schedule.starts, inCycle);
    var pos = makePos(schedule, epoch, cycle, index);
    pos.offset = now - pos.startedAt;
    pos.remaining = pos.endsAt - now;
    return pos;
  }

  /** Pozycja elementu następującego po `pos` (od jego początku). */
  function nextPosition(schedule, epoch, pos) {
    var index = pos.index + 1;
    var cycle = pos.cycle;
    if (index >= schedule.items.length) {
      index = 0;
      cycle++;
    }
    var next = makePos(schedule, epoch, cycle, index);
    next.offset = 0;
    next.remaining = next.item.duration;
    return next;
  }

  /** Lista najbliższych `count` elementów, zaczynając od tego, który leci teraz. */
  function upcoming(schedule, epoch, now, count) {
    var out = [];
    var pos = positionAt(schedule, epoch, now);
    if (!pos) return out;
    for (var i = 0; i < count; i++) {
      out.push(pos);
      pos = nextPosition(schedule, epoch, pos);
    }
    return out;
  }

  return {
    hashSeed: hashSeed,
    mulberry32: mulberry32,
    shuffle: shuffle,
    buildSchedule: buildSchedule,
    positionAt: positionAt,
    nextPosition: nextPosition,
    upcoming: upcoming
  };
});
