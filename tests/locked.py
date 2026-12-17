"""A barber picked once (in the portal) is not asked for again inside any game."""
import functools, http.server, threading, sys
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(Quiet, directory='dist/gabay'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
CARDS = {'flappy': '.hero-split > button', 'runner': '.duo > .fighter', 'racing': '.choices > .driver', 'battle': '.duo > .fighter'}
fails = 0
def check(name, ok):
    global fails
    print(('PASS ' if ok else 'FAIL ') + name); fails += 0 if ok else 1

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    ctx.route('**://*.workers.dev/**', lambda r: r.abort()); ctx.route('**://fonts.*/**', lambda r: r.abort())
    pg = ctx.new_page()
    visible = lambda sel: pg.eval_on_selector_all(sel, 'els => els.filter(e => e.offsetParent).length')
    pg.goto('http://127.0.0.1:8771/flappy/'); pg.wait_for_timeout(800)
    check('without a pick, a game still offers both barbers', visible(CARDS['flappy']) == 2)
    pg.evaluate("localStorage.setItem('arcade:hero','avi')")
    for game, sel in CARDS.items():
        pg.goto(f'http://127.0.0.1:8771/{game}/'); pg.wait_for_timeout(1500)
        check(f'{game}: only one barber card after the portal pick', visible(sel) == 1)
    check('battle: the rival is the other barber', 'נגד קוקו' in pg.inner_text('#startBtn'))
    b.close()
sys.exit(1 if fails else 0)
