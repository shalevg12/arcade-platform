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
