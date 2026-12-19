#!/usr/bin/env node
// Build one static site per brand: node scripts/build.mjs [brandId ...]
// Output: dist/<brand>/  (portal at the root, each game in its own folder, shared code in core/)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEGACY_ORIGIN = 'https://shalevg12.github.io/';
// dir = folder under games/, path = folder in the built site, legacy = the old standalone repo name
export const GAMES = {
  portal:  { dir: 'portal',  path: '',        legacy: 'barberPortal' },
  battle:  { dir: 'battle',  path: 'battle/', legacy: 'barber-battle' },
  flappy:  { dir: 'flappy',  path: 'flappy/', legacy: 'flappyBarber' },
  runner:  { dir: 'runner',  path: 'runner/', legacy: 'templeRunMaspera' },
  racing:  { dir: 'racing',  path: 'racing/', legacy: 'gabay-racing' },
  backgammon: { dir: 'backgammon', path: 'backgammon/', legacy: 'shesh-besh-none' },
  chess:   { dir: 'chess',   path: 'chess/',  legacy: 'chess-none' }   // new, no old repo
};
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);
const SKIP_DIRS = new Set(['tests', 'node_modules', '.git', '.github', 'scripts']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}

export function loadBrand(id) {
  const file = join(ROOT, 'brands', id, 'brand.json');
  const b = JSON.parse(readFileSync(file, 'utf8'));
  if (b.id !== id) throw new Error(`brands/${id}/brand.json has id "${b.id}"`);
  if (!/^https?:\/\/[^\s/]+(\/[^\s]*)?$/.test(b.baseUrl || '')) throw new Error(`${id}: baseUrl must be an absolute http(s) URL`);
  b.baseUrl = b.baseUrl.replace(/\/+$/, '');
  b.analytics = { endpoint: '', ...(b.analytics || {}) };
  if (b.analytics.endpoint && !/^https:\/\//.test(b.analytics.endpoint)) throw new Error(`${id}: analytics.endpoint must be https`);
  return b;
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function transformHtml(html, { brand, gameKey, relRoot }) {
  // 1. The shared ads script now ships with the site (no third-party CDN).
  html = html.replace(/<script async src="https:\/\/cdn\.jsdelivr\.net\/gh\/shalevg12\/barberCommon@[0-9a-f]+\/ads\.js"\s+integrity="[^"]+"\s+crossorigin="anonymous"><\/script>/g,
    `<script async src="${relRoot}core/ads.js"></script>`);
  // 2. Analytics goes first in <head> so games can call ArcadeStats immediately.
  const tag = `<script src="${relRoot}core/analytics.js" data-endpoint="${esc(brand.analytics.endpoint)}" data-brand="${esc(brand.id)}" data-game="${esc(gameKey)}"></script>`;
  if (!/<head[^>]*>/i.test(html)) throw new Error(`no <head> in page for ${gameKey}`);
  html = html.replace(/<head[^>]*>/i, m => `${m}\n  ${tag}\n  <script src="${relRoot}core/hero.js"></script>\n  <script src="${relRoot}core/board.js" defer></script>`);
  html = html.replace(/<\/head>/i, `  <link rel="stylesheet" href="${relRoot}core/arcade.css">\n</head>`);
  // 3. Optional theme overrides.
  if (brand.theme && Object.keys(brand.theme).length) html = html.replace(/<\/head>/i, `  <link rel="stylesheet" href="${relRoot}core/brand.css">\n</head>`);
  return html;
}

export function rewriteUrls(text, brand) {
  for (const g of Object.values(GAMES)) text = text.split(`${LEGACY_ORIGIN}${g.legacy}/`).join(`${brand.baseUrl}/${g.path}`);
  for (const [from, to] of brand.replace || []) text = text.split(from).join(to);
  return text;
}

export function build(id, { outDir = join(ROOT, 'dist') } = {}) {
  const brand = loadBrand(id);
  const out = join(outDir, id);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'core'), { recursive: true });
  for (const f of ['analytics.js', 'hero.js', 'board.js', 'arcade.css']) cpSync(join(ROOT, 'core', f), join(out, 'core', f));
  cpSync(join(ROOT, 'core', 'faces'), join(out, 'core', 'faces'), { recursive: true });
  cpSync(join(ROOT, 'core', 'ads', 'ads.js'), join(out, 'core', 'ads.js'));
  if (brand.theme && Object.keys(brand.theme).length) {
    const vars = Object.entries(brand.theme).map(([k, v]) => {
      if (!/^[a-z0-9-]+$/i.test(k) || /[;{}<>]/.test(v)) throw new Error(`${id}: bad theme entry ${k}`);
      return `--${k}:${v}`;
    }).join(';');
    writeFileSync(join(out, 'core', 'brand.css'), `:root{${vars}}\n`);
  }
  const files = [];
  for (const [key, g] of Object.entries(GAMES)) {
    const src = join(ROOT, 'games', g.dir), dst = join(out, g.path);
    for (const file of walk(src)) {
      const rel = relative(src, file);
      const target = join(dst, rel);
      mkdirSync(dirname(target), { recursive: true });
      if (!TEXT.has(extname(file))) { cpSync(file, target); files.push(target); continue; }
      let text = readFileSync(file, 'utf8');
      text = rewriteUrls(text, brand);
      if (extname(file) === '.html' && rel === 'index.html') {
        const relRoot = g.path ? '../'.repeat(g.path.split('/').filter(Boolean).length) : './';
        text = transformHtml(text, { brand, gameKey: key, relRoot });
      }
      writeFileSync(target, text);
      files.push(target);
    }
    // brand asset overlay: brands/<id>/assets/<game>/... replaces game files with the same name
    const overlay = join(ROOT, 'brands', id, 'assets', key);
    if (existsSync(overlay)) cpSync(overlay, dst, { recursive: true });
  }
  writeFileSync(join(out, '.nojekyll'), '');
  verify(out, brand);
  return { brand, out, files: files.length };
}

// Fail the build if anything still points at the old standalone repos or the CDN.
export function verify(out, brand) {
  const bad = [];
  for (const file of walk(out)) {
    if (!TEXT.has(extname(file))) continue;
    const text = readFileSync(file, 'utf8');
    if (/cdn\.jsdelivr\.net\/gh\/shalevg12/.test(text) && !file.endsWith(`${sep}ads.js`)) bad.push(`${relative(out, file)}: still loads ads from the CDN`);
    for (const g of Object.values(GAMES)) if (!(brand.replace || []).length && text.includes(`${LEGACY_ORIGIN}${g.legacy}/`)) bad.push(`${relative(out, file)}: old URL for ${g.legacy}`);
  }
  if (bad.length) throw new Error('Build verification failed:\n  ' + bad.join('\n  '));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(join(ROOT, 'brands')).filter(n => existsSync(join(ROOT, 'brands', n, 'brand.json')));
  for (const id of ids) { const r = build(id); console.log(`built ${r.brand.id} -> ${relative(ROOT, r.out)} (${r.files} files)`); }
}
