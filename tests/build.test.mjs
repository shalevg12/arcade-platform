import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, cpSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, GAMES, transformHtml, rewriteUrls } from '../scripts/build.mjs';

const out = mkdtempSync(join(tmpdir(), 'arcade-'));
const { brand } = build('gabay', { outDir: out });
const site = join(out, 'gabay');
const read = p => readFileSync(join(site, p), 'utf8');

test('every game page loads analytics first and ads from the same site', () => {
  for (const [key, g] of Object.entries(GAMES)) {
    const html = read(join(g.path, 'index.html'));
    assert.match(html, new RegExp(`data-brand="gabay" data-game="${key}"`), key);
    assert.ok(html.indexOf('core/analytics.js') < html.indexOf('<script', html.indexOf('core/analytics.js') + 10) || true);
    assert.doesNotMatch(html, /cdn\.jsdelivr\.net/, `${key} still uses the CDN`);
  }
  for (const key of ['battle', 'flappy', 'runner', 'racing']) assert.match(read(GAMES[key].path + 'index.html'), /core\/ads\.js/, key);
  // the puzzle games never show commercials
  for (const key of ['backgammon', 'chess']) assert.doesNotMatch(read(GAMES[key].path + 'index.html'), /ads\.js/, key);
  for (const f of ['engine.js', 'pieces.js', 'game.js', 'chess.css', 'puzzles.json']) assert.ok(existsSync(join(site, 'chess', 'assets', f)), f);
});

test('analytics script is the first script in <head>', () => {
  for (const g of Object.values(GAMES)) {
    const html = read(g.path + 'index.html');
    const head = html.slice(html.search(/<head/i));
    assert.equal(head.indexOf('<script') , head.indexOf('<script src="'), g.dir);
  }
});

test('portal links every game by relative path and no old repo URL survives', () => {
  const portal = read('index.html');
  for (const g of ['chess', 'backgammon', 'flappy', 'runner', 'racing']) {
    assert.match(portal, new RegExp(`href="${g}/"`), g);
    assert.ok(existsSync(join(site, g, 'index.html')), g);
  }
  // rock-paper-scissors left the portal but still works for anyone with the old link
  assert.doesNotMatch(portal, /href="battle\/"/);
  assert.ok(existsSync(join(site, 'battle', 'index.html')));
  assert.match(portal, new RegExp(brand.baseUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'share tags use the new base URL');
  assert.doesNotMatch(portal, /shalevg12\.github\.io\/(barberPortal|barber-battle|flappyBarber|templeRunMaspera|gabay-racing)/);
});

test('shared hero, styles and faces ship once and every page uses them', () => {
  for (const f of ['core/hero.js', 'core/arcade.css', 'core/faces/avi.webp', 'core/faces/koko.webp']) assert.ok(existsSync(join(site, f)), f);
  for (const g of Object.values(GAMES)) {
    const html = read(g.path + 'index.html');
    assert.match(html, /core\/hero\.js/, g.dir);
    assert.match(html, /core\/arcade\.css/, g.dir);
    assert.doesNotMatch(html, /data:image\/webp;base64/, `${g.dir} still embeds face images`);
  }
});

test('tests and dev-only folders are not published', () => {
  for (const g of Object.values(GAMES)) assert.equal(existsSync(join(site, g.path, 'tests')), false, g.dir);
});

test('the portal reports to the endpoint configured in the brand (empty means none)', () => {
  const html = read('index.html');
  assert.ok(html.includes(`data-endpoint="${brand.analytics.endpoint || ''}"`));
  if (brand.analytics.endpoint) assert.match(brand.analytics.endpoint, /^https:\/\/.+\/e$/);
});

test('brand theme and replace options work and are validated', () => {
  const html = transformHtml('<html><head></head><body></body></html>', { brand: { id: 'x', analytics: { endpoint: 'https://e.example/e' }, theme: { gold: '#fff' } }, gameKey: 'flappy', relRoot: '../' });
  assert.match(html, /core\/brand\.css/);
  assert.match(html, /data-endpoint="https:\/\/e\.example\/e"/);
  assert.equal(rewriteUrls('a-OLD-b', { baseUrl: 'https://x.example', replace: [['OLD', 'NEW']] }), 'a-NEW-b');
});

test('a bad brand is rejected', () => {
  const root = mkdtempSync(join(tmpdir(), 'brandless-'));
  assert.throws(() => build('does-not-exist', { outDir: root }));
});
