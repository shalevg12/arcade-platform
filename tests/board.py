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
    check('portal: the weekly table button sits at the top', pg.locator('.boardbar [data-board]').is_visible())
    pg.click('.boardbar [data-board]'); pg.wait_for_selector('.ab-list li')
    check('the table has a tab for every game, battle and shesh-besh included', pg.locator('.ab-tabs [role=tab]').count() == 5 and 'רון' in pg.inner_text('.ab-list'))
    pg.screenshot(path='/tmp/shots/board_portal.png'); pg.click('.ab-x')

    for g in ['flappy', 'runner', 'racing', 'battle', 'backgammon']:
        pg.goto(BASE + g + '/'); pg.wait_for_timeout(900)
        btn = pg.locator(f'[data-board="{g}"]')
        ok = btn.count() == 1 and btn.is_visible()
        if ok: btn.click(); pg.wait_for_selector('.ab-tabs'); ok = pg.get_attribute(f'.ab-tabs [data-game="{g}"]', 'aria-selected') == 'true'; pg.click('.ab-x')
        check(f'{g}: a trophy button opens this game\'s table', ok)

    pg.goto(BASE + 'flappy/'); pg.wait_for_timeout(900)
    pg.evaluate("ArcadeBoard.over({game:'flappy',score:23,hero:'avi',into:null})")
    pg.wait_for_selector('.ab-pill'); pg.wait_for_timeout(300)
    check('after a round nothing opens by itself, only a publish button', pg.locator('.ab-wrap').count() == 0 and 'לפרסם' in pg.inner_text('.ab-pill'))
    check('a score that makes the top 10 says so', 'טופ 10' in pg.inner_text('.ab-pill'))
    pg.click('.ab-pill'); pg.wait_for_selector('#ab-nick')
    pg.fill('#ab-nick', 'דני'); pg.click('.ab-go'); pg.wait_for_selector('.ab-me')
    check('publishing sends only nickname, score and barber', posted and set(posted[0]) == {'brand', 'game', 'bid', 'nick', 'hero', 'score'} and posted[0]['nick'] == 'דני')
    check('after publishing you see your place', 'מקום' in pg.inner_text('.ab-sheet') and 'דני' in pg.inner_text('.ab-me'))
    pg.click('.ab-x')
    check('the button now shows your place', 'מקום' in pg.inner_text('.ab-pill'))
    pg.evaluate("ArcadeBoard.hide()")
    check('a new round removes the button', pg.locator('.ab-pill').count() == 0)
    pg.evaluate("ArcadeBoard.over({game:'flappy',score:12,hero:'avi',into:null})"); pg.wait_for_selector('.ab-pill')
    check('a lower score than already published only offers to look', 'לטבלה' in pg.inner_text('.ab-pill') and len(posted) == 1)
    pg.evaluate("ArcadeBoard.hide(); ArcadeBoard.over({game:'flappy',score:30,hero:'avi',into:null})"); pg.wait_for_selector('.ab-pill')
    pg.click('.ab-pill'); pg.wait_for_selector('.ab-me')
    check('with a nickname, publishing is one tap', len(posted) == 2 and posted[1]['score'] == 30)
    pg.click('.ab-x')
    pg.goto(BASE + 'battle/'); pg.wait_for_timeout(900)
    pg.evaluate("ArcadeBoard.over({game:'battle',won:true,hero:'avi',into:null})"); pg.wait_for_selector('.ab-pill')
    check('battle: a win offers to publish this week\'s wins', 'ניצחונות' in pg.inner_text('.ab-pill'))
    pg.goto(BASE + 'backgammon/'); pg.wait_for_timeout(900)
    pg.evaluate("ArcadeBoard.over({game:'backgammon',won:true,points:2,hero:'avi',into:null})"); pg.wait_for_selector('.ab-pill')
    check('shesh-besh: a mars win offers to publish 2 points', '2 נקודות' in pg.inner_text('.ab-pill'))
    check('no page errors', not errors)
    b.close()
sys.exit(1 if fails else 0)
