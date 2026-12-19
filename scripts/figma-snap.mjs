// Figma capture tool. Renders a page of the local build at phone size and freezes it into one self-contained HTML
// file that lays out the same in any viewport, ready for Figma's html_to_figma import (use cssSelector "body"):
// stylesheets inlined with @media resolved for the phone, vw/vh turned into px, position:fixed turned into absolute
// inside the body, images and canvases as data URIs, scripts removed. A PNG screenshot is written next to it.
//
// Needs Playwright with Chromium (not a project dependency: install it globally, or use the copy preinstalled in
// the cloud dev container) and the built site served locally:
//   npm run build && (cd dist/gabay && python3 -m http.server 8765)
// usage:
//   node scripts/figma-snap.mjs <url> <out.html> [init-js run before page scripts] [after-load js]
//   node scripts/figma-snap.mjs --all [out-dir]     every screen in SCREENS below (default out-dir: snaps/)
// env: W, H (viewport, default 390x844), WAIT (ms after load, default 1800), TAP=x,y (a real tap before waiting)
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

// name | path | after-load js | W | H | WAIT. The hero is set to Koko before each page loads, except on names
// containing "pick" (a first visit).
const SCREENS = `
portal-1-pick|||||
portal-2-home|||||
flappy-1-home|flappy/||||
flappy-2-play|flappy/|document.getElementById('startBtn').click()|||450
flappy-3-over|flappy/|document.getElementById('startBtn').click()|||4000
runner-1-menu|runner/||||
runner-2-play|runner/|document.getElementById('startBtn').click()|||1500
racing-1-garage|racing/||||
racing-2-drive|racing/|document.getElementById('start').click()|||1500
battle-1-home|battle/||||
battle-2-duel|battle/|document.getElementById('startBtn').click()|||
backgammon-1-start|backgammon/||844|390|
backgammon-2-rolled|backgammon/|document.getElementById('rollBtn').click()|844|390|2500
chess-1-map|chess/||||
chess-2-puzzle|chess/|document.querySelector('[data-level]')?.click()|||
`;
const BASE = process.env.BASE || 'http://localhost:8765/';
const HERO = "localStorage.setItem('arcade:hero','koko')";
const browser = await chromium.launch();
const args = process.argv.slice(2);
if (args[0] === '--all') {
  const dir = args[1] || 'snaps';
  mkdirSync(dir, { recursive: true });
  for (const line of SCREENS.trim().split('\n')) {
    const [name, path, after, w, h, wait] = line.split('|');
    try { await snap(BASE + path, `${dir}/${name}.html`, name.includes('pick') ? '' : HERO, after, { W: +(w || 390), H: +(h || 844), WAIT: +(wait || 1800) }); }
    catch (e) { console.error(name, e.message.split('\n')[0]); }
  }
} else {
  const [url, out, init, after] = args;
  if (!out) { console.error('usage: node scripts/figma-snap.mjs <url> <out.html> [init-js] [after-js] | --all [dir]'); process.exit(1); }
  await snap(url, out, init, after, { W: +(process.env.W || 390), H: +(process.env.H || 844), WAIT: +(process.env.WAIT || 1800), TAP: process.env.TAP });
}
await browser.close();

async function snap(url, out, init, after, { W, H, WAIT, TAP }) {
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
await page.route('**/*', r => { const u = r.request().url(); ((u.startsWith('http://localhost') && !/core\/ads\.js/.test(u)) || /fonts\.(googleapis|gstatic)\.com/.test(u)) ? r.continue() : r.abort(); });
if (init) await page.addInitScript(init);
await page.goto(url, { waitUntil: 'networkidle' });
if (after) { await page.waitForTimeout(600); await page.evaluate(after); }
if (TAP) { await page.waitForTimeout(500); const [x, y] = TAP.split(',').map(Number); await page.touchscreen.tap(x, y); await page.mouse.click(x, y); }
await page.waitForTimeout(WAIT);
await page.screenshot({ path: out.replace(/\.html$/, '.png') });
const html = await page.evaluate(async ({ W, H }) => {
  const BH = Math.max(H, document.documentElement.scrollHeight, document.body.scrollHeight);
  const toData = async src => { try { const b = await (await fetch(src)).blob(); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); } catch { return src; } };
  const units = css => css
    .replace(/(-?\d*\.?\d+)(dvh|svh|lvh|vh)\b/g, (_, n) => (+n * H / 100).toFixed(2) + 'px')
    .replace(/(-?\d*\.?\d+)(dvw|svw|lvw|vw)\b/g, (_, n) => (+n * W / 100).toFixed(2) + 'px')
    .replace(/(-?\d*\.?\d+)(vmin)\b/g, (_, n) => (+n * W / 100).toFixed(2) + 'px')
    .replace(/(-?\d*\.?\d+)(vmax)\b/g, (_, n) => (+n * H / 100).toFixed(2) + 'px')
    .replace(/clamp\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/g, (_, a, b, c) => Math.max(+a, Math.min(+b, +c)) + 'px')
    .replace(/(font:[^;}]*)/g, d => d.replace(/var\(--([\w-]+)(?:,\s*([^)]*))?\)/g, (m, v, fb) => getComputedStyle(document.documentElement).getPropertyValue('--' + v).trim() || fb || m))
    .replace(/position:\s*fixed/g, 'position: absolute')
    .replace(/env\(safe-area-inset-\w+(?:,\s*([^)]+))?\)/g, (_, d) => d || '0px');
  async function inline(css, base) {
    const urls = [...new Set([...css.matchAll(/url\("?([^")]+)"?\)/g)].map(m => m[1]).filter(u => !u.startsWith('data:')))];
    for (const u of urls) css = css.split(u).join(await toData(new URL(u, base).href));
    return css;
  }
  function flatten(rules) {
    let t = '';
    for (const r of rules) {
      if (r.type === CSSRule.MEDIA_RULE) { if (matchMedia(r.conditionText || r.media.mediaText).matches) t += flatten(r.cssRules); }
      else if (r.type === CSSRule.FONT_FACE_RULE || r.type === CSSRule.IMPORT_RULE) continue;
      else t += r.cssText + '\n';
    }
    return t;
  }
  let css = '';
  for (const s of document.styleSheets) { try { css += await inline(units(flatten(s.cssRules)).replace(/\bcanvas\b/g, 'img.was-canvas'), s.href || location.href); } catch { /* cross-origin font css */ } }
  for (const c of document.querySelectorAll('canvas')) {
    const img = document.createElement('img'); img.src = c.toDataURL('image/png');
    for (const a of c.attributes) if (a.name !== 'width' && a.name !== 'height') img.setAttribute(a.name, a.value);
    img.classList.add('was-canvas'); const r = c.getBoundingClientRect(); img.style.width = r.width + 'px'; img.style.height = r.height + 'px';
    c.replaceWith(img);
  }
  for (const el of [...document.body.querySelectorAll('*')]) {
    if (!el.isConnected) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') { el.remove(); continue; }
    const r = el.getBoundingClientRect();
    if (r.width && (r.right <= 0 || r.left >= W)) el.remove();
  }
  for (const img of document.querySelectorAll('img')) if (!img.src.startsWith('data:')) img.src = await toData(img.src);
  for (const el of document.querySelectorAll('[style]')) el.setAttribute('style', await inline(units(el.getAttribute('style')), location.href));
  document.querySelectorAll('script, style, link, noscript, template').forEach(n => n.remove());
  const st = document.createElement('style');
  st.textContent = css + `\nhtml{width:${W}px!important;height:auto!important;overflow:visible!important}\nbody{width:${W}px!important;min-height:${H}px!important;height:${BH}px!important;margin:0!important;position:relative!important;overflow:hidden!important;transform:none!important}\n*{animation:none!important;transition:none!important}`;
  document.head.appendChild(st);
  return '<!doctype html>\n' + document.documentElement.outerHTML;
}, { W, H });
writeFileSync(out, html);
console.log(out, Math.round(html.length / 1024) + ' KB');
await page.close();
}
