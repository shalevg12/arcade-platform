"""Exercise both renderers with the same random stream, browser clock and action log."""
import os
import subprocess

from playwright.sync_api import sync_playwright

from mobile import FRAMES, ROOT, local_only

BASE = "3d55b3f3dd000ff5f0c839d237620f0ffa8b165f"
# Installed in a temporary page only. Do not add debug hooks to the game.
OBSERVE = """
window.snapshot = () => ({
  clock, runner: {...runner}, randomState:window.seed,
  objects: objects.map(o=>[o.lane,o.z,o.type,o.phase]),
  sparks: particles.length
});
"""
REPLAY = """
({inputs, auto, frames}) => {
  const states = [], log = [], controls = {};
  document.querySelectorAll('[data-action]').forEach(b=>controls[b.dataset.action]=b);
  for (let i=0; i<frames; i++) {
    const {objects,runner} = snapshot();
    if (runner.finished) break;
    let actions = inputs ? inputs[i] : [];
    if (!inputs && auto) {
      // Use ordinary lane buttons on the baseline to follow a free lane.
      const near = objects.filter(o=>o[2]!=='coin' && o[1]>13 && o[1]<28);
      if (near.some(o=>o[0]===runner.lane)) {
        const target = [-1,0,1].find(n=>!near.some(o=>o[0]===n));
        actions = Array(Math.abs(target-runner.lane)).fill(target<runner.lane?'left':'right');
      }
    } else if (!inputs && i % 67 === 22) actions = [i%2 ? 'jump' : 'slide'];
    if (i===60) {
      document.getElementById('pauseBtn').click();
      step(4);
      document.getElementById('resumeBtn').click();
    }
    log.push(actions);
    actions.forEach(action=>controls[action].click());
    step(1,40);
    states.push(snapshot());
  }
  return {states,log};
}
"""


def replay(browser, html, hero, reduced, log=None):
    page = browser.new_page(
        viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True,
        locale="he-IL", reduced_motion="reduce" if reduced else "no-preference",
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    hook = "function frame(ts){"
    assert html.count(hook) == 1
    observed = html.replace(hook, OBSERVE + hook)
    page.route("**/*", local_only)
    page.route("https://test.invalid/", lambda r: r.fulfill(body=observed, content_type="text/html"))
    page.add_init_script(FRAMES + """
        window.seed = 421;
        Math.random=()=> (window.seed = Math.imul(1664525,window.seed)+1013904223 >>> 0) / 4294967296;
    """)
    page.goto("https://test.invalid/")
    page.dispatch_event("#choose" + hero, "click")
    page.dispatch_event("#startBtn", "click")
    result = page.evaluate(REPLAY, {
        "inputs": log, "auto": hero == "Avi", "frames": 800 if log is None else len(log)
    })
    assert not errors, errors
    page.close()
    return result


def run():
    original = subprocess.check_output(["git", "show", BASE + ":index.html"], cwd=ROOT).decode()
    current = (ROOT / "index.html").read_text()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for hero, reduced in [("Avi", False), ("Koko", False), ("Koko", True)]:
            before = replay(browser, original, hero, reduced)
            after = replay(browser, current, hero, reduced, before["log"])
            assert len(after["states"]) == len(before["states"])
            for i, (a, b) in enumerate(zip(before["states"], after["states"])):
                assert a == b, (hero, i, a, b)
            states = after["states"]
            final = states[-1]["runner"]
            assert len(states) > 100
            if hero == "Avi":
                assert final["score"] > 200 and final["coins"] > 0
                assert {o[2] for state in states for o in state["objects"]} == {"gate", "cart", "chair", "coin"}
            else:
                assert final["health"] < 3
            print("PASS", hero, "reduced", reduced, len(states), "frames, score",
                  int(final["score"]), "coins", final["coins"], "hearts", final["health"], flush=True)
        browser.close()


if __name__ == "__main__":
    run()
