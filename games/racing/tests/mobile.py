"""Browser regression suite. Run from the project root after installing Playwright."""
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

SIZES=[(320,568),(375,667),(390,844),(844,390)]
# Drive the real frame callback with a predictable clock, without a debug API in the game.
CLOCK="""
let q=new Map(),id=0,last=0;
window.requestAnimationFrame=cb=>{q.set(++id,cb);return id};
window.cancelAnimationFrame=i=>q.delete(i);
window.framesForTest=n=>{
  last=Math.max(last,performance.now());
  for(let i=0;i<n;i++){
    const callbacks=[...q.values()];q.clear();
    last+=1000/15;callbacks.forEach(f=>f(last));
  }
};
"""
class Static(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass

def open_game(browser,url,w,h,errors,ads=False,clock=True):
    page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,
                          reduced_motion="reduce")
    page.set_default_timeout(8000)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.route("https://cdn.jsdelivr.net/**", lambda route:route.abort())
    if clock: page.add_init_script(CLOCK)
    if ads:
        page.add_init_script("""window.calls=[];window.BarberCommonAds={
          create(o){ calls.push([o.gameId,o.playerId(),o.deathsPerAd,o.durationSeconds]);
            return {recordGameOver(){
              calls.push('over');
              if(calls.length===3){
                const layer=document.createElement('div');layer.className='bc-ad-cover';
                layer.innerHTML='<button id="dismiss">skip</button>';document.body.append(layer);
                return new Promise(resolve=>layer.onclick=()=>{layer.remove();resolve()})
              }
              return Promise.resolve({shown:false})
            }}
          }}""")
    page.goto(url,wait_until="domcontentloaded")
    page.wait_for_selector("#start:enabled")
    return page

def advance(page,n):
    for i in range(0,n,40):page.evaluate("n=>framesForTest(n)",min(40,n-i))

def bounds(page,sel):
    b=page.locator(sel).bounding_box()
    assert b and min(b['x'],b['y'])>=-1 and b['x']+b['width']<=page.viewport_size['width']+1, (sel,b)
    assert b['y']+b['height']<=page.viewport_size['height']+1,(sel,b)
    return b

def flow(browser,url,w,h):
    errors=[]
    p=open_game(browser,url,w,h,errors,ads=True)
    bounds(p,'#start')
    index=int(w in (375,844))
    p.locator('.driver').nth(index).tap()
    p.locator('nav .sound').tap()
    p.locator('#start').tap()
    for key in ['#brake','#gas','#pause','#distance','#coins','#tank']:
        b=bounds(p,key)
        if key in ('#brake','#gas'):assert b['height']>=60 and b['width']>=120
    assert p.locator('#track .sound').get_attribute('aria-pressed')=='false'
    p.keyboard.down('ArrowRight')
    advance(p,45)
    p.locator('#pause').tap()
    before=p.locator('#distance').inner_text()
    advance(p,20)
    assert before==p.locator('#distance').inner_text()
    assert p.locator('#gas').get_attribute('aria-pressed')=='false'
    p.keyboard.up('ArrowRight')
    p.locator('#resume').tap()
    p.keyboard.down('d');advance(p,330);p.keyboard.up('d')
    bounds(p,'#replay')
    assert p.locator('.receipt strong').inner_text()=='173 m'
    assert p.evaluate('calls')==[['gabayRacing','guest',2,15],'over']
    p.locator('#replay').tap()
    assert p.locator('#distance').inner_text()=='0 m'
    assert p.locator('#tank b').inner_text()=='100%'
    assert p.locator('#coins b').inner_text()=='0'
    if w==390:
        p.keyboard.down('d');advance(p,345);p.keyboard.up('d')
        assert p.evaluate("document.querySelector('main').inert")
        assert p.evaluate("calls.length")==3
        p.locator('#dismiss').click()
        p.wait_for_function("!document.querySelector('main').inert",polling=50)
        p.locator('#switch').tap()
        assert p.locator('.driver').nth(index).get_attribute('aria-pressed')=='true'
        p.locator('#start').tap()
    p.set_viewport_size(dict(width=h,height=w))
    p.wait_for_selector('#resume')
    assert p.locator('#scene').evaluate('el=>el.width')==h
    assert p.evaluate("JSON.parse(localStorage['gabayRacing:v1']).best")[index]==173
    p.route("https://shalevg12.github.io/barberPortal/",lambda route:route.fulfill(body='Portal'))
    p.locator('#stopped a').click()
    p.wait_for_url('https://shalevg12.github.io/barberPortal/')
    assert not errors,errors
    p.close()

def touch_and_offline(browser,url):
    errors=[]
    p=open_game(browser,url,390,844,errors,clock=False)
    p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    p.wait_for_function('navigator.serviceWorker.controller !== null')
    p.locator('#start').tap()
    client=p.context.new_cdp_session(p)
    def point(key,n):
        b=bounds(p,key)
        return dict(x=b['x']+40,y=b['y']+20,id=n)
    a,b=point('#gas',1),point('#brake',2)
    def touch(kind,points):
        client.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=points))
    def down(key):return p.locator(key).get_attribute('aria-pressed')=='true'
    touch('Start',[a]);p.wait_for_function("document.querySelector('#distance').textContent!='0 m'")
    touch('Start',[a,b]);assert down('#gas') and down('#brake')
    touch('Cancel',[]);assert not down('#gas') and not down('#brake')
    touch('Start',[a])
    p.evaluate("dispatchEvent(new Event('blur'))")
    assert not down('#gas') and p.locator('#resume').is_visible()
    touch('Cancel',[])
    p.context.set_offline(True)
    p.reload(wait_until='domcontentloaded')
    p.locator('#start').tap()
    p.keyboard.down('d')
    p.wait_for_function("document.querySelector('#distance').textContent!='0 m'")
    assert not errors,errors
    p.close()

def main():
    http=ThreadingHTTPServer(('127.0.0.1',0),Static)
    threading.Thread(target=http.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{http.server_port}/'
    with sync_playwright() as pw:
        for engine in os.getenv('BROWSERS','chromium webkit').split():
            kind=getattr(pw,engine)
            b=kind.launch(executable_path=os.getenv(engine.upper()+'_EXECUTABLE'))
            for w,h in SIZES:
                flow(b,url,w,h)
                print(engine,w,h,'PASS',flush=True)
            if engine=='chromium':
                touch_and_offline(b,url)
                print('Chromium multitouch, cancellation and cached offline reload PASS',flush=True)
            b.close()
    http.shutdown()

if __name__=='__main__':main()
