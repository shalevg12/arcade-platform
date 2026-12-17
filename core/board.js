/* ArcadeBoard: the weekly leaderboard, shared by every game on the site.
 * Games call:
 *   ArcadeBoard.over({ game, score, hero, into })  after a round ends (into = element to put the small button in)
 *   ArcadeBoard.hide()                             when a new round starts
 *   ArcadeBoard.open(game)                         to browse the table (the portal does this)
 * Only a nickname is sent, never a name or phone. The address comes from core/analytics.js (data-endpoint). */
(function (root) {
  'use strict';
  if (root.ArcadeBoard) return;
  const doc = root.document;
  const me = doc.currentScript;
  const statsTag = doc.querySelector('script[data-endpoint]');
  const API = ((statsTag && statsTag.dataset.endpoint) || '').replace(/\/e\/?$/, '');
  const BRAND = (statsTag && statsTag.dataset.brand) || 'gabay';
  const FACES = me ? new URL('faces/', me.src).href : 'core/faces/';
  const GAMES = {
    flappy: { name: 'ציפור מספרה', unit: '' },
    runner: { name: 'טמפל מספרה', unit: '' },
    racing: { name: 'גבאי רייסינג', unit: ' מ׳' }
  };
  const NICK = 'arcade:nick', BIDKEY = 'arcade:bid';
  const store = {
    get(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  };
  function boardId() {
    let id = store.get(BIDKEY);
    if (!/^[a-f0-9]{24}$/.test(id || '')) {
      const b = new Uint8Array(12); (root.crypto || {}).getRandomValues ? root.crypto.getRandomValues(b) : b.forEach((_, i) => { b[i] = Math.random() * 256; });
      id = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); store.set(BIDKEY, id);
    }
    return id;
  }
  let declined = false, pill = null, sheet = null, pending = null;

  const css = `
.ab-pill{display:inline-flex;align-items:center;gap:6px;margin:10px auto 0;padding:9px 16px;border:3px solid #102944;border-radius:22px;background:#ffd23f;color:#102944;
  font:inherit;font-weight:700;font-size:16px;box-shadow:0 4px #102944;cursor:pointer}
.ab-pill.ab-fixed{position:fixed;z-index:9000;top:calc(10px + env(safe-area-inset-top));left:50%;translate:-50% 0;margin:0}
.ab-wrap{position:fixed;inset:0;z-index:9500;display:flex;align-items:flex-end;justify-content:center;background:#10294488;direction:rtl}
.ab-sheet{width:min(100%,460px);max-height:88svh;overflow:auto;padding:18px 18px calc(18px + env(safe-area-inset-bottom));border:4px solid #102944;border-bottom:0;
  border-radius:26px 26px 0 0;background:#fff8ea;color:#102944;font-family:Rubik,system-ui,sans-serif;animation:ab-up .28s cubic-bezier(.2,.8,.3,1)}
@keyframes ab-up{from{translate:0 40%}}
@media (prefers-reduced-motion:reduce){.ab-sheet{animation:none}}
.ab-sheet h2{margin:0;font:400 26px/1.1 'Secular One',Rubik,sans-serif}
.ab-head{display:flex;justify-content:space-between;align-items:center;gap:10px}
.ab-x{width:40px;height:40px;border:3px solid #102944;border-radius:50%;background:#fff;font-size:20px;cursor:pointer;color:#102944}
.ab-tabs{display:flex;gap:6px;margin:12px 0 4px}
.ab-tabs button{flex:1;padding:8px 4px;border:2px solid #102944;border-radius:14px;background:#fff;font:inherit;font-size:14px;color:#102944;cursor:pointer}
.ab-tabs [aria-selected=true]{background:#102944;color:#fff}
.ab-sub{margin:6px 0 12px;font-size:15px}
.ab-you{display:flex;align-items:baseline;gap:8px;margin:10px 0;font-size:17px}.ab-you b{font:400 34px/1 'Secular One',Rubik,sans-serif}
.ab-form{display:grid;gap:8px}
.ab-form label{font-weight:700}
.ab-form input{padding:12px 14px;border:3px solid #102944;border-radius:14px;font:inherit;font-size:18px;background:#fff;color:#102944}
.ab-note{margin:0;font-size:13px;opacity:.75}
.ab-go{padding:13px;border:3px solid #102944;border-radius:18px;background:#ffd23f;color:#102944;font:400 21px 'Secular One',Rubik,sans-serif;box-shadow:0 4px #102944;cursor:pointer}
.ab-go:disabled{opacity:.6}
.ab-link{border:0;background:none;color:#102944;text-decoration:underline;font:inherit;font-size:14px;cursor:pointer;padding:6px}
.ab-err{margin:0;color:#c62828;font-weight:700;font-size:14px}
.ab-list{list-style:none;margin:8px 0;padding:0;display:grid;gap:6px}
.ab-list li{display:grid;grid-template-columns:28px 36px 1fr auto;align-items:center;gap:8px;padding:6px 10px;border:2px solid #10294433;border-radius:14px;background:#fff}
.ab-list li.ab-me{border-color:#102944;background:#fff1b8;font-weight:700}
.ab-list .ab-n{font:400 18px 'Secular One',Rubik,sans-serif;text-align:center}
.ab-list li:nth-child(1) .ab-n{font-size:22px}
.ab-list img{width:36px;height:36px;border-radius:50%;object-fit:cover;object-position:50% 18%;border:2px solid #102944}
.ab-list .ab-s{font:400 18px 'Secular One',Rubik,sans-serif;direction:ltr}
.ab-empty{padding:18px;text-align:center;border:2px dashed #10294466;border-radius:14px}
.ab-foot{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-top:8px;font-size:13px}
`;
  function addStyle() { if (doc.getElementById('ab-style')) return; const s = doc.createElement('style'); s.id = 'ab-style'; s.textContent = css; doc.head.appendChild(s); }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (game, n) => Number(n).toLocaleString('he-IL') + GAMES[game].unit;

  async function call(path, body) {
    const res = await fetch(API + path, body ? { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'text/plain' } } : { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error('board'), { status: res.status, data });
    return data;
  }
  const submit = (game, score, hero) => call('/s', { brand: BRAND, game, bid: boardId(), nick: store.get(NICK), hero, score });
  const fetchTop = game => call('/top?brand=' + encodeURIComponent(BRAND) + '&game=' + game + '&bid=' + boardId());

  // Commercials sit on top after some rounds; wait for them so the two never fight.
  function afterAds(fn) {
    const busy = () => doc.querySelector('.bc-ad-cover,.bc-ad-gift');
    if (!busy()) return fn();
    const mo = new MutationObserver(() => { if (!busy()) { mo.disconnect(); fn(); } });
    mo.observe(doc.body, { childList: true, subtree: true });
  }

  function showPill(text, into, onClick) {
    hidePill(); addStyle();
    pill = doc.createElement('button'); pill.type = 'button'; pill.className = 'ab-pill'; pill.textContent = text;
    pill.addEventListener('click', onClick);
    if (into && into.isConnected) into.appendChild(pill); else { pill.classList.add('ab-fixed'); doc.body.appendChild(pill); }
  }
  function hidePill() { if (pill) pill.remove(); pill = null; }

  function close() { if (sheet) sheet.remove(); sheet = null; doc.removeEventListener('keydown', onKey); if (pending?.back) pending.back.focus?.({ preventScroll: true }); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function openSheet() {
    close(); addStyle();
    const back = doc.activeElement;
    sheet = doc.createElement('div'); sheet.className = 'ab-wrap';
    sheet.innerHTML = '<div class="ab-sheet" role="dialog" aria-modal="true" aria-labelledby="ab-title"></div>';
    sheet.addEventListener('click', e => { if (e.target === sheet) close(); });
    doc.body.appendChild(sheet); doc.addEventListener('keydown', onKey);
    if (pending) pending.back = back;
    return sheet.firstChild;
  }
  const head = title => `<div class="ab-head"><h2 id="ab-title">${title}</h2><button class="ab-x" type="button" aria-label="סגירה" data-ab="close">✕</button></div>`;

  function rows(game, data, rank) {
    if (!data.top || !data.top.length) return '<div class="ab-empty">עוד אין אף אחד בטבלה השבוע.<br>התוצאה הראשונה תהיה במקום הראשון!</div>';
    const medal = ['🥇', '🥈', '🥉'];
    let html = '<ol class="ab-list">' + data.top.map((r, i) => `<li class="${r.me ? 'ab-me' : ''}"><span class="ab-n">${medal[i] || i + 1}</span>
      <img src="${FACES}${r.hero === 'koko' ? 'koko' : 'avi'}.webp" alt="${r.hero === 'koko' ? 'קוקו' : 'אבי'}"><span>${esc(r.nick)}${r.me ? ' (את/ה)' : ''}</span><span class="ab-s">${fmt(game, r.score)}</span></li>`).join('') + '</ol>';
    if (rank && rank > data.top.length) html += `<p class="ab-sub">את/ה במקום <b>${rank}</b> השבוע. עוד קצת וזה בטבלה!</p>`;
    return html;
  }

  function wire(panel, actions) {
    panel.addEventListener('click', e => { const b = e.target.closest('[data-ab]'); if (!b) return; const a = b.dataset.ab; if (a === 'close') close(); else actions[a]?.(b); });
  }

  // After a round: ask for a nickname once, then publish and show where you stand.
  function form(game, score, hero, error) {
    const panel = openSheet();
    panel.innerHTML = head('🏆 הטבלה השבועית') + `
      <div class="ab-you">${esc(GAMES[game].name)}: <b>${fmt(game, score)}</b></div>
      <form class="ab-form" novalidate>
        <label for="ab-nick">כינוי לטבלה</label>
        <input id="ab-nick" maxlength="14" autocomplete="nickname" enterkeyhint="send" placeholder="למשל: דני מהשכונה" value="${esc(store.get(NICK) || '')}">
        <p class="ab-note">רק כינוי, בלי שם מלא ובלי טלפון. הטבלה מתאפסת כל יום ראשון.</p>
        ${error ? `<p class="ab-err" role="alert">${error}</p>` : ''}
        <button class="ab-go" type="submit">לפרסם בטבלה</button>
        <button class="ab-link" type="button" data-ab="skip">לא עכשיו</button>
      </form>`;
    wire(panel, { skip() { declined = true; close(); showPill('🏆 לפרסם בטבלה השבועית', pending?.into, () => form(game, score, hero)); } });
    const f = panel.querySelector('form'), input = panel.querySelector('input');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const nick = input.value.replace(/\s+/g, ' ').trim();
      if (nick.length < 2) { input.focus(); return form(game, score, hero, 'צריך כינוי של לפחות 2 אותיות'); }
      store.set(NICK, nick); f.querySelector('.ab-go').disabled = true; f.querySelector('.ab-go').textContent = 'מפרסמים…';
      publish(game, score, hero, true);
    });
    setTimeout(() => input.focus({ preventScroll: true }), 50);
  }

  async function publish(game, score, hero, show) {
    try {
      const r = await submit(game, score, hero);
      if (show || r.improved) result(game, r);
      else showPill(`🏆 מקום ${r.rank} בטבלה השבועית`, pending?.into, () => result(game, r));
    } catch (e) {
      if (e.status === 400) { store.set(NICK, ''); return form(game, score, hero, 'הכינוי הזה לא יעלה לטבלה. נסו אותיות ומספרים, בלי מילים גסות.'); }
      if (show) { const panel = openSheet(); panel.innerHTML = head('🏆 הטבלה השבועית') + '<p class="ab-sub">אין חיבור לטבלה כרגע. השיא שלך נשמר בטלפון, ננסה בסיבוב הבא.</p>'; wire(panel, {}); }
    }
  }

  function result(game, r) {
    const panel = openSheet();
    const title = r.rank === 1 ? '👑 את/ה אלוף השבוע!' : r.improved ? '🏆 שיא שבועי חדש!' : '🏆 הטבלה השבועית';
    panel.innerHTML = head(title) + `<p class="ab-sub">${esc(GAMES[game].name)} · השיא שלך השבוע: <b>${fmt(game, r.best)}</b>, מקום <b>${r.rank}</b> מתוך ${r.players}</p>`
      + rows(game, r, r.rank) + `<div class="ab-foot"><span>מתאפסת כל יום ראשון</span><button class="ab-link" type="button" data-ab="rename">להחליף כינוי (${esc(store.get(NICK) || '')})</button></div>`;
    wire(panel, { rename() { store.set(NICK, ''); form(game, r.best, pending?.hero || 'avi'); } });
  }

  // Browse every game's table (from the portal).
  async function open(game) {
    if (!API) return;
    pending = null;
    game = GAMES[game] ? game : 'flappy';
    const panel = openSheet();
    const tabs = Object.entries(GAMES).map(([k, v]) => `<button type="button" role="tab" data-ab="tab" data-game="${k}" aria-selected="${k === game}">${v.name}</button>`).join('');
    panel.innerHTML = head('🏆 הטבלה השבועית') + `<div class="ab-tabs" role="tablist">${tabs}</div><div class="ab-body"><p class="ab-sub">טוען…</p></div>
      <div class="ab-foot"><span>מתאפסת כל יום ראשון</span>${store.get(NICK) ? `<span>הכינוי שלך: ${esc(store.get(NICK))}</span>` : '<span>מסיימים משחק ומוסיפים כינוי</span>'}</div>`;
    const body = panel.querySelector('.ab-body');
    async function load(g) {
      panel.querySelectorAll('[data-game]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.game === g)));
      body.innerHTML = '<p class="ab-sub">טוען…</p>';
      try { const d = await fetchTop(g); if (sheet) body.innerHTML = rows(g, d); }
      catch (e) { body.innerHTML = '<p class="ab-sub">אין חיבור לטבלה כרגע. נסו שוב עוד רגע.</p>'; }
    }
    wire(panel, { tab: b => load(b.dataset.game) });
    load(game);
  }

  function over(o) {
    if (!API || !o || !GAMES[o.game] || !(o.score >= 1)) return;
    pending = { ...o };
    afterAds(() => {
      if (pending?.game !== o.game) return;
      if (store.get(NICK)) publish(o.game, Math.round(o.score), o.hero, false);
      else if (!declined) form(o.game, Math.round(o.score), o.hero);
      else showPill('🏆 לפרסם בטבלה השבועית', o.into, () => form(o.game, Math.round(o.score), o.hero));
    });
  }
  function hide() { pending = null; hidePill(); close(); }

  root.ArcadeBoard = Object.freeze({ over, hide, open, enabled: !!API, games: GAMES });
})(window);
