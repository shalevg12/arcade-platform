"""Local touch and keyboard regression checks. No live network or saved browser profile."""

import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PORTAL = "https://shalevg12.github.io/barberPortal/"
SIZES = [(320, 568), (375, 667), (390, 844), (844, 390)]


def check_layout(page, selector):
    for w, h in SIZES:
        page.set_viewport_size({"width": w, "height": h})
        boxes = page.locator(selector).evaluate_all("""
          els => els.map(e => {
            const {left, top, right, bottom, height} = e.getBoundingClientRect();
            const hit = document.elementFromPoint((left+right)/2, (top+bottom)/2);
            return {left, top, right, bottom, height, visible: e.contains(hit)};
          })""")
        assert boxes
        for box in boxes:
            assert box["visible"] and box["height"] > 0, (w, h, box)
            assert box["left"] >= 0 and box["right"] <= w, (w, h, box)
            assert box["top"] >= 0 and box["bottom"] <= h, (w, h, box)
    page.set_viewport_size({"width": 390, "height": 844})


def local_only(route):
    url = route.request.url
    if url == "https://test.invalid/":
        route.fulfill(path=ROOT / "index.html")
    elif url.startswith("https://test.invalid/assets/"):
        route.fulfill(path=ROOT / "assets" / url.rsplit("/", 1)[1])
    else:
        route.abort()  # Simulate an unavailable ad CDN.


def run():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        page = browser.new_page(
            viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="he-IL"
        )
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(4000)
        page.route("**/*", local_only)
        exercise(page)
        assert not errors, errors
        browser.close()
        print("PASS", ROOT.name)


# Advance the real game loop deterministically. Only browser time and RNG are mocked.
FRAMES = """
Math.random=()=>0.5;
let frameTime=1000, next=0;
const queue=new Map();
window.requestAnimationFrame=fn=>{queue.set(++next,fn);return next};
window.cancelAnimationFrame=id=>queue.delete(id);
window.step=(count, ms=20)=>{
  for(let i=0;i<count;i++){
    frameTime+=ms;
    const batch=[...queue.values()];
    queue.clear();
    batch.forEach(fn=>fn(frameTime));
  }
  return queue.size;
};
"""


def exercise(page):
    page.add_init_script(FRAMES)
    page.goto("https://test.invalid/")
    page.evaluate("""localStorage.setItem('barber-run-v1',JSON.stringify({
        bestKoko:999,bestAvi:234,selected:'koko',sound:false
    }))""")
    page.reload()
    assert page.locator("#menu .portal-link").get_attribute("href") == PORTAL
    check_layout(page, "#startBtn,.character,#menu .portal-link")
    page.dispatch_event("#chooseAvi", "click")
    assert page.get_attribute("#chooseAvi", "aria-pressed") == "true"
    page.dispatch_event("#chooseKoko", "click")
    page.dispatch_event("#startBtn", "click")
    check_layout(page, ".control,#pauseBtn,#soundBtn")
    assert page.evaluate("step(51)") == 1
    assert page.inner_text("#score") == "14"
    page.dispatch_event("#pauseBtn", "click")
    assert page.evaluate("step(30)") == 0
    assert page.inner_text("#score") == "14"
    page.keyboard.press("Space")
    assert page.evaluate("step(1)") == 1
    # Cancel a gesture, then slide under the first center gate at about 5 seconds.
    page.evaluate("""()=>{
      const stage=document.querySelector('#stage');
      stage.setPointerCapture=()=>{}; // Synthetic pointers have no browser capture.
      for(const type of ['pointerdown','pointercancel','pointerup']){
        stage.dispatchEvent(new PointerEvent(type,{
          isPrimary:true,pointerId:1,clientX:type==='pointerup'?160:100,clientY:200
        }));
      }
    }""")
    page.evaluate("step(90,40)")
    page.dispatch_event("[data-action=slide]", "click")
    page.evaluate("step(15,40)")
    assert page.inner_text("#hearts") == "❤️❤️❤️"
    assert page.inner_text("#score") == "90"  # Includes the 16-point successful slide.
    page.evaluate("step(200,40)")
    page.wait_for_selector("#retryBtn", state="attached")
    page.wait_for_function("!document.querySelector('#over').classList.contains('hidden')", polling=50)
    assert page.inner_text("#finalScore") == page.inner_text("#score")
    assert page.inner_text("#bestScore") == "999"
    assert "נקודות" in page.inner_text("#overText")
    assert page.locator("#over .portal-link").get_attribute("href") == PORTAL
    check_layout(page, "#recordTag,#retryBtn,#changeBtn,#removeAdsBtn,#over .portal-link")
    page.emulate_media(reduced_motion="reduce")
    page.dispatch_event("#retryBtn", "click")
    page.evaluate("step(1)")
    assert page.inner_text("#score") == "0"
    assert page.inner_text("#hearts") == "❤️❤️❤️"
    assert page.evaluate("JSON.parse(localStorage['barber-run-v1']).bestAvi") == 234
    page.dispatch_event("#pauseBtn", "click")
    page.dispatch_event("#quitBtn", "click")
    assert page.evaluate("step(1)") == 0
    assert page.is_visible("#menu")
    assert page.get_attribute("#soundBtn", "aria-pressed") == "false"


if __name__ == "__main__":
    run()
