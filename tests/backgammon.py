"""Shesh-besh in a phone browser, upright (page turned) and sideways:
a tap moves a checker by the higher die it can use (else the lower, else nothing), drag picks the target,
dice and buttons sit on the board, undo works, the barber answers, the end card counts mars."""
import functools, http.server, threading, sys
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8774), functools.partial(Quiet, directory='dist/gabay'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:8774/backgammon/'
fails = 0
def check(name, ok):
    global fails
    print(('PASS ' if ok else 'FAIL ') + name); fails += 0 if ok else 1

with sync_playwright() as p:
    b = p.chromium.launch()
    for (w, h) in [(390, 844), (360, 640), (844, 390)]:
        upright = h > w
        tag = f'{w}x{h}'
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True)
        ctx.route('**://*.workers.dev/**', lambda r: r.abort()); ctx.route('**://fonts.*/**', lambda r: r.abort())
        pg = ctx.new_page(); errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('http://127.0.0.1:8774/'); pg.evaluate("localStorage.setItem('arcade:hero','avi')")
        pg.goto(URL)
        pg.wait_for_function("['roll','move'].includes(window.__shesh.phase)", timeout=30000)
        check(f'{tag}: page is turned only when the phone is upright', pg.evaluate("document.documentElement.classList.contains('rot')") == upright)
        hb = pg.locator('.top').bounding_box()
        if upright:
            check(f'{tag}: the header runs down the right edge (reads straight once the phone is turned)', hb['x'] > w - 90 and hb['height'] > h * 0.8)
        else:
            check(f'{tag}: the header runs across the top', hb['y'] < 20 and hb['width'] > w * 0.8)
        check(f'{tag}: the turned page exactly covers the screen', pg.evaluate(f"(()=>{{const r=document.body.getBoundingClientRect();return Math.abs(r.width-{w})<2&&Math.abs(r.height-{h})<2&&Math.abs(r.left)<2&&Math.abs(r.top)<2}})()"))

        def tap(pt, k=0, n=1):
            xy = pg.evaluate(f"__shesh.screen({pt if isinstance(pt, int) else repr(pt)},{k},{n})")
            pg.mouse.click(xy['x'], xy['y'])
        def fresh(d1, d2):
            pg.evaluate(f"__shesh.set(ShesBesh.start()); __shesh.startMyTurn({d1},{d2})")
            pg.wait_for_timeout(150)
        def played(n): pg.wait_for_function(f"__shesh.turn && __shesh.turn.played.length === {n}", timeout=5000); pg.wait_for_timeout(250)
        pts = lambda i: pg.evaluate(f"__shesh.state.pts[{i}]")

        # dice and buttons on the board
        fresh(3, 1)
        me, ai = pg.evaluate("__shesh.dieSpot('me')"), pg.evaluate("__shesh.dieSpot('ai')")
        # on the board's own axes your dice are on the right half; on a turned page that is lower on the screen
        check(f'{tag}: your dice sit on your half of the board, the barber\'s on his', (me['y'] > ai['y']) if upright else (me['x'] > ai['x']))
        ub, db = pg.locator('#undoBtn').bounding_box(), pg.locator('#doneBtn').bounding_box()
        mid = lambda bb: (bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
        near = lambda bb: abs(mid(bb)[0] - me['x']) < 140 and abs(mid(bb)[1] - me['y']) < 140
        check(f'{tag}: undo and done sit on the board next to your dice', near(ub) and near(db))

        # tap = the higher die first
        tap(8, 2, 3); played(1)
        check(f'{tag}: 3-1, tap on the 8: it moves 3 (the higher die)', pts(5) == 1 and pts(8) == 2)
        tap(6, 4, 5); played(2)
        check(f'{tag}: next tap on the 6 uses the 1 that is left: five point made', pts(5) == 2 and pts(6) == 4)
        if tag == '844x390': pg.screenshot(path='/tmp/shots/bg_land.png')
        if tag == '390x844': pg.screenshot(path='/tmp/shots/bg_upright.png')
        pg.click('#undoBtn'); pg.wait_for_timeout(200)
        check(f'{tag}: undo takes back one move', pts(6) == 5 and pts(5) == 1)

        fresh(6, 5)
        tap(24, 1, 2); played(1)
        check(f'{tag}: 6-5, tap on 24: it runs 6 first', pts(18) == 1)
        tap(18); played(2)
        check(f'{tag}: then the 5 from 18 to 13', pts(13) == 6)

        fresh(5, 2)
        tap(6, 4, 5); played(1)
        check(f'{tag}: 5-2, tap on the 6 with the 5 blocked (barber holds 1): it uses the 2', pts(4) == 1 and pts(6) == 4)

        fresh(6, 5)
        tap(6, 4, 5); pg.wait_for_timeout(500)
        check(f'{tag}: 6-5 on the 6 point: neither die can move it, nothing happens', pg.evaluate("__shesh.turn.played.length") == 0 and pts(6) == 5)

        # drag still lets you choose: 13 -> 9 with both dice of a 3-1
        fresh(3, 1)
        a = pg.evaluate("__shesh.screen(13,4,5)"); z = pg.evaluate("__shesh.screen(9,0,1)")
        pg.mouse.move(a['x'], a['y']); pg.mouse.down()
        for i in range(1, 13): pg.mouse.move(a['x'] + (z['x'] - a['x']) * i / 12, a['y'] + (z['y'] - a['y']) * i / 12)
        pg.mouse.up(); played(2)
        check(f'{tag}: dragging a checker to a lit point moves it there (both dice)', pts(9) == 1 and pts(13) == 4)

        pg.click('#doneBtn')
        pg.wait_for_function("__shesh.phase === 'roll'", timeout=30000)
        check(f'{tag}: the barber plays and the roll button comes back', pg.is_visible('#rollBtn'))
        pg.click('#rollBtn'); pg.wait_for_function("__shesh.phase !== 'rolling'", timeout=8000)
        check(f'{tag}: rolling puts your dice on the board', len(pg.evaluate("__shesh.dice.me")) in (0, 2, 4))

        # bearing off by tap, mars at the end
        pg.evaluate("""(() => { const s = ShesBesh.start(); s.pts.fill(0); s.pts[1] = 1; s.off.me = 14; s.pts[24] = -15; __shesh.set(s); __shesh.startMyTurn(6,5); })()""")
        pg.wait_for_timeout(150)
        tap(1)
        pg.wait_for_selector('#againBtn', timeout=8000)
        check(f'{tag}: a tap bears off the last checker; the barber kept all 15: mars +2', 'מארס' in pg.inner_text('#card') and '+2' in pg.inner_text('#card'))
        if tag == '390x844': pg.screenshot(path='/tmp/shots/bg_win_upright.png')
        pg.click('#againBtn'); pg.wait_for_timeout(300)
        check(f'{tag}: "again" starts a new game', pts(24) == 2)
        check(f'{tag}: no page errors', not errors)
        if errors: print(errors[:3])
        ctx.close()
    # iPhone with a status bar on top (59px) and a home bar below (34px), held upright: nothing may hide under them.
    ctx = b.new_context(viewport={'width': 393, 'height': 760}, has_touch=True, is_mobile=True, device_scale_factor=3)
    ctx.route('**://*.workers.dev/**', lambda r: r.abort()); ctx.route('**://fonts.*/**', lambda r: r.abort())
    pg = ctx.new_page(); pg.goto(URL)
    pg.evaluate("const r=document.documentElement.style; r.setProperty('--sa-t','59px'); r.setProperty('--sa-b','34px')")
    # the barber's longest kind of line must not push the layout (it used to widen the header)
    pg.evaluate("const b=document.getElementById('bubble'); b.textContent='מי מתחיל? כל אחד מגלגל קוביה, ואני כבר יודע מי ינצח היום במספרה'; b.classList.add('show')")
    pg.wait_for_timeout(800)
    boxes = {sel: pg.locator(sel).bounding_box() for sel in ['#board', '.top', '[data-board="backgammon"]', '#helpBtn', '.back']}
    inside = lambda bb: bb and bb['y'] >= 59 - 1 and bb['y'] + bb['height'] <= 760 - 34 + 1
    for sel, bb in boxes.items():
        check(f'iPhone upright: {sel} stays clear of the status bar and the home bar', inside(bb))
        if not inside(bb): print('   ', sel, bb, pg.evaluate("getComputedStyle(document.querySelector('.app')).padding"), pg.evaluate("document.documentElement.className"))
    pg.screenshot(path='/tmp/shots/bg_iphone.png')
    # Safari's toolbar shows up mid-game: the screen gets shorter, the turned game must shrink with it
    pg.set_viewport_size({'width': 393, 'height': 690}); pg.wait_for_timeout(600)
    bb = pg.locator('#board').bounding_box(); tb = pg.locator('.top').bounding_box()
    check('iPhone: when the screen gets shorter mid-game, the board and header still fit', bb['y'] >= 58 and bb['y'] + bb['height'] <= 690 - 33 and tb['y'] + tb['height'] <= 690 - 33)
    tap_xy = pg.evaluate("__shesh.screen(13,4,5)")
    check('iPhone: board positions follow the new size', 58 <= tap_xy['y'] <= 690 - 33)
    ctx.close()
    b.close()
sys.exit(1 if fails else 0)
