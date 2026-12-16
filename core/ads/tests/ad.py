from playwright.sync_api import sync_playwright
from pathlib import Path
import os
root=Path(__file__).resolve().parents[1]
def run(browser,size):
 p=browser.new_page(viewport=dict(zip(('width','height'),size)),is_mobile=True,has_touch=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('**/*',lambda r:r.fulfill(path=root/('ads.js' if r.request.url.endswith('.js') else 'tests/cadence.html')))
 p.add_init_script('let now=Date.now();Date.now=()=>now;window.seek=t=>now=window.start+t')
 p.goto('https://ad.test/')
 p.evaluate("window.start=Date.now()")
 p.set_default_timeout(4000)
 skip=p.locator('.bc-ad-skip')
 assert skip.is_disabled()
 p.wait_for_function("document.querySelector('.bc-ad-caption b').textContent==='קוקו'")
 for t in [900,3400,4999,5600,8500,12400,14000]:
  p.evaluate('t=>seek(t)',t);p.wait_for_timeout(210)
  assert skip.is_disabled()==(t<5000)
  if t==5600:
   p.locator('.bc-ad-remove').tap()
   assert 'סתם' in p.locator('.bc-ad-gift').inner_text()
   p.locator('.bc-ad-gift button').tap()
  if os.getenv('SHOTS') and size[0] in [390,844]:
   p.screenshot(path=os.environ['SHOTS']+f'/{size[0]}-{t}.png')
  for sel in ['.bc-ad-skip','.bc-ad-remove','.bc-ad-caption span']:
   box=p.locator(sel).bounding_box()
   assert box and box['y']>=0 and box['y']+box['height']<=size[1] and box['x']>=0 and box['x']+box['width']<=size[0],box
 p.evaluate('seek(15100)');p.wait_for_selector('.bc-ad-cover',state='detached')
 p.evaluate("""window.other=BarberCommonAds.create({gameId:'other',playerId:()=> 'commercialPreview'})""")
 assert p.evaluate("other.getAdViews()===1 && other.getDeaths()===0 && !other.isAdFree()")
 assert not p.evaluate('other.recordGameOver()')['shown']
 p.evaluate("window.start=Date.now();window.done=other.recordGameOver();void 0")
 p.evaluate('seek(2999)');p.wait_for_timeout(180);assert skip.is_disabled()
 assert p.locator('.bc-ad-cover').get_attribute('data-spot')=='flappy'
 p.evaluate('seek(3000)');skip.tap();assert p.evaluate('done')['reason']=='skipped'
 p.locator('#play').tap();assert skip.is_enabled()
 p.keyboard.press('Escape')
 assert not p.locator('.bc-ad-cover').count() and not errors,errors
 print(browser.browser_type.name,size,'PASS',flush=True)
 p.close()
with sync_playwright() as pw:
 for engine in [pw.chromium,pw.webkit]:
  b=engine.launch(executable_path=os.getenv(engine.name.upper()))
  for size in [(390,844),(844,390),(320,568),(375,667)]:run(b,size)
  b.close()
