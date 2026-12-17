"""Weekly table: nickname once, publish after a round, see your place; the portal can browse it.
The collector is faked here, so no test traffic reaches the real one."""
import functools, http.server, json, threading, sys
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8772), functools.partial(Quiet, directory='dist/gabay'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:8772/'
fails = 0
def check(name, ok):
    global fails
    print(('PASS ' if ok else 'FAIL ') + name); fails += 0 if ok else 1

posted = []
def fake(route):
    req = route.request
    if req.url.endswith('/e'): return route.fulfill(status=204)
    top = [{'id': 1, 'nick': 'רון', 'hero': 'koko', 'score': 40, 'me': False}]
    if '/s' in req.url and req.method == 'POST':
        body = json.loads(req.post_data); posted.append(body)
        top.append({'id': 2, 'nick': body['nick'], 'hero': body['hero'], 'score': body['score'], 'me': True})
        improved = len(posted) == 1
        return route.fulfill(json={'best': body['score'], 'improved': improved, 'rank': 2, 'players': 2, 'week': '2026-12-13', 'top': top})
    return route.fulfill(json={'week': '2026-12-13', 'top': top})

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    ctx.route('**://*.workers.dev/**', fake); ctx.route('**://fonts.*/**', lambda r: r.abort())
    pg = ctx.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(BASE); pg.evaluate("localStorage.setItem('arcade:hero','avi')"); pg.goto(BASE); pg.wait_for_timeout(800)
    pg.click('#champs'); pg.wait_for_selector('.ab-list li')
    check('portal: the weekly table opens with the three games', pg.locator('.ab-tabs [role=tab]').count() == 3 and 'רון' in pg.inner_text('.ab-list'))
    pg.screenshot(path='/tmp/shots/board_portal.png'); pg.click('.ab-x')

    pg.goto(BASE + 'flappy/'); pg.wait_for_timeout(900)
    pg.evaluate("ArcadeBoard.over({game:'flappy',score:23,hero:'avi',into:document.body})")
    pg.wait_for_selector('#ab-nick')
    check('after a round without a nickname, the table asks for one', pg.is_visible('#ab-nick'))
    pg.screenshot(path='/tmp/shots/board_form.png')
    pg.fill('#ab-nick', 'דני'); pg.click('.ab-go'); pg.wait_for_selector('.ab-me')
    check('publishing sends only nickname, score and barber', posted and set(posted[0]) == {'brand', 'game', 'bid', 'nick', 'hero', 'score'} and posted[0]['nick'] == 'דני')
    check('after publishing you see your place', 'מקום' in pg.inner_text('.ab-sheet') and 'דני' in pg.inner_text('.ab-me'))
    pg.screenshot(path='/tmp/shots/board_result.png')
    pg.evaluate("ArcadeBoard.hide()")
    check('a new round closes the table', pg.locator('.ab-wrap').count() == 0)
    pg.evaluate("ArcadeBoard.over({game:'flappy',score:12,hero:'avi',into:document.body})"); pg.wait_for_selector('.ab-pill')
    check('next rounds publish quietly and show a small place button', len(posted) == 2 and 'מקום 2' in pg.inner_text('.ab-pill') and pg.locator('.ab-wrap').count() == 0)
    check('battle has no table (no score to rank)', pg.evaluate("!('battle' in ArcadeBoard.games)"))
    check('no page errors', not errors)
    b.close()
sys.exit(1 if fails else 0)
