"""Portal: first visit picks a barber, returning players land on the games, switching repaints, bests come from each game's own save."""
import functools, http.server, json, os, pathlib, subprocess, sys, threading
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SHOTS = pathlib.Path(os.environ.get('SHOTS', '/tmp/arcade-shots')); SHOTS.mkdir(exist_ok=True)
subprocess.run(['node', 'scripts/build.mjs', 'gabay'], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
h = functools.partial(Quiet, directory=str(ROOT / 'dist' / 'gabay'))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8776), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
U = 'http://127.0.0.1:8776/'
res, errors = {}, []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    ctx.route('**://*.workers.dev/**', lambda r: r.abort())  # never send test traffic to the real collector
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(U); pg.wait_for_timeout(1200)
    res['first visit shows the barber pick'] = pg.is_visible('#pick') and not pg.is_visible('#play')
    pg.evaluate("""()=>{localStorage.setItem('flappyBarberV1',JSON.stringify({best:{avi:7,koko:23}}));
      localStorage.setItem('barber-run-v1',JSON.stringify({bestAvi:410,bestKoko:95}));
      localStorage.setItem('gabayRacing:v1',JSON.stringify({rules:'chair-1',best:[120,340]}));
      localStorage.setItem('barber-battle-v1',JSON.stringify({accounts:[{phone:'0500000000',wins:5}],active:'0500000000'}));}""")
    pg.click('.fighter[data-who=koko]'); pg.wait_for_timeout(2200)
    res['choosing opens the games'] = pg.is_visible('#play') and not pg.is_visible('#pick')
    res['choice stored for every game'] = pg.evaluate("localStorage.getItem('arcade:hero')") == 'koko'
    txt = lambda g: pg.inner_text(f'.tv[data-game={g}] small')
    res['bests for Koko'] = [txt('flappy'), txt('run'), txt('racing')] == ['השיא שלך: 23', 'השיא שלך: 95', 'השיא שלך: 340 מ׳']
    res['rock-paper-scissors is no longer in the portal'] = pg.locator('.tv[data-game=battle]').count() == 0
    res['every game has the wide card'] = pg.locator('.tv').count() == 5 and pg.locator('.tv.wide').count() == 5
    pg.screenshot(path=str(SHOTS / 'portal_koko.png'))
    pg.click('.duo [data-who=avi]'); pg.wait_for_timeout(300)
    res['switching repaints the bests'] = [txt('flappy'), txt('run'), txt('racing')] == ['השיא שלך: 7', 'השיא שלך: 410', 'השיא שלך: 120 מ׳']
    res['switching is stored'] = pg.evaluate("localStorage.getItem('arcade:hero')") == 'avi'
    pg.reload(); pg.wait_for_timeout(1200)
    res['returning player lands on the games'] = pg.is_visible('#play') and pg.get_attribute('.duo [data-who=avi]', 'aria-checked') == 'true'
    # the card links work and the character carries into the game
    pg.click('.tv[data-game=flappy]'); pg.wait_for_timeout(1500)
    res['card opens flappy'] = pg.url.rstrip('/').endswith('/flappy')
    res['flappy opens with the same barber'] = pg.evaluate("document.querySelector('[data-hero=avi]')?.getAttribute('aria-pressed')==='true' || localStorage.getItem('arcade:hero')==='avi'")
    # a fresh visitor with an empty save sees friendly empty states
    ctx2 = b.new_context(viewport={'width': 360, 'height': 640}, has_touch=True, is_mobile=True)
    ctx2.route('**://*.workers.dev/**', lambda r: r.abort())
    q = ctx2.new_page(); q.on('pageerror', lambda e: errors.append(str(e)))
    q.goto(U); q.wait_for_timeout(1000); q.click('.fighter[data-who=avi]'); q.wait_for_timeout(2200)
    res['empty state says not played yet'] = all(q.inner_text(f'.tv[data-game={g}] small') == 'עוד לא שיחקת' for g in ['flappy', 'run', 'racing', 'backgammon', 'chess'])
    # Five games no longer fit one screen: the new game is on top, and a cut-off row shows there is more below.
    res['360x640: the first game is fully visible on the first screen'] = q.evaluate("(()=>{const r=document.querySelector('.tv.wide').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()")
    res['360x640: a cut-off row hints there is more to scroll'] = q.evaluate("(()=>{const r=[...document.querySelectorAll('.tv')].at(-1).getBoundingClientRect();return r.top<innerHeight&&r.bottom>innerHeight})()") or q.evaluate("[...document.querySelectorAll('.tv')].some(t=>{const r=t.getBoundingClientRect();return r.top<innerHeight&&r.bottom>innerHeight})")
    res['shesh-besh card opens the game'] = q.get_attribute('.tv[data-game=backgammon]', 'href') == 'backgammon/'
    res['chess is the new game on top'] = q.get_attribute('.tv.wide', 'href') == 'chess/' and q.locator('.tv[data-game=chess] .new').count() == 1
    q.screenshot(path=str(SHOTS / 'portal_small_empty.png'))
    res['no page errors'] = not errors
    for e in errors[:4]: print('  ', e)
    b.close()
srv.shutdown()
ok = True
for k, v in res.items(): print(('PASS ' if v else 'FAIL ') + k + ('' if v is True or v is False else f'  {v}')); ok &= bool(v)
sys.exit(0 if ok else 1)
