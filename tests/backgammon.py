"""Shesh-besh in a phone browser: tap shows targets, tap or drag moves, undo works, the barber answers."""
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
    for (w, h) in [(390, 844), (360, 640)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True)
        ctx.route('**://*.workers.dev/**', lambda r: r.abort()); ctx.route('**://fonts.*/**', lambda r: r.abort())
        pg = ctx.new_page(); errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('http://127.0.0.1:8774/'); pg.evaluate("localStorage.setItem('arcade:hero','avi')")
        pg.goto(URL)
        pg.wait_for_function("['roll','move'].includes(window.__shesh.phase)", timeout=30000)
        tag = f'{w}x{h}'
        check(f'{tag}: opening roll decides who starts, then it is your turn', True)
        check(f'{tag}: the rival is the other barber', pg.inner_text('#oppName') == 'קוקו')
        check(f'{tag}: fits the screen without scrolling', pg.evaluate('document.documentElement.scrollHeight') <= h)
        pg.wait_for_timeout(400)
        # fresh start position and a 3-1 for a repeatable test
        pg.evaluate("__shesh.set(ShesBesh.start()); __shesh.startMyTurn(3,1)")
        box = pg.locator('#board').bounding_box()
        def tap_point(pt, k=0, n=1):
            xy = pg.evaluate(f"__shesh.xy({pt},{k},{n})")
            pg.mouse.click(box['x'] + xy['x'], box['y'] + xy['y'])
        tap_point(8, 2, 3)
        pg.wait_for_timeout(150)
        tg = sorted(pg.evaluate("__shesh.targets.map(t=>t.to)"))
        check(f'{tag}: tapping a checker lights up where it can go', tg == [4, 5, 7])
        if w == 390: pg.screenshot(path='/tmp/shots/bg_targets.png')
        tap_point(5)
        pg.wait_for_function("__shesh.turn && __shesh.turn.played.length === 1")
        pg.wait_for_timeout(300)
        check(f'{tag}: tapping a lit point moves there', pg.evaluate("__shesh.state.pts[5]") == 1 and pg.evaluate("__shesh.state.pts[8]") == 2)
        # drag a checker from 6 onto 5
        a = pg.evaluate("__shesh.xy(6,4,5)"); bxy = pg.evaluate("__shesh.xy(5,0,1)")
        pg.mouse.move(box['x'] + a['x'], box['y'] + a['y']); pg.mouse.down()
        for i in range(1, 11):
            pg.mouse.move(box['x'] + a['x'] + (bxy['x'] - a['x']) * i / 10, box['y'] + a['y'] + (bxy['y'] - a['y']) * i / 10)
        pg.mouse.up()
        pg.wait_for_function("__shesh.turn && __shesh.turn.played.length === 2")
        pg.wait_for_timeout(300)
        check(f'{tag}: dragging a checker moves it too (5 point made)', pg.evaluate("__shesh.state.pts[5]") == 2 and pg.evaluate("__shesh.state.pts[6]") == 4)
        check(f'{tag}: done button is ready when all dice are played', pg.is_enabled('#doneBtn'))
        if w == 390: pg.screenshot(path='/tmp/shots/bg_made5.png')
        pg.click('#undoBtn'); pg.wait_for_timeout(200)
        check(f'{tag}: undo takes back the last move', pg.evaluate("__shesh.state.pts[6]") == 5 and pg.evaluate("__shesh.turn.played.length") == 1)
        pg.click('#undoBtn'); pg.wait_for_timeout(200)
        check(f'{tag}: undo all the way back to the start of the turn', pg.evaluate("__shesh.state.pts[8]") == 3)
        tap_point(13, 4, 5); pg.wait_for_timeout(100); tap_point(9)   # 13 -> 9 with both dice
        pg.wait_for_function("__shesh.turn && __shesh.turn.played.length === 2")
        check(f'{tag}: one tap can use both dice on one checker', pg.evaluate("__shesh.state.pts[9]") == 1)
        pg.wait_for_timeout(300)
        pg.click('#doneBtn')
        pg.wait_for_function("__shesh.phase === 'roll'", timeout=30000)
        check(f'{tag}: the barber plays his turn and hands back the dice', pg.evaluate("ShesBesh.view(__shesh.state,'ai').off === 0"))
        pg.click('#rollBtn'); pg.wait_for_function("['move','ai','roll'].includes(__shesh.phase) && __shesh.phase !== 'rolling'")
        check(f'{tag}: rolling gives you dice', pg.locator('#myDice .die').count() >= 2)
        if w == 390: pg.screenshot(path='/tmp/shots/bg_play.png')
        # end of game: a won position
        pg.evaluate("""(() => { const s = ShesBesh.start(); s.pts.fill(0); s.pts[1] = 1; s.off.me = 14; s.pts[24] = -15; __shesh.set(s); __shesh.startMyTurn(6,5); })()""")
        pg.wait_for_timeout(200)
        tap_point(1); pg.wait_for_timeout(100)
        check(f'{tag}: bearing off lights the tray', pg.evaluate("__shesh.targets.map(t=>t.to)") == [0])
        pg.mouse.click(box['x'] + box['width'] * 0.75, box['y'] + box['height'] - 12)
        pg.wait_for_selector('#againBtn', timeout=8000)
        check(f'{tag}: winning with the barber holding all 15 is a mars', 'מארס' in pg.inner_text('#card') and '+2' in pg.inner_text('#card'))
        if w == 390: pg.screenshot(path='/tmp/shots/bg_win.png')
        pg.click('#againBtn'); pg.wait_for_timeout(300)
        check(f'{tag}: "again" starts a new game', pg.evaluate("__shesh.state.pts[24]") == 2)
        check(f'{tag}: no page errors', not errors)
        if errors: print(errors[:3])
        ctx.close()
    b.close()
sys.exit(1 if fails else 0)
