import test from 'node:test';
import assert from 'node:assert/strict';
await import('../games/backgammon/assets/engine.js');
await import('../games/backgammon/assets/ai.js');
const E = globalThis.ShesBesh, AI = globalThis.ShesBeshAI;

// Build a position: me / ai = { point: count } in absolute points (player moves 24 -> 1).
function pos({ me = {}, ai = {}, bar = {}, off = {} }) {
  const s = { pts: new Array(26).fill(0), bar: { me: 0, ai: 0, ...bar }, off: { me: 0, ai: 0, ...off } };
  for (const [k, n] of Object.entries(me)) s.pts[+k] += n;
  for (const [k, n] of Object.entries(ai)) s.pts[+k] -= n;
  return s;
}
const count = (s, side) => s.bar[side] + s.off[side] + s.pts.reduce((a, x) => a + (side === 'me' ? Math.max(x, 0) : Math.max(-x, 0)), 0);
const stepsKey = list => list.map(s => `${s.from}/${s.die}`).sort().join(' ');

test('the starting position has 15 checkers and 167 pips each, mirrored', () => {
  const s = E.start();
  assert.equal(count(s, 'me'), 15); assert.equal(count(s, 'ai'), 15);
  assert.deepEqual(E.pips(E.view(s, 'me')), { mine: 167, theirs: 167 });
  assert.deepEqual(E.view(s, 'ai').p, E.view(s, 'me').p);
});

test('opening 3-1 can make the five point', () => {
  const v = E.view(E.start(), 'me');
  const t = E.turn(v, 3, 1);
  assert.equal(t.total, 2);
  const legal = E.legalSteps(v, t);
  assert.ok(legal.some(s => s.from === 8 && s.to === 5) && legal.some(s => s.from === 6 && s.to === 5));
  assert.ok(E.finals(v, 3, 1).some(o => o.v.p[5] === 2 && o.v.p[8] === 2 && o.v.p[6] === 4));
});

test('a checker on the bar must come in first, and a closed point keeps it out', () => {
  const s = pos({ me: { 6: 14 }, ai: { 20: 2, 1: 13 }, bar: { me: 1 } });
  const v = E.view(s, 'me');
  assert.equal(E.turn(v, 5, 5).total, 0, '5-5 cannot enter on a closed 20');
  const t = E.turn(v, 5, 2);
  assert.deepEqual(E.legalSteps(v, t).map(x => [x.from, x.to]), [[25, 23]]);
  assert.equal(E.step(v, 6, 2), null, 'nothing else moves while on the bar');
});

test('landing on a lone barber checker sends it to the bar', () => {
  const s = pos({ me: { 8: 1, 6: 14 }, ai: { 5: 1, 24: 14 } });
  const n = E.step(E.view(s, 'me'), 8, 3);
  assert.equal(n.p[5], 1); assert.equal(n.oppBar, 1);
  const back = E.unview(n, 'me');
  assert.equal(back.bar.ai, 1); assert.equal(count(back, 'ai'), 15);
});

test('bearing off: only when all are home; a big die only from the highest point', () => {
  const v = E.view(pos({ me: { 5: 1, 3: 1 }, ai: { 24: 15 }, off: { me: 13 } }), 'me');
  assert.equal(E.step(v, 3, 6), null, 'the 5 point checker must use the 6 first');
  assert.equal(E.step(v, 5, 6).off, 14);
  assert.equal(E.step(v, 3, 3).off, 14, 'exact number is always fine');
  const notHome = E.view(pos({ me: { 7: 1, 3: 1 }, ai: { 24: 15 }, off: { me: 13 } }), 'me');
  assert.equal(E.step(notHome, 3, 3), null);
});

test('play both dice when you can: the order that blocks the second die is not offered', () => {
  const v = E.view(pos({ me: { 10: 1 }, ai: { 4: 2, 24: 13 }, off: { me: 14 } }), 'me');
  const t = E.turn(v, 6, 3);
  assert.equal(t.total, 2);
  assert.equal(stepsKey(E.legalSteps(v, t)), '10/3', 'starting with the 6 lands on the closed 4');
});

test('if only one die can be played, it must be the higher one', () => {
  const v = E.view(pos({ me: { 13: 1 }, ai: { 2: 2, 24: 13 }, off: { me: 14 } }), 'me');
  const t = E.turn(v, 6, 5);
  assert.equal(t.total, 1); assert.equal(t.forced, 6);
  assert.equal(stepsKey(E.legalSteps(v, t)), '13/6');
});

test('doubles are played four times; one checker runs until a closed point stops it', () => {
  const v = E.view(E.start(), 'me');
  const t = E.turn(v, 3, 3);
  assert.equal(t.total, 4);
  const far = E.targetsFrom(v, t, 24).map(x => x.to).sort((a, b) => a - b);
  assert.deepEqual(far, [15, 18, 21], 'the barber holds 12 at the start');
  assert.equal(E.targetsFrom(v, t, 24).find(x => x.to === 18).steps.length, 2);
});

test('a target reached with both dice goes through a legal middle point', () => {
  const v = E.view(pos({ me: { 13: 1, 6: 14 }, ai: { 8: 2, 24: 13 } }), 'me');
  const t = E.turn(v, 5, 3);
  const combo = E.targetsFrom(v, t, 13).find(x => x.to === 5);
  assert.ok(combo, '13 -> 5 is possible via 10');
  assert.deepEqual(combo.steps.map(s => s.to), [10, 5], 'not via the closed 8');
});

test('mars counts double', () => {
  assert.deepEqual(E.result(pos({ ai: { 1: 15 }, off: { me: 15 } })), { winner: 'me', points: 2, mars: true });
  assert.deepEqual(E.result(pos({ me: { 3: 1 }, off: { ai: 15, me: 14 } })), { winner: 'ai', points: 1, mars: false });
  assert.equal(E.result(E.start()), null);
});

function play(pickMe, pickAi, rnd) {
  let s = E.start(), side = 'me', turns = 0;
  while (!E.result(s)) {
    if (++turns > 2000) throw new Error('game never ended');
    const d1 = 1 + Math.floor(rnd() * 6), d2 = 1 + Math.floor(rnd() * 6);
    let v = E.view(s, side);
    const steps = side === 'me' ? pickMe(s, v, d1, d2, rnd) : pickAi(s, v, d1, d2, rnd);
    const t = E.turn(v, d1, d2);
    for (const st of steps) {
      assert.ok(E.legalSteps(v, t).some(x => x.from === st.from && x.die === st.die), `illegal step ${JSON.stringify(st)}`);
      v = E.step(v, st.from, st.die); t.played.push(st);
    }
    assert.equal(t.played.length, t.total, 'played every die it could');
    s = E.unview(v, side);
    assert.equal(count(s, 'me'), 15); assert.equal(count(s, 'ai'), 15);
    side = side === 'me' ? 'ai' : 'me';
  }
  return E.result(s);
}
const randomPick = (s, v, d1, d2, rnd) => { const f = E.finals(v, d1, d2); return f[Math.floor(rnd() * f.length)].steps; };
const aiPick = (s, v, d1, d2) => AI.choose(s, d1, d2, 2);
function seeded(n) { return () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648); }

test('300 random games: every step legal, no checker lost, every game ends', () => {
  const rnd = seeded(7);
  for (let i = 0; i < 300; i++) play(randomPick, randomPick, rnd);
});

test('the barber clearly beats random play', () => {
  const rnd = seeded(42);
  let wins = 0;
  for (let i = 0; i < 60; i++) if (play(randomPick, aiPick, rnd).winner === 'ai') wins++;
  assert.ok(wins >= 48, `barber won ${wins}/60`);
});
