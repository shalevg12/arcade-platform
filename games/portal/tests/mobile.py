"""Local touch and keyboard regression checks. No live network or saved browser profile."""

import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PORTAL = "https://shalevg12.github.io/barberPortal/"
SIZES = [(320, 568), (375, 667), (390, 844), (375, 548), (414, 896), (430, 932), (568, 320), (844, 390)]


def check_layout(page, selector):
    for w, h in SIZES:
        page.set_viewport_size({"width": w, "height": h})
        boxes = page.locator(selector).evaluate_all("""
          els => els.map(e => {
            const {left, top, right, bottom, height} = e.getBoundingClientRect();
            const hit = document.elementFromPoint((left+right)/2, (top+bottom)/2);
            return {left, top, right, bottom, height, visible: e.contains(hit)};
          })""")
        assert len(boxes) == 4
        assert page.evaluate("document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth"), (w,h)
        assert page.locator('footer').bounding_box()['y'] < h
        for box in boxes:
            assert box["visible"] and box["height"] >= 48, (w, h, box)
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
        route.abort()  # Start with games.js unavailable.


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
    expected = ["gabay-racing", "flappyBarber", "templeRunMaspera", "barber-battle"]
    urls = [f"https://shalevg12.github.io/{name}/" for name in expected]
    page.goto("https://test.invalid/")
    assert page.get_attribute("link[rel=canonical]", "href") == PORTAL
    page.wait_for_selector(".hosts.painted")
    fallback = page.locator(".game-link").all_text_contents()
    for js in (False, True):
        if js:
            page.route("**/games.js", lambda route: route.fulfill(path=ROOT / "games.js"))
            page.reload()
            assert page.evaluate("window.BARBER_GAMES.length") == 4
        assert page.locator(".game-link").all_text_contents() == fallback
        assert page.locator(".game-link").evaluate_all("els=>els.map(e=>e.href)") == urls
        check_layout(page, ".game-link")
    page.emulate_media(reduced_motion="reduce")
    page.reload()
    page.wait_for_selector(".hosts.painted")
    page.route("**/costumes.svg", lambda route: route.abort())
    page.reload()
    assert page.locator(".hosts img:visible").count() == 2
    check_layout(page, ".game-link")
    # Keep the exact printed QR artwork, even when adding new games.
    import hashlib
    qr = (ROOT / "assets/portal-qr.png").read_bytes()
    assert hashlib.sha256(qr).hexdigest() == (
        "d9dccda71fedaac349a8bceb6d261f571ff9a7cc4138a3053c29ecbd7979954b"
    )


if __name__ == "__main__":
    run()
