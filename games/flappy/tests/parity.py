"""Replay the same taps against Phase 2 and the local build in temporary browser contexts."""
import os
import subprocess

from playwright.sync_api import sync_playwright

from mobile import FRAMES, ROOT, local_only

BASE = "131c568c8029d9f889784000f2dc3f4116c9503b"
CASES = [
    (390, 844, "avi", False, 34, 16),
    (320, 568, "koko", True, 21, 7),
    (844, 390, "avi", False, 11, 3),
    (412, 915, "koko", False, 16, 7),
]

# Read the closure from a test-only copy. No debug API or test RNG ships to players.
OBSERVER = """
window.inspectFlight = () => JSON.stringify([
    status, choice, W, H, bird, score, pipes, gap, speed, elapsed,
    spawnCounter, particles, data.best
]);
"""
REPLAY = """
count => {
  const out = [inspectFlight()];
  const interval = Math.max(345, Math.min(410, innerHeight * .48)) / 9.8 - 1;
  function advance(frames) {
    for (let i = 0; i < frames; i++) {
      step(1);
      out.push(inspectFlight());
      if (document.querySelector('.scorebig')) break;
    }
  }
  for (let i = 0; i < count; i++) {
    document.querySelector('#world').dispatchEvent(new PointerEvent('pointerdown'));
    const initialDrop = innerHeight > 700 ? 7 : 6;
    advance(Math.round(interval * (i+1)) - Math.round(interval * i) + (i === 0 ? initialDrop : 0));
    if (document.querySelector('.scorebig')) break;
    if (i === 6) {
      document.getElementById('pauseBtn').click();
      advance(3);
      document.querySelector('[data-action=resume]').click();
      advance(1);
    }
  }
  advance(95);
  return out;
}
"""


def replay(browser, html, width, height, hero, reduced, taps, final_score):
    page = browser.new_page(
        viewport={"width": width, "height": height}, is_mobile=True, has_touch=True,
        locale="he-IL", reduced_motion="reduce" if reduced else "no-preference",
    )
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    hook = "function tick(time){"
    assert html.count(hook) == 1
    observed = html.replace(hook, OBSERVER + hook)
    page.route("**/*", local_only)
    page.route("https://test.invalid/", lambda r: r.fulfill(body=observed, content_type="text/html"))
    page.add_init_script(FRAMES + "let seed=0; Math.random=()=>.5+.05*Math.sin(++seed);")
    page.goto("https://test.invalid/")
    page.dispatch_event(f"[data-hero={hero}]", "click")
    page.dispatch_event("#audioBtn", "click")
    page.dispatch_event("#startBtn", "click")
    trace = page.evaluate(REPLAY, taps)
    assert page.inner_text(".scorebig") == str(final_score)
    assert not errors, errors
    page.close()
    return trace


def run():
    original = subprocess.check_output(["git", "show", BASE + ":index.html"], cwd=ROOT).decode()
    current = (ROOT / "index.html").read_text()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for case in CASES:
            before = replay(browser, original, *case)
            after = replay(browser, current, *case)
            assert len(before) == len(after), (case, len(before), len(after))
            for i, (a, b) in enumerate(zip(before, after)):
                assert a == b, (case, i, a, b)
            print("PASS", case, len(before), "samples", flush=True)
        browser.close()


if __name__ == "__main__":
    run()
