from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
spots=['racing','flappy','runner','battle']
def check(browser):
    p=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',lambda r:r.fulfill(path=root/('ads.js' if r.request.url.endswith('.js') else 'preview.html')))
    p.add_init_script('let now=Date.now();Date.now=()=>now;window.seek=t=>now=window.start+t')
    p.goto('https://ad.test/')
    p.set_default_timeout(3000)
    cover=p.locator('.bc-ad-cover')
    for w,h in [(390,844),(844,390),(320,568)]:
        p.set_viewport_size({'width':w,'height':h})
        for i,spot in enumerate(spots):
            p.evaluate('window.start=Date.now()')
            p.locator('#menu button').nth(i).tap()
            assert cover.get_attribute('data-spot')==spot
            for t in [900,4700,5500,8900,12900,14400]:
                p.evaluate('t=>seek(t)',t)
                p.wait_for_timeout(100)
                assert not errors,errors[:2]
                assert p.evaluate("document.querySelector('canvas').width>0")
                if os.getenv('SHOTS') and t==[900,12900,5500,4700][i]:
                    p.screenshot(path=os.environ['SHOTS']+f'/{w}-{spot}.png')
            p.locator('.bc-ad-skip').tap()
    assert p.evaluate('localStorage.length===0')
    p.evaluate("""localStorage.setItem('barberCommon:ads:v1',JSON.stringify({views:{guest:3,avi:3},deaths:{'old::guest':1}}))""")
    for i,game in enumerate(['battle','racing','racing','flappy','runner','battle']):
        p.goto('https://ad.test/'+game)
        p.evaluate("g=>{window.client=BarberCommonAds.create({gameId:g,playerId:g==='battle'?'avi':'guest'})}",game)
        assert not p.evaluate('client.recordGameOver()')['shown']
        assert p.evaluate("window.pending=client.recordGameOver();pending===client.recordGameOver()")
        assert cover.count()==1 and cover.get_attribute('data-spot')==spots[i%4]
        p.locator('.bc-ad-skip').tap()
        assert p.evaluate('pending')['reason']=='skipped'
    assert p.evaluate("""JSON.parse(localStorage['barberCommon:ads:v1']).deaths['old::guest']===1""")
    assert not errors,errors[:2]
    print(browser.browser_type.name,'library PASS',flush=True)
    p.close()

with sync_playwright() as pw:
    for engine in [pw.chromium,pw.webkit]:
        b=engine.launch(executable_path=os.getenv(engine.name.upper()))
        check(b)
        b.close()
