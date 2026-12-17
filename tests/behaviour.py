"""Browser checks for the shared-character, ad-cap and one-time-joke behaviour, plus screenshots."""
import functools, http.server, json, os, pathlib, subprocess, sys, threading
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SHOTS = pathlib.Path(os.environ.get('SHOTS', '/tmp/arcade-shots'))
subprocess.run(['node', 'scripts/build.mjs', 'gabay'], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
h = functools.partial(Quiet, directory=str(ROOT / 'dist' / 'gabay'))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8769), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
U = 'http://127.0.0.1:8769/'
SHOTS.mkdir(exist_ok=True)
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True)
    ctx.route('**://*.workers.dev/**', lambda r: r.abort())  # never send test traffic to the real collector
    errors = []
    def page(path):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(U + path); pg.wait_for_timeout(1300); return pg
    # 1. pick Avi in flappy -> runner and racing open with Avi
    f = page('flappy/'); f.click('[data-hero="avi"]'); f.wait_for_timeout(200)
    res['hero stored after choosing in flappy'] = f.evaluate("localStorage.getItem('arcade:hero')") == 'avi'
    r = page('runner/')
    res['runner opens with Avi'] = r.evaluate("document.querySelector('[data-hero=avi],[data-select=avi],.hero.avi,[aria-pressed=true]')!==null") and 'avi' in r.evaluate("(document.querySelector('[aria-pressed=true]')||{}).outerHTML||''")
    c = page('racing/'); c.wait_for_function("!document.querySelector('#start').disabled", timeout=8000)
    res['racing opens with Avi'] = c.evaluate("[...document.querySelectorAll('.driver')].findIndex(b=>b.classList.contains('on')||b.getAttribute('aria-pressed')==='true')") == 0
    r.screenshot(path=str(SHOTS / 'runner_menu.png')); c.screenshot(path=str(SHOTS / 'racing_menu.png'))
    # 2. faces load from the shared folder in every game
    shared = []
    ctx.on('request', lambda rq: '/core/faces/' in rq.url and shared.append(rq.url))
    bt = page('battle/'); bt.screenshot(path=str(SHOTS / 'battle_menu.png'))
    res['battle portraits drawn'] = bt.evaluate("[...document.querySelectorAll('canvas[data-portrait]')].every(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=40)n+=d[i]>0;return n>500})")
    pt = page(''); pt.screenshot(path=str(SHOTS / 'portal.png'))
    # 3. remove-ads joke buttons are hidden on game screens
    res['joke buttons hidden in games'] = f.evaluate("[...document.querySelectorAll('#removeAdsBtn')].every(e=>getComputedStyle(e).display==='none')") and bt.evaluate("[...document.querySelectorAll('#removeAdsHome')].every(e=>getComputedStyle(e).display==='none')")
    # 4. ad cap: 4 game-overs back to back show at most one commercial across two games
    shown = f.evaluate("""async()=>{let n=0;const a=BarberCommonAds.create({gameId:'t1'}),b2=BarberCommonAds.create({gameId:'t2'});
      for(const c of [a,a,b2,b2,a,a]){const p=c.recordGameOver();await new Promise(r=>setTimeout(r,60));
        const o=document.querySelector('.bc-ad-cover');if(o){n++;
          const rm=o.querySelector('.bc-ad-remove'); window.__hadRemove=!!rm; if(rm){rm.click();await new Promise(r=>setTimeout(r,60));document.querySelector('.bc-ad-gift button')?.click();}
          f_skip=o.querySelector('.bc-ad-skip'); f_skip.disabled=false; f_skip.click();}
        await p;}return n}""")
    res['only one commercial within 3 minutes, across games'] = shown == 1
    res['joke offered on first commercial'] = f.evaluate('window.__hadRemove') is True
    # next commercial (pretend 3 minutes passed): no joke button any more, skip fills the row
    f.evaluate("""()=>{const k='barberCommon:ads:v1';const s=JSON.parse(localStorage.getItem(k));for(const id in s.lastShown)s.lastShown[id]=0;localStorage.setItem(k,JSON.stringify(s));}""")
    f.evaluate("(()=>{const a=BarberCommonAds.create({gameId:'t3'});a.recordGameOver();a.recordGameOver();})()"); f.wait_for_timeout(900)
    res['joke button gone after first time'] = f.evaluate("!!document.querySelector('.bc-ad-cover') && !document.querySelector('.bc-ad-remove')")
    f.screenshot(path=str(SHOTS / 'ad_after_joke.png'))
    res['faces requested from core/faces'] = len(shared) > 0
    res['no page errors'] = not errors
    for e in errors[:5]: print('  ', e)
    b.close()
srv.shutdown()
ok = True
for k, v in res.items(): print(('PASS ' if v else 'FAIL ') + k); ok &= bool(v)
sys.exit(0 if ok else 1)
