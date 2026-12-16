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


def exercise(page):
    # Force scissors. Rock wins, scissors ties and paper loses.
    page.add_init_script("crypto.getRandomValues=a=>{a[0]=2;return a}")
    page.goto("https://test.invalid/")
    page.set_viewport_size({"width": 320, "height": 568})
    assert page.evaluate("document.documentElement.scrollWidth") == 320
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.locator(".portal-link").get_attribute("href") == PORTAL
    page.evaluate("""localStorage.setItem('barber-battle-v1',JSON.stringify({
      accounts:[{name:'שחר',phone:'0500000000',played:6,wins:4,losses:2}],
      selected:'avi',active:'0500000000',guests:0
    }))""")
    page.reload()
    page.locator("#profileBtn").tap()
    assert "0500000000" not in page.inner_text("#modalRoot")
    page.keyboard.press("Escape")
    assert page.locator("[data-portrait]").count() == 2
    check_layout(page, "#startBtn,.fighter")
    page.tap("[data-select=koko]")
    assert page.get_attribute("[data-select=koko]", "aria-pressed") == "true"
    page.tap("#startBtn")
    page.tap("[data-move=rock]")
    assert page.locator(".move-btn:disabled").count() == 3
    page.tap("#homeBack")
    page.wait_for_timeout(1600)
    assert page.is_visible("#startBtn"), "Abandoned reveal restored the match"
    page.tap("#startBtn")
    page.tap("[data-move=scissors]")
    page.wait_for_selector(".stage-msg.tie")
    assert page.locator(".score").all_text_contents() == ["0", "0"]
    check_layout(page, ".stage-msg,.move-btn,#homeBack")
    assert "תיקו" in page.inner_text(".caption")
    for move, result in [("paper", "lose"), ("rock", "win"), ("rock", "win"), ("rock", "win")]:
        page.tap(f"[data-move={move}]")
        page.wait_for_selector(f".stage-msg.{result}")
    page.wait_for_selector("#rematch")
    assert page.inner_text(".final-score bdi") == "3 : 1"
    assert page.locator(".portal-link").get_attribute("href") == PORTAL
    assert page.locator(".result-screen [data-portrait=koko]").count() == 1
    check_layout(page, "#rematch,#switchRival")
    page.emulate_media(reduced_motion="reduce")
    page.tap("#rematch")
    assert page.locator(".score").all_text_contents() == ["0", "0"]
    for _ in range(3):
        page.tap("[data-move=paper]")
        page.wait_for_selector(".stage-msg.lose")
    page.tap("#leadersBtn")
    page.wait_for_timeout(1700)
    assert page.is_visible(".leader-list"), "Pending end screen interrupted navigation"
    page.reload()
    account = page.evaluate("JSON.parse(localStorage['barber-battle-v1']).accounts[0]")
    assert account.pop("lastPlayed")
    assert account == dict(name="שחר", phone="0500000000", played=8, wins=5, losses=3)


if __name__ == "__main__":
    run()
