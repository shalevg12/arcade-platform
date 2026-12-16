"""Compare all nine reveals, tied rounds, rematches, wins and losses against Phase 2."""
import os
import subprocess

from playwright.sync_api import sync_playwright

from mobile import ROOT, local_only

BASE = "33d66f658cb75202fed422a5d01994fe4315da3a"
# Record timing without adding real-time sleeps or altering the outcome logic.
CLOCK = """
window.queue = new Map();
let timerId=0;
window.setTimeout = (fn, ms) => {
  queue.set(++timerId,{fn, ms});
  return timerId;
};
window.clearTimeout = id => queue.delete(id);
window.takeTimer = ms => {
  const next = [...queue].find(([id,t]) => t.ms === ms);
  if (!next) throw Error('Missing game timer ' + ms);
  queue.delete(next[0]);
  next[1].fn();
};
window.cpu = 0;
crypto.getRandomValues = a => {a[0]=window.cpu;return a};
window.lossEvents=0;
window.BarberCommonAds = {create:()=>({recordGameOver:()=>window.lossEvents++})};
"""
PLAY = """
() => {
  const keys = ['rock','paper','scissors'];
  const click = selector => document.querySelector(selector).click();
  const trace = [];
  function turn(mine, theirs) {
    window.cpu = theirs;
    click('[data-move='+keys[mine]+']');
    if (document.querySelectorAll('[data-move]:disabled').length !== 3) throw Error('Double play possible');
    takeTimer(1400);
    const outcome = ['win','lose','tie'].find(x=>document.querySelector('.stage-msg.'+x));
    trace.push([mine, theirs, outcome, ...Array.from(document.querySelectorAll('.score'),n=>n.textContent)]);
  }
  for (const rival of ['avi','koko']) {
    click('[data-select='+rival+']');
    for (let i=0;i<3;i++) for (let j=0;j<3;j++) {
      click('#startBtn');
      turn(i,j);
      click('#homeBack');
    }
    click('#startBtn');
    for (const move of [0,1]) {
      turn(2,2);
      for (let i=0;i<3;i++) turn(move,2);
      takeTimer(1550);
      trace.push([document.querySelector('.final-score bdi').textContent,
        JSON.parse(localStorage['barber-battle-v1']).guests,lossEvents]);
      click(move===0 ? '#rematch' : '#switchRival');
    }
  }
  return trace;
}
"""


def replay(browser, html):
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", local_only)
    page.route("https://test.invalid/", lambda r: r.fulfill(body=html, content_type="text/html"))
    page.add_init_script(CLOCK)
    page.goto("https://test.invalid/")
    result = page.evaluate(PLAY)
    assert not errors, errors
    page.close()
    return result


def run():
    original = subprocess.check_output(["git", "show", BASE + ":index.html"], cwd=ROOT).decode()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        before = replay(browser, original)
        after = replay(browser, (ROOT / "index.html").read_text())
        assert before == after
        assert after[-1] == ["0 : 3", 4, 2]
        assert all(r[2] in {"win", "lose", "tie"} for r in after if len(r) == 5)
        print("PASS 34 reveals, 4 matches, 2 loss events")
        browser.close()


if __name__ == "__main__":
    run()
