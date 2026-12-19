"""Chess puzzles in a phone browser: the level map, solving by taps (promotion included), a wrong move that only
undo can take back, hints, stars, progress that survives a reload, the resume card, analytics, and no commercials."""
import functools, http.server, json, threading, sys
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8775), functools.partial(Quiet, directory='dist/gabay'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:8775/chess/'
PUZ = {p['id']: p for p in json.load(open('games/chess/assets/puzzles.json'))['puzzles']}
fails = 0
def check(name, ok):
    global fails
    print(('PASS ' if ok else 'FAIL ') + name); fails += 0 if ok else 1

def square(name):  # DOM order of the squares: rank 4 first, files a..d
    return (3 - (int(name[1]) - 1)) * 4 + (ord(name[0]) - 97)

with sync_playwright() as p:
    b = p.chromium.launch()
    for (w, h) in [(390, 844), (360, 640)]:
        tag = f'{w}x{h}'
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True)
        ctx.route('**://*.workers.dev/**', lambda r: r.abort()); ctx.route('**://fonts.*/**', lambda r: r.abort())
        ctx.add_init_script("navigator.sendBeacon = () => true")   # a beacon skips routing: never reach the real collector
        pg = ctx.new_page(); errors = []; requested = []
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('request', lambda r: requested.append(r.url))
        pg.goto('http://127.0.0.1:8775/'); pg.evaluate("localStorage.clear(); localStorage.setItem('arcade:hero','avi')")
        pg.goto(URL); pg.wait_for_selector('[data-level]')

        def tap(sq): pg.locator('#board .sq').nth(square(sq)).click()
        def play(move):
            tap(move[:2]); tap(move[2:4])
            if len(move) > 4: pg.click(f'#promo [data-p="{move[4]}"]')
        def solve(pid, wait=900):
            sol = PUZ[pid]['solution']
            for i in range(0, len(sol), 2):
                play(sol[i]); pg.wait_for_timeout(wait)

        check(f'{tag}: the map lists all 50 levels', pg.locator('[data-level]').count() == 50)
        check(f'{tag}: a first visit opens level 1 only', pg.locator('.lvl:not(.locked)').count() == 1 and pg.locator('.lvl.next').get_attribute('data-level') == '1')
        check(f'{tag}: the challenger is the other barber', 'koko' in (pg.get_attribute('#map [data-face]', 'src') or ''))
        pg.click('[data-level="7"]', force=True)
        check(f'{tag}: a locked level stays on the map and says why', pg.is_visible('#map') and 'קודם' in pg.inner_text('#mapBubble'))

        pg.click('[data-level="1"]'); pg.wait_for_selector('#play:not([hidden])')
        board = pg.locator('#board').bounding_box(); ctl = pg.locator('.ctl').bounding_box(); top = pg.locator('#play .top').bounding_box()
        check(f'{tag}: board, header and controls fit on one screen without overlapping',
              top['y'] >= 0 and board['y'] > top['y'] + top['height'] and board['y'] + board['height'] < ctl['y'] and ctl['y'] + ctl['height'] <= h + 1)
        check(f'{tag}: the controls sit in the bottom third, where a thumb reaches', ctl['y'] > h * 0.66)
        check(f'{tag}: the bet names the goal', 'מט' in pg.inner_text('#bubble'))
        solve(1)
        pg.wait_for_selector('#shade:not([hidden])')
        check(f'{tag}: solving opens the sheet with the stamp and 3 stars', pg.locator('.stamp').is_visible() and pg.locator('#winStars i').count() == 3)
        pg.click('#mapBtn'); pg.wait_for_selector('#map:not([hidden])')
        check(f'{tag}: level 2 is open now and level 1 shows its stars', pg.locator('.lvl.next').get_attribute('data-level') == '2' and pg.locator('[data-level="1"] i').count() == 3)
        log = pg.evaluate("ArcadeStats.log.map(e => e.type + ':' + (e.spot || ''))")
        check(f'{tag}: analytics counts the start and the solved level', 'game_start:l1' in log and 'level_done:l1' in log)

        if w == 390:
            # unlock everything, then the rook-underpromotion puzzle: a queen stalemates, only undo takes it back
            pg.evaluate("localStorage.setItem('arcade:chess', JSON.stringify({v:1, stars:Object.fromEntries(Array.from({length:49},(_, i)=>[i+1,1])), cur:null}))")
            pg.goto(URL + '#l40'); pg.reload(); pg.wait_for_selector('#play:not([hidden])')
            tap('b3'); tap('b4')
            check('promotion asks which piece', pg.locator('#promo button').count() == 4)
            pg.click('#promo [data-p="q"]'); pg.wait_for_timeout(500)
            check('a queen here is stalemate, and undo is the way out', 'פט' in pg.inner_text('#turn') and 'go' in pg.get_attribute('#undoBtn', 'class'))
            tap('a1'); check('the board is locked until undo', 'ביטול' in pg.inner_text('#bubble'))
            pg.click('#undoBtn'); pg.wait_for_timeout(200)
            check('undo returns to the start', pg.locator('#board img[src]').count() == 3 and 'מהלך 1 מתוך 2' in pg.inner_text('#turn'))
            pg.click('#hintBtn')
            check('the first hint marks the piece to move', pg.locator('#board .sq.hint').count() == 1)
            pg.click('#hintBtn')
            check('the second hint adds where it goes', pg.locator('#board .sq.hint').count() == 2)
            play('b3b4r'); pg.wait_for_timeout(1000)
            check('the barber answers with his best defence', PUZ[40]['solution'][1] in pg.evaluate("JSON.parse(localStorage.getItem('arcade:chess')).cur.line"))
            pg.reload(); pg.wait_for_selector('#play:not([hidden])')
            check('a reload in the middle of a puzzle keeps the moves', len(pg.evaluate("JSON.parse(localStorage.getItem('arcade:chess')).cur.line")) == 2 and 'מהלך 2 מתוך 2' in pg.inner_text('#turn'))
            pg.click('#toMap'); pg.wait_for_selector('#map:not([hidden])')
            check('the map offers to continue where you stopped', pg.is_visible('#resume') and '40' in pg.inner_text('#resume'))
            pg.click('#resume'); pg.wait_for_selector('#play:not([hidden])')
            play(PUZ[40]['solution'][2]); pg.wait_for_selector('#shade:not([hidden])')
            check('a mistake and a hint cost a star each (minimum 1)', pg.locator('#winStars i').count() == 1)
            check('the last level of a set offers the next one', pg.is_visible('#nextBtn'))
            pg.screenshot(path='/tmp/shots/chess_win.png')

        check(f'{tag}: no commercials are loaded', not any('ads.js' in u for u in requested))
        check(f'{tag}: no page errors', not errors)
        for e in errors[:4]: print('  ', e)
        ctx.close()
    b.close()
srv.shutdown()
sys.exit(1 if fails else 0)
