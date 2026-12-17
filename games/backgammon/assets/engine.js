/* Shesh-besh (backgammon) rules engine. No DOM; runs in the browser (window.ShesBesh) and in Node tests.
 *
 * Board (absolute): pts[1..24]. Positive counts = the player (moves 24 -> 1, bears off below 1).
 * Negative counts = the barber (moves 1 -> 24, bears off above 24). Standard rules, no doubling cube.
 *
 * Most functions work on a "view": the board seen by the side to move, who always moves high -> low:
 *   { p: Int array 0..25 (p[i] > 0 mine, < 0 theirs), bar, oppBar, off, oppOff }
 * A step is { from, to, die }: from 25 = from the bar, to 0 = borne off. */
(function (root) {
  'use strict';

  const HOME = 6;

  function start() {
    const pts = new Array(26).fill(0);
    pts[24] = 2; pts[13] = 5; pts[8] = 3; pts[6] = 5;          // player
    pts[1] = -2; pts[12] = -5; pts[17] = -3; pts[19] = -5;     // barber
    return { pts, bar: { me: 0, ai: 0 }, off: { me: 0, ai: 0 } };
  }

  function clone(s) { return { pts: s.pts.slice(), bar: { ...s.bar }, off: { ...s.off } }; }

  // side: 'me' (player) or 'ai' (barber)
  function view(s, side) {
    const p = new Array(26).fill(0);
    if (side === 'me') for (let i = 1; i <= 24; i++) p[i] = s.pts[i];
    else for (let i = 1; i <= 24; i++) p[i] = -s.pts[25 - i] || 0;
    const other = side === 'me' ? 'ai' : 'me';
    return { p, bar: s.bar[side], oppBar: s.bar[other], off: s.off[side], oppOff: s.off[other] };
  }
  function unview(v, side) {
    const pts = new Array(26).fill(0);
    if (side === 'me') for (let i = 1; i <= 24; i++) pts[i] = v.p[i];
    else for (let i = 1; i <= 24; i++) pts[25 - i] = -v.p[i] || 0;
    const other = side === 'me' ? 'ai' : 'me';
    return { pts, bar: { [side]: v.bar, [other]: v.oppBar }, off: { [side]: v.off, [other]: v.oppOff } };
  }
  const vclone = v => ({ p: v.p.slice(), bar: v.bar, oppBar: v.oppBar, off: v.off, oppOff: v.oppOff });

  function allHome(v) {
    if (v.bar > 0) return false;
    for (let i = HOME + 1; i <= 24; i++) if (v.p[i] > 0) return false;
    return true;
  }

  // One checker, one die. Returns the new view, or null if illegal.
  function step(v, from, die) {
    if (v.bar > 0 && from !== 25) return null;
    if (from === 25) { if (v.bar <= 0) return null; }
    else if (!(from >= 1 && from <= 24 && v.p[from] > 0)) return null;
    let t = from - die;
    if (t >= 1) {
      if (v.p[t] < -1) return null;                              // blocked by two or more
      const n = vclone(v);
      if (from === 25) n.bar--; else n.p[from]--;
      if (n.p[t] === -1) { n.p[t] = 0; n.oppBar++; }            // hit
      n.p[t]++;
      return n;
    }
    // bearing off
    if (!allHome(v)) return null;
    if (t < 0) for (let i = from + 1; i <= HOME; i++) if (v.p[i] > 0) return null;  // a higher checker must use it
    const n = vclone(v);
    n.p[from]--; n.off++;
    return n;
  }

  function diceList(d1, d2) { return d1 === d2 ? [d1, d1, d1, d1] : [d1, d2]; }
  function without(list, die) { const i = list.indexOf(die); return list.slice(0, i).concat(list.slice(i + 1)); }
  function sources(v) {
    if (v.bar > 0) return [25];
    const out = [];
    for (let i = 24; i >= 1; i--) if (v.p[i] > 0) out.push(i);
    return out;
  }

  // Most dice that can still be played from here (stops early once all can be).
  function maxPlayable(v, dice) {
    if (!dice.length) return 0;
    let best = 0;
    for (const die of new Set(dice)) {
      for (const from of sources(v)) {
        const n = step(v, from, die);
        if (!n) continue;
        const got = 1 + maxPlayable(n, without(dice, die));
        if (got > best) best = got;
        if (best === dice.length) return best;
      }
    }
    return best;
  }

  /* A turn: the dice to play plus the two rules that limit choices:
   *  - play as many dice as possible;
   *  - if only one of two different dice can be played, play the higher one when it can be. */
  function turn(v, d1, d2) {
    const dice = diceList(d1, d2);
    const total = maxPlayable(v, dice);
    let forced = null;
    if (total === 1 && d1 !== d2) {
      const hi = Math.max(d1, d2);
      if (sources(v).some(f => step(v, f, hi))) forced = hi;
    }
    return { dice, total, forced, played: [] };
  }

  // The single steps that keep a fully legal turn possible.
  function legalSteps(v, t) {
    const remaining = t.dice.slice();
    for (const s of t.played) remaining.splice(remaining.indexOf(s.die), 1);
    const need = t.total - t.played.length;
    if (need <= 0) return [];
    const out = [];
    for (const die of new Set(remaining)) {
      if (t.forced && die !== t.forced) continue;
      for (const from of sources(v)) {
        const n = step(v, from, die);
        if (!n) continue;
        if (1 + maxPlayable(n, without(remaining, die)) === need) {
          const to = from - die >= 1 ? from - die : 0;
          out.push({ from, to, die });
        }
      }
    }
    return out;
  }

  /* Where can the checker on `from` go this turn, using one or more dice in a row?
   * Returns [{ to, steps: [...] }] (shortest path to each target). */
  function targetsFrom(v, t, from) {
    const found = new Map();
    (function walk(cur, tt, at, path) {
      for (const s of legalSteps(cur, tt)) {
        if (s.from !== at) continue;
        const nextPath = path.concat(s);
        if (!found.has(s.to) || found.get(s.to).length > nextPath.length) found.set(s.to, nextPath);
        if (s.to !== 0) walk(step(cur, s.from, s.die), { ...tt, played: tt.played.concat(s) }, s.to, nextPath);
      }
    })(v, t, from, []);
    return [...found].map(([to, steps]) => ({ to, steps }));
  }

  // Every distinct end position for a turn (for the barber's choice).
  function finals(v, d1, d2) {
    const t = turn(v, d1, d2);
    const out = new Map();
    if (t.total === 0) return [{ v, steps: [] }];
    const doubles = d1 === d2;
    (function walk(cur, played, lastFrom) {
      if (played.length === t.total) {
        const key = cur.p.join(',') + '|' + cur.bar + '|' + cur.oppBar + '|' + cur.off;
        if (!out.has(key)) out.set(key, { v: cur, steps: played });
        return;
      }
      for (const s of legalSteps(cur, { ...t, played })) {
        if (doubles && s.from > lastFrom) continue;   // order does not matter for doubles: highest first
        walk(step(cur, s.from, s.die), played.concat(s), s.from);
      }
    })(v, [], 25);
    return [...out.values()];
  }

  function pips(v) {
    let mine = v.bar * 25, theirs = v.oppBar * 25;
    for (let i = 1; i <= 24; i++) { if (v.p[i] > 0) mine += v.p[i] * i; else if (v.p[i] < 0) theirs += -v.p[i] * (25 - i); }
    return { mine, theirs };
  }

  // Winner and points: 1 for a win, 2 for mars (the loser bore off none).
  function result(s) {
    if (s.off.me === 15) return { winner: 'me', points: s.off.ai === 0 ? 2 : 1, mars: s.off.ai === 0 };
    if (s.off.ai === 15) return { winner: 'ai', points: s.off.me === 0 ? 2 : 1, mars: s.off.me === 0 };
    return null;
  }

  const api = { start, clone, view, unview, step, turn, legalSteps, targetsFrom, finals, pips, result, allHome, diceList };
  root.ShesBesh = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
