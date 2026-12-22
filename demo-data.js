/*
 * My Year in Data — demo data generator.
 *
 * A year is stored as a flat array: days × 48 half-hour slots, starting at
 * 00:00. Values are indexes into CATEGORIES (see app.js).
 * The generator is deterministic: the same year always produces the same
 * "life" until the user edits cells, so the demo feels like a real archive.
 */
(function (root) {
  'use strict';

  const SLOTS = 48;

  // Category indexes, kept in sync with CATEGORIES in app.js.
  const SLEEP = 0;
  const PASSIVE = 1;
  const RECREATION = 2;
  const FRIENDS = 3;
  const FAMILY = 4;
  const READING = 5;
  const EXERCISE = 6;
  const PRODUCTIVE = 7;
  const WORK = 8;

  const ID = ['sleep', 'passive', 'recreation', 'friends', 'family', 'reading', 'exercise', 'productive', 'work'];
  const NAME_TO_ID = { passive: PASSIVE, recreation: RECREATION, friends: FRIENDS, family: FAMILY, reading: READING, exercise: EXERCISE, productive: PRODUCTIVE, work: WORK };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedFor(year, dayIndex) {
    let h = (year * 2654435761) >>> 0;
    h ^= Math.imul(dayIndex + 1, 40503);
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function isVacation(month, day) {
    if (month === 1 && day <= 7) return true; // new year holidays
    if (month === 5 && (day <= 4 || (day >= 9 && day <= 11))) return true; // may holidays
    if (month === 7 && day >= 20) return true; // summer break
    if (month === 8 && day <= 2) return true;
    if (month === 12 && day >= 29) return true;
    return false;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  // Balanced random pick: weights is an object { categoryIndex: weight }.
  function weightedPick(rng, weights) {
    let total = 0;
    for (const key in weights) total += weights[key];
    if (total <= 0) return PASSIVE;
    let roll = rng() * total;
    for (const key in weights) {
      roll -= weights[key];
      if (roll <= 0) return Number(key);
    }
    return PASSIVE;
  }

  function bucketFor(slot) {
    if (slot < 24) return 0; // morning: 00:00–12:00
    if (slot < 34) return 1; // afternoon: 12:00–17:00
    if (slot < 43) return 2; // evening: 17:00–21:30
    return 3; // late evening: 21:30–24:00
  }

  function weightsFor(mode, dow, bucket) {
    const friday = dow === 5;
    const saturday = dow === 6;
    const sunday = dow === 0;

    if (mode === 'work') {
      if (bucket === 2) {
        if (friday) return { 1: 16, 2: 17, 3: 29, 4: 6, 5: 8, 6: 2, 7: 9, 8: 2 };
        return { 1: 24, 2: 15, 3: 8, 4: 10, 5: 9, 6: 2, 7: 17, 8: 4 };
      }
      if (friday) return { 1: 16, 2: 22, 3: 21, 4: 5, 5: 18, 6: 0, 7: 6, 8: 1 };
      return { 1: 23, 2: 17, 3: 5, 4: 7, 5: 27, 6: 0, 7: 10, 8: 3 };
    }

    if (mode === 'vacation') {
      if (bucket === 0) return { 1: 34, 2: 15, 3: 5, 4: 6, 5: 20, 6: 8, 7: 2, 8: 0 };
      if (bucket === 1) return { 1: 17, 2: 22, 3: 22, 4: 19, 5: 12, 6: 4, 7: 2, 8: 0 };
      if (bucket === 2) return { 1: 18, 2: 19, 3: 27, 4: 20, 5: 11, 6: 2, 7: 3, 8: 1 };
      return { 1: 24, 2: 24, 3: 14, 4: 10, 5: 25, 6: 0, 7: 2, 8: 0 };
    }

    // Weekend or a weekday off.
    if (bucket === 0) return { 1: 34, 2: 10, 3: 4, 4: 6, 5: 18, 6: 8, 7: 9, 8: 1 };
    if (bucket === 1) return { 1: 16, 2: 16, 3: 18, 4: 18, 5: 8, 6: 5, 7: 14, 8: 2 };
    if (bucket === 2) {
      if (sunday) return { 1: 20, 2: 15, 3: 8, 4: 21, 5: 15, 6: 2, 7: 15, 8: 2 };
      if (friday || saturday) return { 1: 14, 2: 15, 3: 30, 4: 12, 5: 8, 6: 2, 7: 12, 8: 2 };
      return { 1: 18, 2: 16, 3: 14, 4: 18, 5: 12, 6: 2, 7: 15, 8: 2 };
    }
    if (sunday) return { 1: 26, 2: 19, 3: 4, 4: 6, 5: 29, 6: 0, 7: 10, 8: 2 };
    return { 1: 18, 2: 24, 3: 18, 4: 5, 5: 24, 6: 0, 7: 10, 8: 1 };
  }

  function blockLength(rng, category, bucket) {
    const r = rng();
    switch (category) {
      case EXERCISE: return 2 + (r < 0.3 ? 1 : 0);
      case READING: return 1 + (r < 0.55 ? 1 : 0) + (r < 0.12 ? 1 : 0);
      case FRIENDS: return 3 + Math.floor(r * 4);
      case FAMILY: return 2 + Math.floor(r * 3);
      case PRODUCTIVE: return (bucket === 3 ? 1 : 2) + Math.floor(r * 3);
      case WORK: return 2 + Math.floor(r * 4);
      case RECREATION: return 2 + Math.floor(r * 3);
      default: return 1 + Math.floor(r * 2) + (rng() < 0.2 ? 1 : 0);
    }
  }

  function generateDay(year, dayIndex, dayCount) {
    const rng = mulberry32(seedFor(year, dayIndex));
    const date = new Date(year, 0, 1 + dayIndex);
    const dow = date.getDay(); // 0 = Sunday
    const month = date.getMonth() + 1;
    const dom = date.getDate();
    const weekend = dow === 0 || dow === 6;
    const vacation = isVacation(month, dom);
    const offChance = rng() < 0.045;
    const mode = vacation ? 'vacation' : weekend ? 'weekend' : offChance ? 'off' : 'work';

    const cells = new Array(SLOTS).fill(SLEEP);

    // Write only into empty cells (keeps earlier anchors intact).
    function put(start, end, category) {
      const a = clamp(Math.floor(start), 0, SLOTS);
      const b = clamp(Math.floor(end), 0, SLOTS);
      for (let i = a; i < b; i++) cells[i] = category;
    }

    function isFree(start, end) {
      if (start < 0 || end > SLOTS) return false;
      for (let i = start; i < end; i++) if (cells[i] !== null) return false;
      return true;
    }

    // 1. Sleep: wake-up determines the inner blue band, bedtime the outer one.
    let wake;
    if (vacation) wake = 16 + Math.floor(rng() * 3) + (rng() < 0.2 ? 1 : 0);
    else if (weekend) wake = 15 + Math.floor(rng() * 3);
    else wake = 13 + Math.floor(rng() * 3);

    if (!vacation && rng() < 0.045) wake = Math.min(19, wake + 2 + Math.floor(rng() * 2));
    wake = clamp(wake, 11, 20);

    let bed;
    if (weekend || vacation) bed = rng() < 0.62 ? SLOTS : 47;
    else bed = rng() < 0.24 ? SLOTS : rng() < 0.78 ? 47 : 46;
    if (wake >= bed - 12) wake = bed - 12;

    put(0, wake, SLEEP);
    put(bed, SLOTS, SLEEP);
    for (let i = wake; i < bed; i++) cells[i] = null;

    // 2. Slow morning: 30–60 minutes for a shower and breakfast.
    const morningLen = 1 + (rng() < 0.45 ? 1 : 0);
    let t = Math.min(wake + morningLen, bed);
    put(wake, t, PASSIVE);

    function fillGap(start, end, weights, avoid) {
      let s = start;
      let prev = avoid === undefined ? null : avoid;
      while (s < end) {
        const w = Object.assign({}, weights);
        if (prev !== null && w[prev] !== undefined) w[prev] *= 0.08;
        const cat = weightedPick(rng, w);
        let len = Math.min(end - s, cat === READING ? 1 + Math.floor(rng() * 2) : cat === PRODUCTIVE ? 1 + Math.floor(rng() * 2) : 1 + Math.floor(rng() * 2));
        put(s, s + len, cat);
        s += len;
        prev = cat;
      }
    }

    function runChain(start, end) {
      let s = start;
      let prev = null;
      let guard = 0;
      while (s < end && guard++ < 64) {
        if (cells[s] !== null) {
          s++;
          prev = null;
          continue;
        }
        const bucket = bucketFor(s);
        const weights = weightsFor(mode, dow, bucket);
        if (prev !== null) weights[prev] = (weights[prev] || 0) * 0.1;
        const cat = weightedPick(rng, weights);
        let len = blockLength(rng, cat, bucket);
        // Stop at the next pre-placed anchor or at bedtime.
        let maxLen = 0;
        while (s + maxLen < end && cells[s + maxLen] === null) maxLen++;
        if (maxLen === 0) { s++; prev = null; continue; }
        len = Math.min(len, maxLen);
        put(s, s + len, cat);
        s += len;
        prev = cat;
      }
    }

    if (mode === 'work') {
      const remote = rng() < 0.34;
      let start = 18 + Math.floor(rng() * 2) + (rng() < 0.12 ? 1 : 0); // 09:00–10:00
      start = Math.max(start, Math.min(t, 20));
      if (t < start) {
        const gapWeights = { 1: 26, 2: 11, 3: 0, 4: 6, 5: 20, 6: 12, 7: 11, 8: 0 };
        fillGap(t, start, gapWeights);
        t = start;
      }
      // Commute (unless working from home) and a slightly variable finish.
      if (!remote && start - 1 >= wake + 1) put(start - 1, start, PASSIVE);
      let end = 36 + Math.floor(rng() * 3) + (rng() < 0.24 ? 1 : 0);
      if (start > 19) end = Math.min(41, end + (start - 19));
      end = clamp(end, start + 12, 41);

      put(start, end, WORK);

      // Lunch and an optional afternoon coffee break.
      const lunchStart = 24 + (rng() < 0.42 ? 1 : 0);
      if (lunchStart > start + 2 && lunchStart + 2 < end) {
        const lunchWeights = { 1: 52, 2: 20, 3: 18, 4: 3, 5: 7, 7: 0, 8: 0 };
        const lunchCat = weightedPick(rng, lunchWeights);
        const lunchLen = 1 + (rng() < 0.38 ? 1 : 0);
        put(lunchStart, lunchStart + lunchLen, lunchCat);

        if (rng() < 0.55) {
          const brk = lunchStart + lunchLen + 2 + Math.floor(rng() * 4);
          if (brk < end - 2) {
            put(brk, brk + 1, rng() < 0.72 ? PASSIVE : RECREATION);
          }
        }
      }
      t = end;

      // Friday evening is for people.
      const fridayOut = dow === 5 && rng() < 0.58;
      const gymChance = fridayOut ? 0.2 : (dow === 1 || dow === 3 || dow === 4 ? 0.4 : dow === 2 ? 0.27 : 0.24);
      const gym = t + 2 < bed - 1 && rng() < gymChance;
      if (gym) {
        put(t, t + 1, PASSIVE); // change clothes / get to the gym
        const len = Math.min(2 + (rng() < 0.3 ? 1 : 0), bed - t - 2);
        put(t + 1, t + 1 + len, EXERCISE);
        t += 1 + len;
        if (t < bed - 1 && rng() < 0.6) { put(t, t + 1, PASSIVE); t += 1; }
      }

      if (fridayOut && t < bed - 2) {
        if (t + 1 < bed) { put(t, t + 1, PASSIVE); t += 1; }
        const len = Math.min(3 + Math.floor(rng() * 4), bed - t);
        if (len >= 2) { put(t, t + len, FRIENDS); t += len; }
      }

      runChain(t, bed);
    } else {
      // Non-working day: pre-place a few anchors, then fill the rest organically.
      const socialDay = dow === 5 || dow === 6 || vacation;
      const exerciseChance = vacation ? 0.42 : weekend ? 0.5 : 0.44;
      const workBlob = !vacation && rng() < 0.065;

      if (workBlob) {
        const ws = 23 + Math.floor(rng() * 4);
        const len = 3 + Math.floor(rng() * 3);
        if (ws >= t + 2 && isFree(ws, ws + len)) put(ws, ws + len, WORK);
      }

      if (rng() < exerciseChance) {
        const morning = rng() < 0.46;
        const es = morning ? 19 + Math.floor(rng() * 3) : 35 + Math.floor(rng() * 4);
        const len = 2 + (rng() < 0.32 ? 1 : 0);
        if (es >= t + 1 && isFree(es, es + len)) put(es, es + len, EXERCISE);
      }

      if (socialDay && rng() < (vacation ? 0.56 : 0.58)) {
        const fs = 36 + Math.floor(rng() * 5);
        const len = 4 + Math.floor(rng() * 3);
        if (fs > t + 2 && isFree(fs, Math.min(fs + len, SLOTS))) {
          put(fs, Math.min(fs + len, SLOTS), FRIENDS);
          if (fs - 1 >= t && isFree(fs - 1, fs)) put(fs - 1, fs, PASSIVE);
        }
      }

      const familyChance = dow === 0 ? 0.6 : vacation ? 0.42 : 0.25;
      if (rng() < familyChance) {
        const fs = rng() < 0.55 ? 25 + Math.floor(rng() * 3) : 36 + Math.floor(rng() * 4);
        const len = 2 + Math.floor(rng() * 3);
        if (fs > t + 1 && isFree(fs, fs + len)) put(fs, fs + len, FAMILY);
      }

      // A slow morning on a day off deserves its own small ritual.
      if (rng() < 0.4) {
        const rs = t + 1 + Math.floor(rng() * 2);
        if (isFree(rs, rs + 2)) put(rs, rs + 2, rng() < 0.55 ? READING : RECREATION);
      }

      runChain(t, bed);
    }

    // Safety net: no empty cells may remain.
    for (let i = 0; i < SLOTS; i++) if (cells[i] === null) cells[i] = PASSIVE;

    return cells;
  }

  function generateYear(year) {
    const dayCount = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
    const cells = new Uint8Array(dayCount * SLOTS);
    for (let d = 0; d < dayCount; d++) {
      const day = generateDay(year, d, dayCount);
      cells.set(day, d * SLOTS);
    }
    return { year, dayCount, slots: SLOTS, cells };
  }

  root.YearDemoData = { generateYear, SLOTS, ID };
})(typeof window !== 'undefined' ? window : globalThis);
