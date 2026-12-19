import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { clean } from '../infra/analytics-worker/worker.js';

const good = { type: 'game_over', brand: 'gabay', game: 'flappy', did: 'a1b2c3d4e5f6a1b2c3d4e5f6', sid: '0123456789abcdef01234567' };

function fakeEnv() {
  const inserted = [];
  return {
    inserted,
    ALLOWED_ORIGINS: 'https://shalevg12.github.io',
    REPORT_TOKEN: 'secret-token',
    DB: {
      prepare: sql => ({ bind: (...args) => ({ sql, args, all: async () => ({ results: [] }) }) }),
      batch: async stmts => { inserted.push(...stmts); }
    }
  };
}
const post = (body, headers = {}) => new Request('https://w.example/e', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers });

test('clean accepts a valid event and rejects bad ones', () => {
  assert.deepEqual(clean(good), { ...good, ms: null, spot: null });
  for (const bad of [{ ...good, type: 'drop table' }, { ...good, brand: 'a b' }, { ...good, did: 'xyz' }, null, 'x']) assert.equal(clean(bad), null);
  assert.equal(clean({ ...good, ms: 10 ** 12 }).ms, 86400000);
  assert.equal(clean({ ...good, type: 'level_done', spot: 'l17' }).spot, 'l17', 'a chess level counts');
});

test('POST /e stores valid events only and caps the batch', async () => {
  const env = fakeEnv();
  const events = [good, { ...good, type: 'nope' }, ...Array(20).fill(good)];
  const res = await worker.fetch(post({ events }), env);
  assert.equal(res.status, 204);
  assert.ok(env.inserted.length > 0 && env.inserted.length <= 10);
  assert.equal(env.inserted[0].args.length, 8);
});

test('POST /e with garbage returns 400 and stores nothing', async () => {
  const env = fakeEnv();
  assert.equal((await worker.fetch(post('not json'), env)).status, 400);
  assert.equal((await worker.fetch(post({ events: [{ type: 'x' }] }), env)).status, 400);
  assert.equal(env.inserted.length, 0);
});

test('CORS only echoes allowed origins', async () => {
  const ok = await worker.fetch(post({ events: [good] }, { origin: 'https://shalevg12.github.io' }), fakeEnv());
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://shalevg12.github.io');
  const other = await worker.fetch(post({ events: [good] }, { origin: 'https://evil.example' }), fakeEnv());
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});

test('GET /report needs the token', async () => {
  const env = fakeEnv();
  assert.equal((await worker.fetch(new Request('https://w.example/report'), env)).status, 403);
  assert.equal((await worker.fetch(new Request('https://w.example/report?token=wrong'), env)).status, 403);
  const res = await worker.fetch(new Request('https://w.example/report?token=secret-token&days=7'), env);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).days, 7);
  assert.equal((await worker.fetch(new Request('https://w.example/report?token=x'), { ...env, REPORT_TOKEN: undefined })).status, 403);
});

import { cleanScore, cleanNick, weekOf } from '../infra/analytics-worker/worker.js';
const score = { brand: 'gabay', game: 'flappy', bid: 'abcdef0123456789abcd', nick: 'דני', hero: 'avi', score: 23 };

test('leaderboard accepts a nickname and a plausible score, rejects the rest', () => {
  assert.deepEqual(cleanScore(score), score);
  assert.ok(cleanScore({ ...score, game: 'backgammon', score: 12 }), 'shesh-besh points are accepted');
  assert.equal(cleanNick('  Dani  K '), 'Dani K');
  for (const bad of ['a', 'x'.repeat(15), 'http://x.co', '0541234567', 'זונה123', '<b>', '']) assert.equal(cleanNick(bad), null, bad);
  for (const bad of [{ ...score, score: 0 }, { ...score, score: 1000 }, { ...score, game: 'battle', score: 501 }, { ...score, game: 'backgammon', score: 1001 }, { ...score, game: 'pong' }, { ...score, hero: 'x' }, { ...score, bid: 'short' }, { ...score, nick: 'f u c k' }])
    assert.equal(cleanScore(bad), null, JSON.stringify(bad));
});

test('the week starts on Sunday, Israel time', () => {
  assert.equal(weekOf(new Date('2026-12-17T10:00:00Z')), '2026-12-13');   // Thursday
  assert.equal(weekOf(new Date('2026-12-19T22:30:00Z')), '2026-12-20');   // Sunday 00:30 in Israel (UTC+2)
  assert.equal(weekOf(new Date('2026-12-19T21:30:00Z')), '2026-12-13');   // still Saturday 23:30 in Israel
  assert.equal(weekOf(new Date('2026-12-13T00:00:00Z')), '2026-12-13');
});

test('POST /s stores the score and answers with rank and table; GET /top lists the week', async () => {
  const calls = [];
  const env = { ALLOWED_ORIGINS: 'https://shalevg12.github.io', DB: { prepare: sql => ({ bind: (...args) => {
    calls.push({ sql, args });
    return { first: async () => sql.includes('RETURNING') ? { score: 23 } : sql.includes('ORDER BY score ASC') ? { nick: 'רון', score: 40 } : { rank: 2, players: 5 },
             all: async () => ({ results: [{ id: 1, nick: 'רון', hero: 'koko', score: 40, me: 0 }, { id: 2, nick: 'דני', hero: 'avi', score: 23, me: 1 }] }) };
  } }) } };
  const res = await worker.fetch(new Request('https://w.example/s', { method: 'POST', body: JSON.stringify(score), headers: { origin: 'https://shalevg12.github.io' } }), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://shalevg12.github.io');
  const j = await res.json();
  assert.equal(j.rank, 2); assert.equal(j.improved, true); assert.deepEqual(j.above, { nick: 'רון', score: 40 }); assert.equal(j.top[1].me, true);
  assert.ok(!JSON.stringify(j).includes(score.bid), 'never echoes device ids');
  const top = await worker.fetch(new Request('https://w.example/top?brand=gabay&game=flappy'), env);
  assert.equal((await top.json()).top.length, 2);
  assert.equal((await worker.fetch(new Request('https://w.example/s', { method: 'POST', body: JSON.stringify({ ...score, score: 5000 }) }), env)).status, 400);
  assert.equal((await worker.fetch(new Request('https://w.example/hide?token=nope&id=1'), { ...env, REPORT_TOKEN: 'secret' })).status, 403);
});
