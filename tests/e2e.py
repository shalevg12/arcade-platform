"""End-to-end smoke test in a real browser: pages load without errors, and the analytics events arrive.
Needs Python Playwright and Chrome (CHROME=/path/to/chrome, default /usr/bin/google-chrome)."""
import http.server, json, os, shutil, subprocess, sys, threading, functools, pathlib, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BRAND = ROOT / 'brands' / '_e2e'
ENDPOINT = 'https://stats.test/e'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')

def build():
    BRAND.mkdir(parents=True, exist_ok=True)
    (BRAND / 'brand.json').write_text(json.dumps({'id': '_e2e', 'baseUrl': 'http://127.0.0.1:8765', 'analytics': {'endpoint': ENDPOINT}}))
    subprocess.run(['node', 'scripts/build.mjs', '_e2e'], cwd=ROOT, check=True)

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / 'dist' / '_e2e'))
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

def run():
    events, errors, results = [], [], {}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True)
        def capture(route, request):
            try: events.extend(json.loads(request.post_data or '{}').get('events', []))
            except Exception: pass
            route.fulfill(status=204, headers={'access-control-allow-origin': '*'})
        ctx.route(ENDPOINT, capture)
        def open_page(name, path):
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append((name, str(e))))
            page.on('console', lambda m: m.type == 'error' and 'stats.test' not in m.text and 'ERR_TUNNEL_CONNECTION_FAILED' not in m.text and errors.append((name, m.text))  # the portal's Google Fonts link is unreachable in the sandbox)
            page.goto(f'http://127.0.0.1:8765/{path}', wait_until='load')
            page.wait_for_timeout(1200)
            return page
        def seen(game, typ): return any(e['game'] == game and e['type'] == typ for e in events)
        def wait_for(game, typ, seconds):
            end = time.time() + seconds
            while time.time() < end:
                page_flush()
                if seen(game, typ): return True
                time.sleep(0.5)
            return False
        pages = {}
        def page_flush():
            for pg in pages.values():
                try: pg.evaluate('window.ArcadeStats && window.ArcadeStats.flush()')
                except Exception: pass

        for name, path in [('portal', ''), ('battle', 'battle/'), ('flappy', 'flappy/'), ('runner', 'runner/'), ('racing', 'racing/')]:
            pages[name] = open_page(name, path)
            page_flush()
            results[f'{name}: visit event'] = wait_for(name, 'visit', 5)

        pages['flappy'].bring_to_front()  # background tabs do not animate
        pages['flappy'].click('#startBtn')
        pages['flappy'].wait_for_timeout(400)
        pages['flappy'].mouse.click(195, 400)  # first tap launches the run; then the bird falls
        results['flappy: game_start'] = wait_for('flappy', 'game_start', 5)
        results['flappy: game_over'] = wait_for('flappy', 'game_over', 15)

        pages['runner'].bring_to_front()
        pages['runner'].click('#startBtn')
        results['runner: game_start'] = wait_for('runner', 'game_start', 5)

        pages['battle'].bring_to_front()
        pages['battle'].click('#startBtn')
        results['battle: game_start'] = wait_for('battle', 'game_start', 5)
        for _ in range(40):  # keep picking moves until the match ends (first to 3 wins)
            if seen('battle', 'game_over'): break
            for sel in ['[data-move]', '.move', 'button.move']:
                if pages['battle'].locator(sel).count():
                    try: pages['battle'].locator(sel).first.click(timeout=800)
                    except Exception: pass
                    break
            pages['battle'].wait_for_timeout(2200)
            page_flush()
        results['battle: game_over'] = seen('battle', 'game_over')

        pages['racing'].bring_to_front()
        pages['racing'].wait_for_function("!document.querySelector('#start').disabled", timeout=10000)
        pages['racing'].click('#start')
        results['racing: game_start'] = wait_for('racing', 'game_start', 5)

        # leaving a page reports the session length
        pages['portal'].evaluate("window.dispatchEvent(new Event('pagehide'))"); pages['portal'].wait_for_timeout(1500)
        results['portal: session_end'] = seen('portal', 'session_end')
        browser.close()

    privacy = all(set(e) <= {'type', 'brand', 'game', 'did', 'sid', 'ms', 'spot'} for e in events)
    ok = True
    for k, v in results.items():
        print(('PASS ' if v else 'FAIL ') + k); ok &= bool(v)
    print(('PASS ' if privacy else 'FAIL ') + 'events carry only anonymous fields'); ok &= privacy
    print(('PASS ' if not errors else 'FAIL ') + 'no page or console errors'); ok &= not errors
    for e in errors[:10]: print('   ', e)
    print(f'{len(events)} events captured')
    return ok

if __name__ == '__main__':
    srv = None
    try:
        build(); srv = serve()
        sys.exit(0 if run() else 1)
    finally:
        if srv: srv.shutdown()
        shutil.rmtree(BRAND, ignore_errors=True)
        shutil.rmtree(ROOT / 'dist' / '_e2e', ignore_errors=True)
