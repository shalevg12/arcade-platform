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
        asset = ROOT / "assets" / url.rsplit("/", 1)[1]
        route.fulfill(path=asset)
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
    page.evaluate("""localStorage.setItem('flappyBarberV1',JSON.stringify({
        best:{avi:14,koko:2},choice:'koko',sound:false
    }))""")
    page.reload()
    assert page.inner_text("#aviBest") == "14"
    assert page.inner_text("#kokoBest") == "2"
    check_layout(page, "nav a,nav button,.hero,#startBtn,#removeAdsBtn")
    assert page.locator("#home .portal-link").get_attribute("href") == PORTAL
    page.dispatch_event("#helpBtn", "click")
    page.keyboard.press("Escape")
    assert not page.is_visible("#overlay")
    page.dispatch_event("#startBtn", "click")
    page.wait_for_timeout(3800)
    assert "fade" not in page.get_attribute("#tapcall", "class")
    # The fixed RNG centers the first three gaps. Use the real flap input.
    for target in (2, 3):
        for _ in range(12):
            page.dispatch_event("#world", "pointerdown")
            page.evaluate("step(41)")
            if int(page.inner_text("#score")) >= target:
                break
        page.evaluate("step(80)")
        assert page.inner_text(".scorebig") == str(target), page.inner_text(".scorebig")
        assert page.is_visible(".dialog .note") == (target == 3)
        assert page.locator(".dialog .portal-link").get_attribute("href") == PORTAL
        check_layout(page, ".dialog button,.dialog .portal-link")
        if target == 2:
            # The real ad script appends this modal as a body sibling.
            page.evaluate("""()=>{
              const cover=document.createElement('div');
              cover.className='bc-ad-cover';
              cover.innerHTML='<div role="dialog"><button>Skip</button></div>';
              document.body.append(cover);
            }""")
            page.keyboard.press("Space")
            assert page.is_visible(".scorebig")
            assert page.evaluate("document.querySelector('#app').inert")
            page.evaluate("document.querySelector('.bc-ad-cover').remove()")
            assert not page.evaluate("document.querySelector('#app').inert")
            page.dispatch_event("[data-action=retry]", "click")
            assert page.inner_text("#score") == "0"
    page.reload()
    assert page.evaluate("JSON.parse(localStorage.flappyBarberV1).best") == {"avi": 14, "koko": 3}
    assert page.inner_text("#kokoBest") == "3"
    page.emulate_media(reduced_motion="reduce")
    page.dispatch_event("[data-hero=avi]", "click")
    assert page.get_attribute("[data-hero=avi]", "aria-pressed") == "true"
    assert page.evaluate("step(1)") == 0  # No idle motion.
    page.dispatch_event("#startBtn", "click")
    page.keyboard.press("ArrowUp")
    assert page.evaluate("step(8)") == 1
    page.dispatch_event("#pauseBtn", "click")
    assert page.evaluate("step(100)") == 0
    page.keyboard.press("Escape")
    page.evaluate("step(80)")
    assert page.inner_text(".scorebig") == "0"
    assert not page.is_visible(".note")
    page.dispatch_event("[data-action=home]", "click")
    assert page.inner_text("#aviBest") == "14"
    assert page.get_attribute("#audioBtn", "aria-pressed") == "false"
    # Missing optional art must still allow starting, crashing and replaying.
    page.route("**/*.svg", lambda route: route.abort())
    page.reload()
    page.dispatch_event("#startBtn", "click")
    page.dispatch_event("#world", "pointerdown")
    page.evaluate("step(80)")
    page.dispatch_event("[data-action=retry]", "click")
    assert page.inner_text("#best") == "14"


if __name__ == "__main__":
    run()
