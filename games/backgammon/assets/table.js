/* Shesh-besh vs the barber: board drawing, touch, turns and the barber's banter.
 * Rules live in engine.js, the barber's choices in ai.js. Absolute board: the player moves 24 -> 1.
 *
 * Landscape board, classic layout seen from the player's chair:
 *   top row    13 14 15 16 17 18 | 19 20 21 22 23 24   (the barber's home on the top right)
 *   bottom row 12 11 10  9  8  7 |  6  5  4  3  2  1   (your home on the bottom right)
 * Both bear off into the tray on the right. Your dice land on the right half, the barber's on the left.
 *
 * Touch: tap a checker and it moves by the higher die it can use (else the lower); drag it to choose freely. */
(() => {
  'use strict';
  const E = window.ShesBesh, AI = window.ShesBeshAI;
  const $ = id => document.getElementById(id);
  const NAMES = { avi: 'אבי', koko: 'קוקו' };
  const COLORS = { avi: '#1bb89b', koko: '#305dae' };
  const INK = '#102944', SUN = '#ffcf3d', POLE = '#ff5a4e';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // You play as your barber (picked in the portal); the other barber sits across the board.
  const hero = window.ArcadeHero?.get('avi') === 'koko' ? 'koko' : 'avi';
  const rival = hero === 'avi' ? 'koko' : 'avi';
  $('oppName').textContent = NAMES[rival];
  $('oppFace').src = `../core/faces/${rival}.webp`;
  $('oppFace').alt = NAMES[rival];

  // ---------- state ----------
  let S = E.start();
  let phase = 'opening';           // opening | roll | rolling | move | ai | over
  let T = null;                    // your turn (engine turn object, your view)
  let myDice = [], oppDice = [];   // what is shown on the board
  let myRolling = false, oppRolling = false, oppUsed = 0;
  let history = [];
  let drag = null;                 // { from, sx, sy, x, y, moved, targets }
  let flying = null;
  let busy = false;
  let movable = new Set();
  function refreshMovable() { movable = phase === 'move' && T ? new Set(E.legalSteps(E.view(S, 'me'), T).map(s => s.from)) : new Set(); }

  // ---------- geometry (canvas pixels = CSS pixels of the unturned layout) ----------
  const canvas = $('board'), ctx = canvas.getContext('2d');
  let W = 0, H = 0, G = null;
  function layout() {
    const box = $('tableBox');
    W = box.offsetWidth; H = box.offsetHeight;          // layout size, not affected by the quarter turn
    if (!W || !H) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const f = 8, tray = Math.max(30, Math.min(46, W * 0.055)), bar = Math.max(24, Math.min(36, W * 0.04));
    const left = f, right = W - f - tray, top = f, bottom = H - f;
    const pw = (right - left - bar) / 12;
    const innerH = bottom - top, len = innerH * 0.42;   // triangle length; the middle band keeps the dice
    const r = Math.max(9, Math.min(pw * 0.45, len / 8));
    G = { f, tray, bar, left, right, top, bottom, pw, innerH, len, r, mid: top + innerH / 2 };
    placeControls();
  }
  const colX = c => G.left + c * G.pw + (c >= 6 ? G.bar : 0) + G.pw / 2;
  // point -> { col 0..11 left to right, row 'T' | 'B' }
  function rc(p) { return p <= 12 ? { col: 12 - p, row: 'B' } : { col: p - 13, row: 'T' }; }
  function stackStep(n) { const fit = Math.floor(G.len / (2 * G.r)); return n <= fit ? 2 * G.r : (G.len - 2 * G.r) / (n - 1); }
  function checkerXY(p, k, n) {
    const { col, row } = rc(p), st = stackStep(n);
    return { x: colX(col), y: row === 'B' ? G.bottom - G.r - k * st : G.top + G.r + k * st };
  }
  const barX = () => G.left + 6 * G.pw + G.bar / 2;
  function barXY(side, k) {    // waiting to come back in: yours below the middle, the barber's above
    const st = Math.min(2 * G.r, (G.innerH / 2 - 2 * G.r) / Math.max(1, k));
    return { x: barX(), y: side === 'me' ? G.mid + G.r + 6 + k * st : G.mid - G.r - 6 - k * st };
  }
  function offXY(side, k) {
    const x = G.right + G.tray / 2 + 1;
    return { x, y: side === 'me' ? G.bottom - 8 - k * 7 : G.top + 8 + k * 7 };
  }
  // dice spots: yours on the right half, the barber's on the left half
  const diceSpot = side => ({ x: side === 'me' ? (colX(6) + colX(11)) / 2 : (colX(0) + colX(5)) / 2, y: G.mid });
  const DIE = () => Math.max(24, Math.min(40, (G.innerH - 2 * G.len) * 0.88, G.pw * 0.8));

  // Where a touch lands: point number, 'bar' or 'off'
  function hit(x, y) {
    if (!G) return null;
    if (x >= G.right) return 'off';
    const bx = G.left + 6 * G.pw;
    if (x >= bx && x <= bx + G.bar) return 'bar';
    let c = x < bx ? Math.floor((x - G.left) / G.pw) : 6 + Math.floor((x - bx - G.bar) / G.pw);
    c = Math.max(0, Math.min(11, c));
    return y >= G.mid ? 12 - c : 13 + c;
  }

  // Touch position -> canvas position. On a turned page the screen axes are swapped.
  const portrait = matchMedia('(orientation: portrait)');
  const turned = () => portrait.matches;
  function local(e) {
    const b = canvas.getBoundingClientRect();
    return turned() ? { x: e.clientY - b.top, y: b.right - e.clientX } : { x: e.clientX - b.left, y: e.clientY - b.top };
  }
  function toScreen(x, y) {   // the other way round (tests use it)
    const b = canvas.getBoundingClientRect();
    return turned() ? { x: b.right - y, y: b.top + x } : { x: b.left + x, y: b.top + y };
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
    const { col, row } = rc(p), cx = colX(col), half = G.pw / 2 - 1;
    const base = row === 'B' ? G.bottom : G.top, tip = row === 'B' ? G.bottom - G.len : G.top + G.len;
    ctx.beginPath(); ctx.moveTo(cx - half, base); ctx.lineTo(cx, tip); ctx.lineTo(cx + half, base); ctx.closePath();
    ctx.fillStyle = glow ? SUN : (p % 2 ? POLE : '#d8b07a'); ctx.fill();
    if (glow) { ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); }
  }
  const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  function die(x, y, n, used, wobble) {
    const s = DIE();
    ctx.save(); ctx.translate(x, y); ctx.rotate(wobble); ctx.globalAlpha = used ? 0.3 : 1;
    ctx.fillStyle = '#10294466'; ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2 + 3, s, s, s * 0.22); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.22); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    for (const [dx, dy] of PIPS[n]) { ctx.beginPath(); ctx.arc(dx * s * 0.25, dy * s * 0.25, s * 0.085, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  // Two dice (a double shows two dice and how many moves are left: x4, x3...).
  function drawDice(side, values, usedCount, rolling, now) {
    if (!values.length) return;
    const spot = diceSpot(side), s = DIE(), gap = 8;
    const dbl = values.length === 4;
    const shown = dbl ? values.slice(0, 2) : values;
    const total = shown.length * s + (shown.length - 1) * gap;
    shown.forEach((v, i) => {
      const used = dbl ? usedCount >= 4 : i < usedCount;
      const face = rolling ? 1 + Math.floor((now / 70 + i * 3) % 6) : v;
      const wob = rolling ? Math.sin(now / 50 + i) * 0.4 : (i ? 0.08 : -0.07);
      die(spot.x - total / 2 + s / 2 + i * (s + gap), spot.y, face, used && !rolling, wob);
    });
    if (dbl && !rolling && usedCount < 4) {
      ctx.font = `400 ${Math.round(s * 0.5)}px "Secular One",system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.fillStyle = INK;
      const label = '×' + (4 - usedCount), lx = spot.x, ly = spot.y - s * 0.95;
      ctx.strokeText(label, lx, ly); ctx.fillText(label, lx, ly);
    }
  }
  function draw(now) {
    if (!G) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.roundRect(0, 0, W, H, 16); ctx.fill();
    ctx.fillStyle = '#f7ead2'; ctx.beginPath(); ctx.roundRect(G.left - 2, G.top - 2, G.right - G.left + 4, G.innerH + 4, 9); ctx.fill();
    const tset = new Set(drag?.moved ? drag.targets.map(t => t.to) : []);
    const pulse = reduce.matches ? 1 : 0.6 + 0.4 * Math.sin(now / 160);
    for (let p = 1; p <= 24; p++) triangle(p, false);
    ctx.globalAlpha = pulse; for (const p of tset) if (p >= 1) triangle(p, true); ctx.globalAlpha = 1;
    // the bar: a barber pole standing up the middle
    const bx = G.left + 6 * G.pw;
    ctx.save(); ctx.beginPath(); ctx.rect(bx, G.top - 2, G.bar, G.innerH + 4); ctx.clip();
    ctx.fillStyle = '#fff'; ctx.fillRect(bx, 0, G.bar, H);
    ctx.fillStyle = POLE; const off = reduce.matches ? 0 : (now / 40) % 28;
    for (let y = -40 - off; y < H + 40; y += 28) { ctx.beginPath(); ctx.moveTo(bx, y); ctx.lineTo(bx, y + 14); ctx.lineTo(bx + G.bar, y + 30); ctx.lineTo(bx + G.bar, y + 16); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(bx, G.top - 2, G.bar, G.innerH + 4);
    // tray on the right: the barber's half on top, yours below
    ctx.fillStyle = '#5a361e';
    ctx.beginPath(); ctx.roundRect(G.right + 4, G.top, G.tray - 6, G.innerH / 2 - 3, 7); ctx.fill();
    ctx.fillStyle = tset.has(0) ? SUN : '#5a361e';
    ctx.beginPath(); ctx.roundRect(G.right + 4, G.mid + 3, G.tray - 6, G.innerH / 2 - 3, 7); ctx.fill();
    if (tset.has(0)) { ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); }
    for (const side of ['me', 'ai']) for (let k = 0; k < S.off[side]; k++) {
      const { x, y } = offXY(side, k);
      ctx.fillStyle = side === 'me' ? COLORS[hero] : COLORS[rival]; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(x - (G.tray - 16) / 2, y - 3, G.tray - 16, 6, 2); ctx.fill(); ctx.stroke();
    }
    // where a dragged checker would land
    ctx.setLineDash([5, 4]); ctx.lineWidth = 3; ctx.strokeStyle = INK;
    for (const p of tset) if (p >= 1) {
      const n = S.pts[p] > 0 ? S.pts[p] : 0, at = checkerXY(p, n, n + 1);
      ctx.beginPath(); ctx.arc(at.x, at.y, G.r - 1, 0, 7); ctx.fillStyle = '#ffffffb0'; ctx.fill(); ctx.stroke();
    }
    ctx.setLineDash([]);
    // checkers
    for (let p = 1; p <= 24; p++) {
      let n = Math.abs(S.pts[p]); if (!n) continue;
      const side = S.pts[p] > 0 ? 'me' : 'ai';
      if (drag?.moved && drag.from === p) n--;
      if (flying && flying.lift === p) n--;
      for (let k = 0; k < n; k++) {
        const { x, y } = checkerXY(p, k, n);
        checker(x, y, side, k === n - 1 && side === 'me' && !busy && !drag?.moved && movable.has(p));
      }
    }
    for (const side of ['me', 'ai']) {
      let n = S.bar[side];
      if (side === 'me' && drag?.moved && drag.from === 25) n--;
      if (flying && flying.lift === (side === 'me' ? 'barMe' : 'barAi')) n--;
      for (let k = 0; k < n; k++) { const { x, y } = barXY(side, k); checker(x, y, side, side === 'me' && k === n - 1 && !busy && movable.has(25)); }
    }
    // dice on the board
    drawDice('ai', oppDice, oppUsed, oppRolling, now);
    drawDice('me', myDice, T ? T.played.length : 0, myRolling, now);
    if (flying) {
      const k = Math.min(1, (now - flying.t0) / flying.dur), e = 1 - (1 - k) ** 3;
      const x = flying.a.x + (flying.b.x - flying.a.x) * e, y = flying.a.y + (flying.b.y - flying.a.y) * e - Math.sin(k * Math.PI) * G.r * 1.2;
      checker(x, y, flying.side, false);
    }
    if (drag?.moved) checker(drag.x, drag.y - G.r * 0.6, 'me', true);
  }
  function loop(now) { draw(now); requestAnimationFrame(loop); }

  // The buttons sit on the board around your dice; the status line in the barber's half while it is your turn.
  function placeControls() {
    if (!G) return;
    const me = diceSpot('me'), ai = diceSpot('ai');
    Object.assign($('ctl').style, { left: me.x + 'px', top: me.y + 'px' });
    Object.assign($('status').style, { left: ai.x + 'px', top: ai.y + 'px' });
    const s = DIE(), n = myDice.length === 1 ? 1 : 2;
    $('ctl').style.gap = (phase === 'move' ? n * s + (n - 1) * 8 + 22 : 10) + 'px';
  }

  // ---------- helpers ----------
  const sleep = ms => new Promise(r => setTimeout(r, reduce.matches ? Math.min(ms, 60) : ms));
  const roll = () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 6);   // fair: every face 1/6
  let bubbleTimer = 0;
  function say(list) {
    const text = Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;
    const b = $('bubble'); b.textContent = text; b.title = text; b.classList.add('show');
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

  async function animateStep(side, s, dur) {
    const fromAbs = s.from === 25 ? 'bar' : side === 'me' ? s.from : 25 - s.from;
    const toAbs = s.to === 0 ? 'off' : side === 'me' ? s.to : 25 - s.to;
    const fromK = fromAbs === 'bar' ? S.bar[side] - 1 : Math.abs(S.pts[fromAbs]) - 1;
    const a = fromAbs === 'bar' ? barXY(side, fromK) : checkerXY(fromAbs, fromK, Math.abs(S.pts[fromAbs]));
    const mineThere = toAbs !== 'off' && Math.sign(S.pts[toAbs]) === (side === 'me' ? 1 : -1);
    const destN = toAbs === 'off' ? S.off[side] : (mineThere ? Math.abs(S.pts[toAbs]) : 0);
    const b = toAbs === 'off' ? offXY(side, destN) : checkerXY(toAbs, destN, destN + 1);
    flying = { side, a, b, t0: performance.now(), dur, lift: fromAbs === 'bar' ? (side === 'me' ? 'barMe' : 'barAi') : fromAbs };
    await sleep(dur);
    flying = null;
    const other = side === 'me' ? 'ai' : 'me', before = S.bar[other];
    S = E.unview(E.step(E.view(S, side), s.from, s.die), side);
    return S.bar[other] > before;   // a hit?
  }

  // ---------- turns ----------
  function setButtons() {
    $('rollBtn').hidden = phase !== 'roll'; $('rollBtn').classList.toggle('go', phase === 'roll');
    const moving = phase === 'move';
    const finished = moving && T && T.played.length >= T.total;
    $('doneBtn').hidden = !moving; $('undoBtn').hidden = !moving;
    $('doneBtn').disabled = !finished || busy;
    $('doneBtn').classList.toggle('go', !!finished && !busy);
    $('undoBtn').disabled = !(moving && history.length && !busy);
    placeControls();
  }

  async function rollAnim(side, values) {
    if (side === 'me') { myDice = values; myRolling = true; } else { oppDice = values; oppRolling = true; oppUsed = 0; }
    placeControls();
    await sleep(520);
    if (side === 'me') myRolling = false; else oppRolling = false;
  }

  async function opening() {
    phase = 'opening'; setButtons(); myDice = []; oppDice = [];
    status(''); say('מי מתחיל? כל אחד מגלגל קוביה');
    await sleep(500);
    for (;;) {
      const a = roll(), b = roll();
      await Promise.all([rollAnim('me', [a]), rollAnim('ai', [b])]);
      if (a === b) { say('שוויון! עוד פעם'); await sleep(900); continue; }
      await sleep(700);
      myDice = []; oppDice = [];
      if (a > b) return startMyTurn(a, b, `${a} מול ${b}: אתה מתחיל`);
      status(''); say(`${b} מול ${a}, אני מתחיל`); await sleep(500);
      return aiTurn(b, a);
    }
  }

  function startMyTurn(d1, d2, note) {
    phase = 'move'; myDice = E.diceList(d1, d2); oppDice = [];
    T = E.turn(E.view(S, 'me'), d1, d2); history = []; drag = null;
    refreshMovable(); setButtons();
    if (d1 === d2 && Math.random() < 0.5) say(LINES.meDouble);
    if (T.total === 0) {
      status('אין מהלך חוקי עם הקוביות האלה'); say(LINES.meBlocked);
      busy = true; setButtons();
      return sleep(1600).then(() => { busy = false; endMyTurn(); });
    }
    const hint = T.total < T.dice.length ? `אפשר לשחק רק ${T.total} מהקוביות. ` : '';
    status((note ? note + '. ' : '') + hint + 'לחיצה על אבן מזיזה בקוביה הגבוהה, או גררו אותה');
  }

  async function myRoll() {
    if (phase !== 'roll') return;
    phase = 'rolling'; setButtons(); status('');
    const d1 = roll(), d2 = roll();
    await rollAnim('me', E.diceList(d1, d2));
    startMyTurn(d1, d2);
  }

  async function play(steps) {
    if (busy || !steps.length) return;
    busy = true; setButtons(); status('');
    history.push({ S: E.clone(S), played: T.played.slice() });
    const firstOff = S.off.me === 0;
    let hitOne = false;
    for (const s of steps) { hitOne = (await animateStep('me', s, 170)) || hitOne; T.played.push(s); }
    busy = false;
    refreshMovable(); setButtons();
    if (hitOne) say(LINES.meHit);
    if (firstOff && S.off.me > 0) say(LINES.meBearing);
    if (E.result(S)) return finish();
    if (T.played.length >= T.total) status('סיימת. ✓ לסיום התור, ↶ לביטול');
  }

  // Tap: the higher die this checker can use, else the lower one; nothing if neither.
  function tapMove(from) {
    const legal = E.legalSteps(E.view(S, 'me'), T).filter(s => s.from === from).sort((a, b) => b.die - a.die);
    if (legal.length) play([legal[0]]);
  }

  function undo() {
    if (busy || !history.length) return;
    const h = history.pop(); S = h.S; T.played = h.played;
    refreshMovable(); setButtons(); status('');
  }

  function endMyTurn() {
    if (busy || phase !== 'move') return;
    T = null; history = []; movable = new Set(); myDice = [];
    aiTurn();
  }

  async function aiTurn(o1, o2) {
    phase = 'ai'; setButtons(); status('');
    await sleep(450);
    let d1 = o1, d2 = o2;
    if (d1 == null) { d1 = roll(); d2 = roll(); await rollAnim('ai', E.diceList(d1, d2)); }
    else { oppDice = E.diceList(d1, d2); oppUsed = 0; }
    if ((d1 === 6 && d2 === 5) || (d1 === 5 && d2 === 6)) say(LINES.aiShesh);
    else if (d1 === d2) say(LINES.aiDouble);
    await sleep(450);
    const steps = AI.choose(S, d1, d2, 1);
    if (!steps.length) { say(LINES.aiBlocked); await sleep(1200); }
    let hitOne = false;
    for (const s of steps) { hitOne = (await animateStep('ai', s, 330)) || hitOne; oppUsed++; await sleep(90); }
    paintOff();
    if (hitOne) say(LINES.aiHit);
    if (E.result(S)) return finish();
    await sleep(250);
    phase = 'roll'; T = null; setButtons(); status('התור שלך');
  }

  function finish() {
    phase = 'over'; movable = new Set(); setButtons(); status('');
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
    S = E.start(); T = null; history = []; drag = null; myDice = []; oppDice = []; oppUsed = 0;
    paintOff(); say(LINES.hello);
    opening();
  }

  // ---------- touch ----------
  const asSource = h => (h === 'bar' ? 25 : typeof h === 'number' ? h : null);
  const asTarget = h => (h === 'off' ? 0 : typeof h === 'number' ? h : null);
  canvas.addEventListener('pointerdown', e => {
    if (phase !== 'move' || busy) return;
    const { x, y } = local(e), src = asSource(hit(x, y));
    if (src == null || !movable.has(src)) { drag = null; return; }
    drag = { from: src, sx: x, sy: y, x, y, moved: false, targets: E.targetsFrom(E.view(S, 'me'), T, src) };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const { x, y } = local(e);
    drag.x = x; drag.y = y;
    if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) > 10) drag.moved = true;
  });
  canvas.addEventListener('pointerup', e => {
    const d = drag; drag = null;
    if (!d || phase !== 'move' || busy) return;
    if (!d.moved) return tapMove(d.from);
    const { x, y } = local(e), to = asTarget(hit(x, y));
    const t = d.targets.find(tt => tt.to === to);
    if (t) play(t.steps);                       // dropped anywhere else: the checker goes back
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  $('rollBtn').addEventListener('click', myRoll);
  $('doneBtn').addEventListener('click', endMyTurn);
  $('undoBtn').addEventListener('click', undo);
  $('helpBtn').addEventListener('click', () => {
    $('card').innerHTML = `
      <h2 id="cardTitle">איך משחקים</h2>
      <ul>
        <li>לחיצה על אבן מזיזה אותה בקוביה הגבוהה. אם אי אפשר, בנמוכה. הלחיצה הבאה משתמשת בקוביה שנשארה.</li>
        <li>רוצים לבחור בעצמכם? גוררים את האבן, והמשולשים שאפשר להגיע אליהם נדלקים בצהוב.</li>
        <li>אתם מתחילים בפינה הימנית העליונה, זזים שמאלה, יורדים, ומתקדמים ימינה לבית שלכם (ימין למטה). מוציאים למגש מימין.</li>
        <li>אבן בודדה שנאכלת עולה על עמוד הספר באמצע, וחייבת להיכנס מחדש לפני כל מהלך אחר.</li>
        <li>מי שמוציא את כל ה-15 ראשון מנצח. אם היריב לא הוציא אף אבן, זה מארס: ניצחון כפול.</li>
        <li>↶ מחזיר מהלך עד שלוחצים ✓. הקוביות הוגנות, בלי טריקים.</li>
      </ul>
      <div class="row"><button class="cta" type="button" id="closeHelp">הבנתי</button></div>`;
    $('overlay').hidden = false;
    $('closeHelp').addEventListener('click', () => { $('overlay').hidden = true; });
  });

  new ResizeObserver(layout).observe($('tableBox'));
  addEventListener('resize', () => setTimeout(layout, 60));
  portrait.addEventListener?.('change', () => setTimeout(layout, 60));
  layout();
  requestAnimationFrame(loop);
  // for tests: board positions in screen coordinates, whichever way the page is turned
  window.__shesh = { get state() { return S; }, get phase() { return phase; }, get turn() { return T; },
    set: s => { S = s; }, startMyTurn, aiTurn, finish, get dice() { return { me: myDice, ai: oppDice }; },
    screen: (p, k = 0, n = 1) => { const c = p === 'bar' ? barXY('me', k) : p === 'off' ? { x: G.right + G.tray / 2, y: G.bottom - 20 } : checkerXY(p, k, n); return toScreen(c.x, c.y); },
    dieSpot: side => { const c = diceSpot(side); return toScreen(c.x, c.y); } };
  newGame();
})();
