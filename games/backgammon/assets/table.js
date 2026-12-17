/* Shesh-besh vs the barber: board drawing, touch (tap or drag), turns and the barber's banter.
 * Rules live in engine.js, the barber's choices in ai.js. Absolute board: the player moves 24 -> 1. */
(() => {
  'use strict';
  const E = window.ShesBesh, AI = window.ShesBeshAI;
  const $ = id => document.getElementById(id);
  const NAMES = { avi: 'אבי', koko: 'קוקו' };
  const COLORS = { avi: '#1bb89b', koko: '#305dae' };
  const INK = '#102944', SUN = '#ffcf3d', POLE = '#ff5a4e';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // Who is who: you play as your barber (from the portal), the other barber sits across the board.
  const hero = window.ArcadeHero?.get('avi') === 'koko' ? 'koko' : 'avi';
  const rival = hero === 'avi' ? 'koko' : 'avi';
  $('oppName').textContent = NAMES[rival];
  $('oppFace').src = `../core/faces/${rival}.webp`;
  $('oppFace').alt = NAMES[rival];

  // ---------- state ----------
  let S = E.start();
  let phase = 'opening';          // opening | roll | move | ai | over
  let T = null, myDice = [], oppDice = [];
  let history = [];               // snapshots for undo within the turn
  let sel = null, targets = [];   // selected source (25 = bar) and where it can go
  let drag = null;                // { x, y, moved, from }
  let flying = null;              // checker in flight { side, fromXY, toXY, t0, dur, lift }
  let busy = false;
  let movable = new Set();        // where a checker can start from right now
  function refreshMovable() { movable = phase === 'move' && T ? new Set(E.legalSteps(E.view(S, 'me'), T).map(s => s.from)) : new Set(); }

  // ---------- geometry ----------
  const canvas = $('board'), ctx = canvas.getContext('2d');
  let W = 0, H = 0, G = null;
  function layout() {
    const box = $('tableBox').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = Math.round(box.width); H = Math.round(box.height);
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const f = 9, tray = Math.max(26, Math.min(34, H * 0.06)), bar = Math.max(26, Math.min(36, H * 0.065)), gap = 10;
    const innerTop = f, innerBottom = H - f - tray;
    const rh = (innerBottom - innerTop - bar) / 12;
    const colW = (W - 2 * f - gap) / 2;
    const r = Math.max(9, Math.min(rh * 0.46, colW / 8.2));
    G = { f, tray, bar, gap, innerTop, innerBottom, rh, colW, r };
  }
  // point -> { col: 'L'|'R', row }
  function rc(p) {
    if (p >= 1 && p <= 12) return { col: 'R', row: p <= 6 ? 12 - p : 12 - p };
    return { col: 'L', row: p - 13 };
  }
  function rowTop(row) { return G.innerTop + G.rh * row + (row >= 6 ? G.bar : 0); }
  function rowMid(row) { return rowTop(row) + G.rh / 2; }
  const barMid = () => G.innerTop + 6 * G.rh + G.bar / 2;
  const trayMid = () => G.innerBottom + G.tray / 2;
  function stackStep(n) { const fit = Math.floor(G.colW / (2 * G.r)); return n <= fit ? 2 * G.r : (G.colW - 2 * G.r) / (n - 1); }
  function checkerXY(p, k, n) {
    const { col, row } = rc(p), st = stackStep(n);
    const x = col === 'R' ? W - G.f - G.r - k * st : G.f + G.r + k * st;
    return { x, y: rowMid(row) };
  }
  function barXY(side, k) {   // player's checkers wait on the right half of the bar, the barber's on the left
    const x = side === 'me' ? W / 2 + G.r + 6 + k * G.r * 1.3 : W / 2 - G.r - 6 - k * G.r * 1.3;
    return { x, y: barMid() };
  }
  function offXY(side, k) {
    const x = side === 'me' ? W - G.f - 8 - k * 7 : G.f + 8 + k * 7;
    return { x, y: trayMid() };
  }
  // Where a click lands: point number, 'bar' or 'off'
  function hit(x, y) {
    if (!G) return null;
    if (y >= G.innerBottom) return x > W / 2 ? 'off' : null;
    const by = G.innerTop + 6 * G.rh;
    if (y >= by && y <= by + G.bar) return 'bar';
    let row = y < by ? Math.floor((y - G.innerTop) / G.rh) : 6 + Math.floor((y - by - G.bar) / G.rh);
    row = Math.max(0, Math.min(11, row));
    if (x >= W / 2) return row <= 5 ? 12 - row : 12 - row;   // right column: 12..7 then 6..1
    return 13 + row;
  }

  // ---------- drawing ----------
  function checker(x, y, side, ring) {
    const c = side === 'me' ? COLORS[hero] : COLORS[rival];
    ctx.beginPath(); ctx.arc(x, y + 2, G.r, 0, 7); ctx.fillStyle = '#10294455'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, G.r, 0, 7); ctx.fillStyle = c; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, G.r * 0.62, 0, 7); ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 2; ctx.stroke();
    if (ring) { ctx.beginPath(); ctx.arc(x, y, G.r + 3.5, 0, 7); ctx.strokeStyle = SUN; ctx.lineWidth = 4; ctx.stroke(); }
  }
  function triangle(p, glow) {
    const { col, row } = rc(p), top = rowTop(row), mid = top + G.rh / 2, len = G.colW * 0.93;
    const baseX = col === 'R' ? W - G.f : G.f, tipX = col === 'R' ? baseX - len : baseX + len;
    ctx.beginPath(); ctx.moveTo(baseX, top + 1); ctx.lineTo(tipX, mid); ctx.lineTo(baseX, top + G.rh - 1); ctx.closePath();
    ctx.fillStyle = glow ? SUN : (p % 2 ? POLE : '#d8b07a'); ctx.fill();
    if (glow) { ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); }
  }
  function draw(now) {
    if (!G) return;
    ctx.clearRect(0, 0, W, H);
    // wooden case and felt
    ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.fill();
    ctx.fillStyle = '#f7ead2'; ctx.beginPath(); ctx.roundRect(G.f - 3, G.f - 3, W - 2 * G.f + 6, G.innerBottom - G.f + 6, 10); ctx.fill();
    const tset = new Set(targets.map(t => t.to));
    const pulse = reduce.matches ? 1 : 0.6 + 0.4 * Math.sin(now / 160);
    for (let p = 1; p <= 24; p++) triangle(p, false);
    ctx.globalAlpha = pulse;
    for (const p of tset) if (p >= 1) triangle(p, true);
    ctx.globalAlpha = 1;
    // where the checker would land
    ctx.setLineDash([5, 4]); ctx.lineWidth = 3; ctx.strokeStyle = INK;
    for (const p of tset) if (p >= 1) {
      const n = S.pts[p] > 0 ? S.pts[p] : 0, at = checkerXY(p, Math.min(n, 14), n + 1);
      ctx.beginPath(); ctx.arc(at.x, at.y, G.r - 1, 0, 7); ctx.fillStyle = '#ffffffb0'; ctx.fill(); ctx.stroke();
    }
    ctx.setLineDash([]);
    // the bar: a barber pole
    const by = G.innerTop + 6 * G.rh;
    ctx.save(); ctx.beginPath(); ctx.rect(G.f - 3, by, W - 2 * G.f + 6, G.bar); ctx.clip();
    ctx.fillStyle = '#fff'; ctx.fillRect(0, by, W, G.bar);
    ctx.fillStyle = POLE; const off = reduce.matches ? 0 : (now / 40) % 28;
    for (let x = -40 + off; x < W + 40; x += 28) { ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x + 14, by); ctx.lineTo(x - 2, by + G.bar); ctx.lineTo(x - 16, by + G.bar); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(G.f - 3, by, W - 2 * G.f + 6, G.bar);
    // trays
    const ty = G.innerBottom + 3;
    ctx.fillStyle = tset.has(0) ? SUN : '#5a361e';
    ctx.beginPath(); ctx.roundRect(W / 2 + 3, ty, W / 2 - G.f - 3, G.tray - 6, 8); ctx.fill();
    if (tset.has(0)) { ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); }
    ctx.fillStyle = '#5a361e'; ctx.beginPath(); ctx.roundRect(G.f, ty, W / 2 - G.f - 3, G.tray - 6, 8); ctx.fill();
    for (const side of ['me', 'ai']) for (let k = 0; k < S.off[side]; k++) {
      const { x, y } = offXY(side, k);
      ctx.fillStyle = side === 'me' ? COLORS[hero] : COLORS[rival]; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(x - 3, y - (G.tray - 14) / 2, 6, G.tray - 14, 2); ctx.fill(); ctx.stroke();
    }
    if (tset.has(0)) { ctx.fillStyle = INK; ctx.font = `800 ${Math.round(G.tray * 0.45)}px Rubik,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('להוציא ⬇', W * 0.75, trayMid()); }
    // checkers
    for (let p = 1; p <= 24; p++) {
      let n = Math.abs(S.pts[p]); if (!n) continue;
      const side = S.pts[p] > 0 ? 'me' : 'ai';
      if (drag?.moved && drag.from === p) n--;
      if (flying && flying.lift === p) n--;
      const shown = Math.min(n, 15);
      for (let k = 0; k < shown; k++) {
        const { x, y } = checkerXY(p, k, shown);
        const top = k === shown - 1;
        checker(x, y, side, top && side === 'me' && !busy && (sel === p || (sel == null && movable.has(p))));
      }
    }
    for (const side of ['me', 'ai']) {
      let n = S.bar[side];
      if (side === 'me' && drag?.moved && drag.from === 25) n--;
      if (flying && flying.lift === (side === 'me' ? 'barMe' : 'barAi')) n--;
      for (let k = 0; k < n; k++) { const { x, y } = barXY(side, k); checker(x, y, side, side === 'me' && k === n - 1 && !busy && (sel === 25 || (sel == null && movable.has(25)))); }
    }
    if (flying) {
      const k = Math.min(1, (now - flying.t0) / flying.dur), e = 1 - (1 - k) ** 3;
      const x = flying.a.x + (flying.b.x - flying.a.x) * e, y = flying.a.y + (flying.b.y - flying.a.y) * e - Math.sin(k * Math.PI) * G.r * 1.2;
      checker(x, y, flying.side, false);
    }
    if (drag?.moved) checker(drag.x, drag.y - G.r * 0.6, 'me', true);
  }
  function loop(now) { draw(now); requestAnimationFrame(loop); }

  // ---------- helpers ----------
  const sleep = ms => new Promise(r => setTimeout(r, reduce.matches ? Math.min(ms, 60) : ms));
  const roll = () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 6);   // fair: every face 1/6
  const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  function dieEl(n, used, rolling) {
    const d = document.createElement('span'); d.className = 'die' + (used ? ' used' : '') + (rolling ? ' rolling' : '');
    d.setAttribute('aria-label', String(n));
    for (let c = 1; c <= 9; c++) { const i = document.createElement('i'); if (!PIPS[n].includes(c)) i.style.visibility = 'hidden'; d.appendChild(i); }
    return d;
  }
  function showDice(el, values, usedCount = 0, rolling = false) {
    // The barber's strip is narrow: a double shows as two dice and "x2".
    if (el.id === 'oppDice' && values.length === 4) {
      const x = document.createElement('b'); x.className = 'times'; x.textContent = '×2';
      return el.replaceChildren(dieEl(values[0], usedCount >= 4, rolling), dieEl(values[1], usedCount >= 4, rolling), x);
    }
    el.replaceChildren(...values.map((v, i) => dieEl(v, i < usedCount, rolling)));
  }
  function paintMyDice() {
    if (!T) return showDice($('myDice'), myDice);
    // order the shown dice so the used ones come first
    const left = T.dice.slice(); const used = [];
    for (const s of T.played) { left.splice(left.indexOf(s.die), 1); used.push(s.die); }
    showDice($('myDice'), used.concat(left), used.length);
  }
  async function animateRoll(el, final, count) {
    for (let i = 0; i < 7; i++) { showDice(el, Array.from({ length: count }, roll), 0, true); await sleep(60); }
    showDice(el, final);
  }
  let bubbleTimer = 0;
  function say(list) {
    const text = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
    const b = $('bubble'); b.textContent = text; b.classList.add('show');
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => b.classList.remove('show'), 2800);
  }
  const status = t => { $('status').textContent = t || ''; };
  function paintOff() { $('oppOff').textContent = `הוציא ${S.off.ai} מתוך 15`; }

  const LINES = {
    hello: ['שב, תתרווח. זה ייקח לך זמן', 'שש-בש זה לא תספורת, פה אני לא מתפשר', 'בוא נראה מה שווה הלקוח'],
    aiDouble: ['דאבל! ככה עושים את זה', 'דאבל! תכתוב את זה'],
    aiShesh: ['שש-בש!!', 'שש-בש, איזה יופי'],
    aiHit: ['אכלתי לך! שב בתור כמו כולם', 'חזרה להתחלה, כמו פן שלא החזיק', 'סליחה, לא ראיתי אותך שם 😏'],
    meHit: ['אאוץ׳! זה כאב יותר מתער קהה', 'טוב, את זה לא ראיתי', 'ככה עושים ללקוח קבוע?'],
    meDouble: ['דאבל? מזל של מתחילים', 'יאללה, גם לי מגיע דאבל'],
    meBlocked: ['חסום! אין לך לאן ללכת', 'נו, תחכה בתור'],
    aiBlocked: ['אני חסום... תמשיך, תמשיך', 'טוב, הקוביות היום לא איתי'],
    meBearing: ['מתחיל להוציא? אל תתלהב', 'רגע רגע, עוד לא גמרנו'],
    aiWin: ['ניצחתי! תבוא לתספורת הבאה לנקמה', 'כמו שאמרתי, פה אני לא מתפשר'],
    aiMars: ['מארס! ספרים לא מפסידים בבית שלהם'],
    meWin: ['טוב, הקוביות היום לא איתי', 'כל הכבוד... אבל אל תספר לאף אחד'],
    meMars: ['מארס?! אל תספר לאף אחד שזה קרה']
  };

  // Steps are in that side's view; convert to board places for the flight.
  async function animateStep(side, s, dur) {
    const fromAbs = s.from === 25 ? 'bar' : side === 'me' ? s.from : 25 - s.from;
    const toAbs = s.to === 0 ? 'off' : side === 'me' ? s.to : 25 - s.to;
    const fromK = fromAbs === 'bar' ? S.bar[side] - 1 : Math.abs(S.pts[fromAbs]) - 1;
    const a = fromAbs === 'bar' ? barXY(side, fromK) : checkerXY(fromAbs, Math.min(fromK, 14), Math.abs(S.pts[fromAbs]));
    const destN = toAbs === 'off' ? S.off[side] : (Math.sign(S.pts[toAbs]) === (side === 'me' ? 1 : -1) ? Math.abs(S.pts[toAbs]) : 0);
    const b = toAbs === 'off' ? offXY(side, destN) : checkerXY(toAbs, Math.min(destN, 14), destN + 1);
    flying = { side, a, b, t0: performance.now(), dur, lift: fromAbs === 'bar' ? (side === 'me' ? 'barMe' : 'barAi') : fromAbs };
    await sleep(dur);
    flying = null;
    const before = { ...S.bar };
    S = E.unview(E.step(E.view(S, side), s.from, s.die), side);
    return S.bar[side === 'me' ? 'ai' : 'me'] > before[side === 'me' ? 'ai' : 'me'];   // was it a hit?
  }

  // ---------- turns ----------
  function setButtons() {
    const rolling = phase === 'roll';
    $('rollBtn').hidden = !rolling; $('rollBtn').classList.toggle('go', rolling);
    const finished = phase === 'move' && T && T.played.length >= T.total;
    $('doneBtn').hidden = !(phase === 'move');
    $('doneBtn').disabled = !finished || busy;
    $('doneBtn').classList.toggle('go', finished && !busy);
    $('undoBtn').disabled = !(phase === 'move' && history.length && !busy);
  }

  async function opening() {
    phase = 'opening'; setButtons();
    status('מי מתחיל? כל אחד מגלגל קוביה אחת');
    await sleep(500);
    for (;;) {
      const a = roll(), b = roll();
      await Promise.all([animateRoll($('myDice'), [a], 1), animateRoll($('oppDice'), [b], 1)]);
      if (a === b) { status('שוויון! עוד פעם'); await sleep(900); continue; }
      await sleep(500);
      if (a > b) { status(`יצא לך ${a} מול ${b}, אתה מתחיל עם שתי הקוביות`); return startMyTurn(a, b); }
      status(`${NAMES[rival]} מתחיל עם ${b} מול ${a}`); await sleep(700);
      return aiTurn(b, a);
    }
  }

  function startMyTurn(d1, d2) {
    phase = 'move'; myDice = E.diceList(d1, d2);
    T = E.turn(E.view(S, 'me'), d1, d2); history = []; sel = null; targets = [];
    refreshMovable(); paintMyDice(); setButtons();
    if (d1 === d2 && Math.random() < 0.5) say(LINES.meDouble);
    if (T.total === 0) {
      status('אין לך מהלך חוקי עם הקוביות האלה'); say(LINES.meBlocked);
      busy = true; setButtons();
      return sleep(1500).then(() => { busy = false; endMyTurn(); });
    }
    status(T.total < T.dice.length ? `אפשר לשחק רק ${T.total} מהקוביות` : 'לחצו על אבן כדי לראות לאן היא יכולה ללכת, או גררו אותה');
  }

  async function myRoll() {
    if (phase !== 'roll') return;
    phase = 'rolling'; setButtons(); status('');
    const d1 = roll(), d2 = roll();
    await animateRoll($('myDice'), d1 === d2 ? [d1, d1, d1, d1] : [d1, d2], d1 === d2 ? 4 : 2);
    startMyTurn(d1, d2);
  }

  function select(from) {
    sel = from;
    targets = from == null ? [] : E.targetsFrom(E.view(S, 'me'), T, from);
  }

  async function moveTo(target) {
    if (busy) return;
    busy = true; setButtons();
    history.push({ S: E.clone(S), played: T.played.slice() });
    const startedBearing = S.off.me === 0;
    sel = null; targets = [];
    let hitOne = false;
    for (const s of target.steps) {
      hitOne = (await animateStep('me', s, 170)) || hitOne;
      T.played.push(s);
    }
    busy = false;
    refreshMovable(); paintMyDice(); setButtons();
    if (hitOne) say(LINES.meHit);
    if (startedBearing && S.off.me > 0) say(LINES.meBearing);
    if (E.result(S)) return finish();
    if (T.played.length >= T.total) status('סיימת את המהלכים. לחצו "סיום התור" או בטלו מהלך');
    else status('');
  }

  function undo() {
    if (busy || !history.length) return;
    const h = history.pop(); S = h.S; T.played = h.played; select(null);
    refreshMovable(); paintMyDice(); setButtons(); status('');
  }

  function endMyTurn() {
    if (busy) return;
    sel = null; targets = []; T = null; history = []; movable = new Set();
    showDice($('myDice'), myDice, myDice.length);
    aiTurn();
  }

  async function aiTurn(o1, o2) {
    phase = 'ai'; setButtons(); status(`${NAMES[rival]} משחק…`);
    await sleep(500);
    let d1 = o1, d2 = o2;
    if (d1 == null) { d1 = roll(); d2 = roll(); await animateRoll($('oppDice'), d1 === d2 ? [d1, d1, d1, d1] : [d1, d2], d1 === d2 ? 4 : 2); }
    else showDice($('oppDice'), [d1, d2]);
    oppDice = E.diceList(d1, d2);
    if ((d1 === 6 && d2 === 5) || (d1 === 5 && d2 === 6)) say(LINES.aiShesh);
    else if (d1 === d2) say(LINES.aiDouble);
    await sleep(450);
    const steps = AI.choose(S, d1, d2, 1);
    if (!steps.length) { say(LINES.aiBlocked); await sleep(1200); }
    let hitOne = false;
    for (let i = 0; i < steps.length; i++) {
      hitOne = (await animateStep('ai', steps[i], 330)) || hitOne;
      showDice($('oppDice'), oppDice, i + 1);
      await sleep(90);
    }
    paintOff();
    if (hitOne) say(LINES.aiHit);
    if (E.result(S)) return finish();
    await sleep(250);
    phase = 'roll'; T = null; setButtons(); status('התור שלך');
  }

  function finish() {
    phase = 'over'; movable = new Set(); setButtons(); sel = null; targets = [];
    const r = E.result(S), won = r.winner === 'me';
    window.ArcadeStats?.track('game_over');
    say(won ? (r.mars ? LINES.meMars : LINES.meWin) : (r.mars ? LINES.aiMars : LINES.aiWin));
    setTimeout(() => {
      $('card').innerHTML = `
        <img class="face" src="../core/faces/${won ? hero : rival}.webp" alt="">
        <h2 id="cardTitle">${won ? (r.mars ? 'מארס! ניצחון כפול' : 'ניצחת!') : (r.mars ? `${NAMES[rival]} עשה לך מארס` : `${NAMES[rival]} ניצח`)}</h2>
        <p>${won ? `השארת את ${NAMES[rival]} עם ${15 - S.off.ai} אבנים על הלוח` : `נשארו לך ${15 - S.off.me} אבנים על הלוח`}</p>
        ${won ? `<p class="score" dir="ltr">+${r.points}</p><p>${r.points === 2 ? 'מארס שווה שתי נקודות בטבלה' : 'נקודה לטבלה השבועית'}</p>` : ''}
        <div class="row" id="endRow">
          <button class="cta" type="button" id="againBtn">עוד משחק ←</button>
          <a class="ghost" href="../">לכל המשחקים</a>
        </div>`;
      $('overlay').hidden = false;
      $('againBtn').addEventListener('click', newGame);
      $('againBtn').focus({ preventScroll: true });
      window.ArcadeBoard?.over({ game: 'backgammon', won, points: r.points, hero, into: $('endRow') });
    }, 1300);
  }

  function newGame() {
    $('overlay').hidden = true;
    window.ArcadeBoard?.hide();
    window.ArcadeStats?.track('game_start');
    S = E.start(); T = null; history = []; sel = null; targets = []; myDice = []; oppDice = [];
    showDice($('myDice'), []); showDice($('oppDice'), []); paintOff();
    say(LINES.hello);
    opening();
  }

  // ---------- touch: tap to see targets, or drag ----------
  function local(e) { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  const sourcesNow = () => (phase === 'move' && !busy ? movable : new Set());
  const asSource = h => (h === 'bar' ? 25 : typeof h === 'number' ? h : null);
  const asTarget = h => (h === 'off' ? 0 : typeof h === 'number' ? h : null);

  canvas.addEventListener('pointerdown', e => {
    if (phase !== 'move' || busy) return;
    const { x, y } = local(e), h = hit(x, y), src = asSource(h);
    if (src != null && sourcesNow().has(src) && !(sel != null && targets.some(t => t.to === asTarget(h)) && src !== sel)) {
      if (sel !== src) select(src);
      drag = { x, y, sx: x, sy: y, moved: false, from: src };
      canvas.setPointerCapture(e.pointerId);
    } else drag = null;
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const { x, y } = local(e);
    drag.x = x; drag.y = y;
    if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) > 8) drag.moved = true;
  });
  canvas.addEventListener('pointerup', e => {
    if (phase !== 'move' || busy) { drag = null; return; }
    const { x, y } = local(e), h = hit(x, y);
    if (drag?.moved) {
      const to = asTarget(h), t = targets.find(tt => tt.to === to);
      drag = null;
      if (t) return moveTo(t);
      return;                                   // dropped somewhere else: checker goes back, still selected
    }
    const tapped = drag; drag = null;
    if (tapped) return;                         // a tap on a movable checker selected it
    const to = asTarget(h), t = sel != null ? targets.find(tt => tt.to === to) : null;
    if (t) return moveTo(t);
    select(null);
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  $('rollBtn').addEventListener('click', myRoll);
  $('doneBtn').addEventListener('click', endMyTurn);
  $('undoBtn').addEventListener('click', undo);
  $('helpBtn').addEventListener('click', () => {
    $('card').innerHTML = `
      <h2 id="cardTitle">איך משחקים</h2>
      <ul>
        <li>מגלגלים, לוחצים על אבן והמשולשים שאפשר להגיע אליהם נדלקים בצהוב. לוחצים על משולש, או פשוט גוררים את האבן.</li>
        <li>אתם זזים עם השעון: עולים בצד שמאל, יורדים בצד ימין, ומוציאים למגש הימני למטה.</li>
        <li>אבן בודדה שנאכלת עולה על עמוד הספר באמצע, וצריכה להיכנס מחדש לפני כל מהלך אחר.</li>
        <li>כשכל האבנים בבית (ששת המשולשים התחתונים מימין), מתחילים להוציא. מי שמוציא את כל ה-15 ראשון מנצח.</li>
        <li>מארס: אם היריב לא הספיק להוציא אף אבן, הניצחון כפול.</li>
        <li>טעיתם? ↶ מחזיר את המהלך עד שלוחצים "סיום התור". הקוביות הוגנות, בלי טריקים.</li>
      </ul>
      <div class="row"><button class="cta" type="button" id="closeHelp">הבנתי</button></div>`;
    $('overlay').hidden = false;
    $('closeHelp').addEventListener('click', () => { $('overlay').hidden = true; });
  });

  new ResizeObserver(() => layout()).observe($('tableBox'));
  layout();
  requestAnimationFrame(loop);
  // for tests
  window.__shesh = { get state() { return S; }, get phase() { return phase; }, get turn() { return T; }, get targets() { return targets; },
    set: (s) => { S = s; }, startMyTurn, aiTurn, xy: (p, k = 0, n = 1) => checkerXY(p, k, n), barXY, finish };
  newGame();
})();
