// Mate puzzles on a 4x4 board. You play white; the other barber defends black and bets you can't find the mate.
// Screens: a level map (with a "continue where you stopped" card) and one puzzle at a time, solved in a bottom sheet.
// Progress lives in localStorage under arcade:chess, so a customer called to the chair finds the game where it was.
(function () {
  'use strict';
  const E = window.MiniChess, PC = window.ChessPieces;
  const $ = id => document.getElementById(id);
  const KEY = 'arcade:chess';
  const hero = window.ArcadeHero?.get('avi') === 'koko' ? 'koko' : 'avi';
  const rival = hero === 'avi' ? 'koko' : 'avi';           // the other barber is the challenger
  const NAME = { avi: 'אבי', koko: 'קוקו' };
  const BLACK = rival === 'avi' ? 'avi' : 'dark';
  const GOAL = { 1: 'מט במהלך אחד', 2: 'מט ב-2', 3: 'מט ב-3' };
  const SECTIONS = [[1, 'מט במהלך אחד', 'להתחמם'], [2, 'מט בשני מהלכים', 'כאן מתחיל הכיף'], [3, 'מט בשלושה מהלכים', 'רק לאמיצים']];
  const pick = (list, i) => list[((i % list.length) + list.length) % list.length];
  const track = (type, extra) => { try { window.ArcadeStats?.track(type, extra); } catch (e) { /* never break the game */ } };

  const LINES = {
    bet: g => [`מתערב שלא תמצאו פה ${g}`, `${g}? אין סיכוי. מתערב איתכם`, `שמתי על זה כסף: אין פה ${g} בשבילכם`],
    reply: ['ברחתי. מה עכשיו?', 'זה כל מה שיש לכם?', 'לא נותן לכם את זה בקלות', 'עוד לא גמרנו'],
    wrong: ['חחח, מכאן כבר אין מט. ↶ ביטול ונסו שוב', 'יפה, רק שזה לא מט. ↶ ביטול', 'ראיתי את זה בא. ↶ ביטול ונסו שוב'],
    stale: ['פט! נשארתי בלי מהלכים, זה תיקו. ↶ ביטול'],
    locked: ['קודם ↶ ביטול, אחר כך נדבר'],
    hint1: ['רמז? טוב. תזיזו את הכלי הזה'],
    hint2: ['לשם. אבל לא שמעתם את זה ממני'],
    win: ['טוב, ניצחתם. הפעם.', 'איך ראיתם את זה?!', 'בסדר, בסדר. עוד אחת?', 'מזל. פשוט מזל.']
  };

  /* ---------- saved progress ---------- */
  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1 && d.stars && typeof d.stars === 'object') return d; } catch (e) { /* fresh start */ }
    return { v: 1, stars: {}, cur: null };
  }
  const save = load();
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode: play on without saving */ } };

  let SET = [];
  const byId = id => SET.find(p => p.id === id);
  const solved = id => (save.stars[id] || 0) > 0;
  const unlocked = id => id === SET[0]?.id || solved(id) || solved(id - 1);

  /* ---------- faces ---------- */
  document.querySelectorAll('[data-face]').forEach(img => { img.src = `../core/faces/${rival}.webp`; img.alt = NAME[rival]; });
  function say(el, text) { el.textContent = text; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }

  /* ---------- level map ---------- */
  function renderMap() {
    const total = Object.values(save.stars).reduce((a, b) => a + b, 0), count = Object.keys(save.stars).filter(k => save.stars[k] > 0).length;
    $('starTotal').textContent = `★ ${total}`;
    $('starTotal').setAttribute('aria-label', `${total} כוכבים מתוך ${SET.length * 3}`);
    say($('mapBubble'), count === 0 ? `${SET.length} חידות מט. מתערב שלא תגיעו לסוף` :
      count < SET.length ? `כבר ${count} מתוך ${SET.length}. עדיין מתערב שלא תגיעו לסוף` : 'פתרתם את כולן. אני בהלם.');
    const cur = save.cur && byId(save.cur.id);
    $('resume').hidden = !cur;
    if (cur) $('resumeTitle').textContent = `שלב ${cur.id} · ${GOAL[cur.n]}`;
    const next = SET.find(p => !solved(p.id) && unlocked(p.id));
    $('levels').innerHTML = SECTIONS.map(([n, title, note]) => {
      const list = SET.filter(p => p.n === n);
      if (!list.length) return '';
      return `<section class="sec"><h2>${title}<small>${note} · <span dir="ltr">${list[0].id}–${list[list.length - 1].id}</span></small></h2><div class="grid">` + list.map(p => {
        const s = save.stars[p.id] || 0, open = unlocked(p.id);
        const cls = !open ? 'locked' : s ? 'done' : p === next ? 'next' : '';
        const label = open ? `שלב ${p.id}${s ? `, ${s} כוכבים` : ''}` : `שלב ${p.id}, נעול`;
        return `<button class="lvl ${cls}" type="button" data-level="${p.id}" aria-label="${label}"${open ? '' : ' aria-disabled="true"'}>` +
          (open ? `<b>${p.id}</b><small>${'<i>★</i>'.repeat(s)}${'★'.repeat(3 - s)}</small>` : '<b>🔒</b>') + '</button>';
      }).join('') + '</div></section>';
    }).join('');
  }
  $('levels').addEventListener('click', e => {
    const b = e.target.closest('[data-level]');
    if (!b) return;
    const id = +b.dataset.level;
    if (!unlocked(id)) { say($('mapBubble'), `שלב ${id}? קודם תפתרו את ${id - 1}`); return; }
    go(id);
  });
  $('resume').addEventListener('click', () => save.cur && go(save.cur.id));

  /* ---------- routing: #l17 is a puzzle, no hash is the map, so the phone's back gesture returns to the map ---------- */
  function go(id) { if (location.hash === '#l' + id) route(); else location.hash = 'l' + id; }
  function toMap() { history.replaceState(null, '', location.pathname + location.search); route(); }
  function route() {
    const id = +(location.hash.match(/^#l(\d+)$/) || [])[1];
    closeSheet();
    if (id && byId(id) && unlocked(id)) { start(id); show('play'); }
    else { renderMap(); show('map'); }
  }
  function show(v) { $('map').hidden = v !== 'map'; $('play').hidden = v !== 'play'; scrollTo(0, 0); }
  addEventListener('hashchange', route);
  $('toMap').addEventListener('click', toMap);
  $('mapBtn').addEventListener('click', toMap);

  /* ---------- one puzzle ---------- */
  let P = null;          // { id, n, line: [move texts, player and barber alternating], mistakes, hinted, dead }
  let puz = null, pos = null, sel = null, busy = false, hint = 0, timer = 0;
  const cache = new Map();
  const made = () => Math.ceil(P.line.length / 2);     // player moves played so far
  const left = () => puz.n - made();                     // moves the player still has for the mate

  function start(id) {
    clearTimeout(timer); busy = false; sel = null; hint = 0; cache.clear();
    puz = byId(id);
    const resume = save.cur && save.cur.id === id;
    P = resume ? save.cur : { id, n: puz.n, line: [], mistakes: 0, hinted: false, dead: false };
    save.cur = P; store();
    pos = replay(P.line);
    $('playTitle').textContent = `שלב ${id}`;
    $('playGoal').textContent = GOAL[puz.n];
    say($('bubble'), P.dead ? pick(LINES.wrong, id) : P.line.length ? pick(LINES.reply, P.line.length) : pick(LINES.bet(GOAL[puz.n]), id));
    buildBoard(); paint();
    if (!resume) track('game_start', { spot: 'l' + id });
  }
  function replay(line) { let p = E.parse(puz.fen); for (const t of line) p = E.play(p, E.parseMove(t)); return p; }

  /* board: squares are buttons; the pieces stand in their own layer and lean into the square behind them */
  const board = $('board');
  let squares = [], pieces = [];
  const rowOf = s => 3 - (s >> 2), fileOf = s => s & 3;
  function buildBoard() {
    board.innerHTML = ''; squares = [];
    for (let row = 0; row < 4; row++) for (let file = 0; file < 4; file++) {
      const s = (3 - row) * 4 + file, b = document.createElement('button');
      b.type = 'button'; b.className = `sq r${row} f${file}${(file + 3 - row) % 2 === 0 ? ' dk' : ''}`;
      b.style.left = file * 25 + '%'; b.style.top = row * 25 + '%';
      b.addEventListener('click', () => tap(s));
      board.appendChild(b); squares[s] = b;
    }
    pieces = [];
    pos.b.forEach((k, s) => k && addPiece(k, s));
  }
  function addPiece(k, s) {
    const el = document.createElement('img');
    el.className = 'pc'; el.alt = ''; el.draggable = false;
    const pc = { k, s, el }; setPiece(pc, k, s);
    board.appendChild(el); pieces.push(pc);
  }
  function setPiece(pc, k, s) {
    if (pc.k !== k || !pc.el.src) pc.el.src = PC.url(k, k === k.toUpperCase() ? 'light' : BLACK);
    pc.k = k; pc.s = s;
    pc.el.style.left = fileOf(s) * 25 + 0.75 + '%';
    pc.el.style.top = rowOf(s) * 25 - 8.2 + '%';
    pc.el.style.zIndex = 10 + rowOf(s);
  }
  function movePieces(m, after) {
    const victim = pieces.find(p => p.s === m.to), mover = pieces.find(p => p.s === m.from);
    if (victim) { victim.el.classList.add('gone'); pieces = pieces.filter(p => p !== victim); setTimeout(() => victim.el.remove(), 260); }
    if (mover) setPiece(mover, after.b[m.to], m.to);
  }

  function paint() {
    const last = P.line.length ? E.parseMove(P.line[P.line.length - 1]) : null;
    const targets = sel == null ? [] : E.moves(pos).filter(m => m.from === sel);
    const hm = hint && !P.dead && pos.turn === 'w' ? E.winningMoves(pos, left(), cache)[0] : null;
    const checked = E.inCheck(pos) ? pos.b.indexOf(pos.turn === 'w' ? 'K' : 'k') : -1;
    squares.forEach((b, s) => {
      b.classList.toggle('last', !!last && (s === last.from || s === last.to));
      b.classList.toggle('sel', s === sel);
      b.classList.toggle('to', targets.some(m => m.to === s));
      b.classList.toggle('take', targets.some(m => m.to === s) && !!pos.b[s]);
      b.classList.toggle('check', s === checked);
      b.classList.toggle('hint', !!hm && (s === hm.from || (hint > 1 && s === hm.to)));
      b.classList.toggle('pulse', !!hm && s === (hint > 1 ? hm.to : hm.from));
      const k = pos.b[s];
      b.setAttribute('aria-label', E.name(s) + (k ? ' ' + (k === k.toUpperCase() ? 'לבן ' : 'שחור ') + PIECE[k.toUpperCase()] : ''));
    });
    pieces.forEach(p => p.el.classList.toggle('up', p.s === sel));
    const st = E.status(pos);
    $('turn').innerHTML = st === 'checkmate' ? 'מט! ✓' : st === 'stalemate' ? 'פט: תיקו, לא מט' : pos.turn === 'w' ? `<i></i>תורכם (לבן) · מהלך ${Math.min(made() + 1, puz.n)} מתוך ${puz.n}` : `${NAME[rival]} חושב…`;
    $('undoBtn').disabled = !P.line.length || busy;
    $('undoBtn').classList.toggle('go', P.dead && !busy);
    $('resetBtn').disabled = !P.line.length || busy;
    $('hintBtn').disabled = busy || P.dead || hint >= 2;
  }
  const PIECE = { K: 'מלך', Q: 'מלכה', R: 'צריח', B: 'רץ', N: 'פרש', P: 'רגלי' };

  function tap(s) {
    if (busy) return;
    if (P.dead) { shake(); say($('bubble'), LINES.locked[0]); return; }
    if (pos.turn !== 'w') return;
    const k = pos.b[s];
    if (k && k === k.toUpperCase()) { sel = sel === s ? null : s; hidePromo(); paint(); return; }
    if (sel == null) return;
    const options = E.moves(pos).filter(m => m.from === sel && m.to === s);
    if (!options.length) { sel = null; paint(); return; }
    if (options.length > 1) showPromo(options); else playerMove(options[0]);
  }
  function shake() { board.classList.remove('shake'); void board.offsetWidth; board.classList.add('shake'); }

  function showPromo(options) {
    const box = $('promo');
    box.innerHTML = options.map(m => `<button type="button" data-p="${m.promo}" aria-label="${PIECE[m.promo.toUpperCase()]}"><img src="${PC.url(m.promo, 'light')}" alt=""></button>`).join('');
    box.onclick = e => { const b = e.target.closest('[data-p]'); if (b) { hidePromo(); playerMove(options.find(m => m.promo === b.dataset.p)); } };
    box.hidden = false;
  }
  function hidePromo() { $('promo').hidden = true; }

  function playerMove(m) {
    const winning = E.winningMoves(pos, left(), cache).some(w => E.sameMove(w, m));
    const after = E.play(pos, m);
    movePieces(m, after); pos = after; sel = null; hint = 0;
    P.line.push(E.moveText(m));
    const st = E.status(pos);
    if (st === 'checkmate') { store(); paint(); return win(); }
    if (!winning) { P.mistakes++; P.dead = true; }
    store();
    if (st === 'stalemate') { busy = false; paint(); shake(); say($('bubble'), LINES.stale[0]); return; }
    busy = true; paint();
    timer = setTimeout(() => {
      const r = E.bestDefence(pos, 3, cache), next = E.play(pos, r);
      movePieces(r, next); pos = next;
      P.line.push(E.moveText(r)); store();
      busy = false; paint();
      say($('bubble'), P.dead ? pick(LINES.wrong, P.mistakes) : pick(LINES.reply, P.line.length + P.id));
    }, 650);
  }

  function undo() {
    if (busy || !P.line.length) return;
    P.line.splice(P.line.length % 2 ? -1 : -2);      // the player's last move and the barber's answer to it
    P.dead = false; sel = null; hint = 0; hidePromo();
    pos = replay(P.line); store(); buildBoard(); paint();
    say($('bubble'), P.line.length ? 'חזרנו אחורה. נו?' : pick(LINES.bet(GOAL[puz.n]), P.id));
  }
  function reset() {
    if (busy || !P.line.length) return;
    P.line = []; P.dead = false; sel = null; hint = 0; hidePromo();
    pos = replay(P.line); store(); buildBoard(); paint();
    say($('bubble'), pick(LINES.bet(GOAL[puz.n]), P.id + 1));
  }
  function giveHint() {
    if (busy || P.dead || hint >= 2 || pos.turn !== 'w') return;
    hint++; P.hinted = true; store(); sel = null; paint();
    say($('bubble'), hint === 1 ? LINES.hint1[0] : LINES.hint2[0]);
  }
  $('undoBtn').addEventListener('click', undo);
  $('resetBtn').addEventListener('click', reset);
  $('hintBtn').addEventListener('click', giveHint);

  /* ---------- solved ---------- */
  function win() {
    const stars = Math.max(1, 3 - (P.hinted ? 1 : 0) - (P.mistakes ? 1 : 0));
    const id = P.id;
    save.stars[id] = Math.max(save.stars[id] || 0, stars);
    save.cur = null; store();
    track('level_done', { spot: 'l' + id });
    track('game_over', { spot: 'l' + id });
    busy = true; paint();
    say($('bubble'), pick(LINES.win, id));
    const next = SET.find(p => p.id === id + 1);
    $('winTitle').textContent = `שלב ${id} נפתר!`;
    $('winStars').innerHTML = '<i>★</i>'.repeat(stars) + '★'.repeat(3 - stars);
    $('winStars').setAttribute('aria-label', `${stars} כוכבים מתוך 3`);
    $('winLine').textContent = stars === 3 ? `${NAME[rival]} הפסיד בהתערבות. בלי רמזים ובלי טעויות.` :
      `${NAME[rival]} הפסיד בהתערבות.` + (P.hinted ? ' בלי רמז זה שווה עוד כוכב.' : ' בלי טעויות זה שווה עוד כוכב.');
    $('nextBtn').hidden = !next;
    $('nextBtn').onclick = () => next && go(next.id);
    timer = setTimeout(() => { $('shade').hidden = false; (next ? $('nextBtn') : $('mapBtn')).focus(); }, 700);
  }
  function closeSheet() { clearTimeout(timer); $('shade').hidden = true; }

  /* ---------- start ---------- */
  fetch('assets/puzzles.json').then(r => r.json()).then(d => {
    SET = d.puzzles;
    if (save.cur && !byId(save.cur.id)) save.cur = null;
    route();
  }).catch(() => { say($('mapBubble'), 'החידות לא נטענו. נסו לרענן את הדף.'); });
})();
