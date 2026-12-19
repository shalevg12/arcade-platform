// Arcade stats collector for Cloudflare Workers + D1 (free tier is enough to start).
// POST /e       { events: [...] }  -> stores events (text/plain body, so no CORS preflight)
// GET  /report?token=...&days=14   -> aggregated numbers per brand / game / day
// POST /s       { brand, game, bid, nick, hero, score }  -> keeps the week's best per phone, returns rank + table
// GET  /top?brand=&game=&bid=   -> this week's top 10 (bid only marks your own row)
// GET  /hide?token=...&id=N     -> owner hides a rude nickname (id comes from /top)
// Never stores IP addresses or any personal data.

const TYPES = new Set(['visit', 'game_start', 'game_over', 'ad_view', 'ad_skip', 'ad_end', 'remove_ads_click', 'session_end', 'level_done']);
const SLUG = /^[a-z0-9_-]{1,40}$/i;
const ID = /^[a-f0-9]{8,64}$/;
const MAX_EVENTS = 10;

const cors = (env, request) => {
  const origin = request.headers.get('origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'origin' } : { vary: 'origin' };
};

export function clean(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { type, brand, game, did, sid } = raw;
  if (!TYPES.has(type) || !SLUG.test(brand || '') || !SLUG.test(game || '') || !ID.test(did || '') || !ID.test(sid || '')) return null;
  const ms = Number.isFinite(raw.ms) ? Math.max(0, Math.min(Math.round(raw.ms), 86400000)) : null;
  const spot = typeof raw.spot === 'string' && SLUG.test(raw.spot) ? raw.spot : null;
  return { type, brand: brand.toLowerCase(), game: game.toLowerCase(), did, sid, ms, spot };
}

function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export const REPORT_SQL = `
SELECT brand, game, date(ts, 'unixepoch') AS day,
  COUNT(DISTINCT CASE WHEN type = 'visit' THEN sid END)      AS sessions,
  COUNT(DISTINCT did)                                         AS players,
  SUM(type = 'game_start')                                    AS plays_started,
  SUM(type = 'game_over')                                     AS plays_finished,
  SUM(type = 'ad_view')                                       AS ad_views,
  SUM(type = 'ad_skip')                                       AS ad_skips,
  SUM(type = 'remove_ads_click')                              AS remove_ads_clicks
FROM events WHERE ts >= ?1 GROUP BY brand, game, day ORDER BY day DESC, brand, game`;

// Average session length: take the longest session_end per session (the page can report several times).
export const SESSION_SQL = `
SELECT brand, game, ROUND(AVG(m) / 1000.0) AS avg_session_seconds, COUNT(*) AS sessions_with_time FROM (
  SELECT brand, game, sid, MAX(ms) AS m FROM events WHERE type = 'session_end' AND ts >= ?1 GROUP BY brand, game, sid
) GROUP BY brand, game`;

// How far players get in level-based games (chess): distinct players who solved each level, spot = level id (l1, l2, ...).
export const LEVEL_SQL = `
SELECT brand, game, spot, COUNT(DISTINCT did) AS players, COUNT(*) AS solves
FROM events WHERE type = 'level_done' AND spot IS NOT NULL AND ts >= ?1 GROUP BY brand, game, spot`;

// ---------- weekly leaderboard ----------
// Highest plausible score per game, so a forged request can't put a silly number on top.
// battle and backgammon count the week's wins on that phone (backgammon: 1 a win, 2 for mars).
export const BOARDS = { flappy: 999, runner: 200000, racing: 50000, battle: 500, backgammon: 1000 };
const BID = /^[a-f0-9]{16,64}$/;
const HEROES = new Set(['avi', 'koko']);
// Words that never go on a screen in a barbershop. Short list on purpose; the owner can hide anything else.
const RUDE = ['זין', 'כוס', 'זונה', 'שרמוט', 'מניאק', 'קוקסינל', 'הומו', 'fuck', 'shit', 'dick', 'cunt', 'bitch', 'porn', 'sex', 'nazi', 'hitler'];

export function cleanNick(raw) {
  if (typeof raw !== 'string') return null;
  const nick = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  // Hebrew or Latin letters, digits, space and a few marks. No links, no phone numbers.
  if (!/^[\u0590-\u05FFa-zA-Z0-9 ._'"-]{2,14}$/.test(nick)) return null;
  if (/\d{5,}/.test(nick)) return null;
  const flat = nick.toLowerCase().replace(/[^\u0590-\u05FFa-z]/g, '');
  if (RUDE.some(w => flat.includes(w))) return null;
  return nick;
}

export function cleanScore(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { brand, game, bid, hero } = raw;
  if (!SLUG.test(brand || '') || !(game in BOARDS) || !BID.test(bid || '') || !HEROES.has(hero)) return null;
  const nick = cleanNick(raw.nick);
  const score = Math.round(Number(raw.score));
  if (!nick || !Number.isFinite(score) || score < 1 || score > BOARDS[game]) return null;
  return { brand: brand.toLowerCase(), game, bid, hero, nick, score };
}

// The week starts on Sunday 00:00 Israel time.
export function weekOf(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
    .formatToParts(date).map(p => [p.type, p.value]));
  const back = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day - back));
  return d.toISOString().slice(0, 10);
}

export const UPSERT_SQL = `
INSERT INTO scores (week, brand, game, bid, nick, hero, score, ts) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
ON CONFLICT (week, brand, game, bid) DO UPDATE SET
  nick = excluded.nick,
  hero = CASE WHEN excluded.score > scores.score THEN excluded.hero ELSE scores.hero END,
  ts   = CASE WHEN excluded.score > scores.score THEN excluded.ts ELSE scores.ts END,
  score = MAX(scores.score, excluded.score)
RETURNING score`;
export const TOP_SQL = `
SELECT id, nick, hero, score, bid = ?4 AS me FROM scores
WHERE week = ?1 AND brand = ?2 AND game = ?3 AND hidden = 0 ORDER BY score DESC, ts ASC LIMIT 10`;
export const RANK_SQL = `
SELECT COUNT(*) + 1 AS rank, (SELECT COUNT(*) FROM scores WHERE week = ?1 AND brand = ?2 AND game = ?3 AND hidden = 0) AS players
FROM scores WHERE week = ?1 AND brand = ?2 AND game = ?3 AND hidden = 0 AND score > ?4`;

// The player just above you: the next person to overtake.
export const ABOVE_SQL = `
SELECT nick, score FROM scores WHERE week = ?1 AND brand = ?2 AND game = ?3 AND hidden = 0 AND score > ?4
ORDER BY score ASC, ts DESC LIMIT 1`;

async function board(env, brand, game, bid) {
  const week = weekOf();
  const top = await env.DB.prepare(TOP_SQL).bind(week, brand, game, bid || '').all();
  return { week, top: top.results.map(r => ({ id: r.id, nick: r.nick, hero: r.hero, score: r.score, me: !!r.me })) };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = cors(env, request);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' } });

    if (request.method === 'POST' && url.pathname === '/e') {
      let body;
      try { body = JSON.parse(await request.text()); } catch { return new Response('bad json', { status: 400, headers }); }
      const events = (Array.isArray(body?.events) ? body.events : []).slice(0, MAX_EVENTS).map(clean).filter(Boolean);
      if (!events.length) return new Response('no valid events', { status: 400, headers });
      const now = Math.floor(Date.now() / 1000);
      const stmt = env.DB.prepare('INSERT INTO events (ts, brand, game, type, did, sid, ms, spot) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)');
      await env.DB.batch(events.map(e => stmt.bind(now, e.brand, e.game, e.type, e.did, e.sid, e.ms, e.spot)));
      return new Response(null, { status: 204, headers });
    }

    if (request.method === 'POST' && url.pathname === '/s') {
      let body;
      try { body = JSON.parse(await request.text()); } catch { return new Response('bad json', { status: 400, headers }); }
      const s = cleanScore(body);
      if (!s) return Response.json({ error: 'invalid' }, { status: 400, headers });
      const week = weekOf();
      const row = await env.DB.prepare(UPSERT_SQL).bind(week, s.brand, s.game, s.bid, s.nick, s.hero, s.score, Math.floor(Date.now() / 1000)).first();
      const best = row?.score ?? s.score;
      const [rank, above] = await Promise.all([
        env.DB.prepare(RANK_SQL).bind(week, s.brand, s.game, best).first(),
        env.DB.prepare(ABOVE_SQL).bind(week, s.brand, s.game, best).first()
      ]);
      return Response.json({ best, improved: best === s.score, rank: rank?.rank ?? null, players: rank?.players ?? null,
        above: above ? { nick: above.nick, score: above.score } : null, ...(await board(env, s.brand, s.game, s.bid)) }, { headers });
    }

    if (request.method === 'GET' && url.pathname === '/top') {
      const brand = (url.searchParams.get('brand') || '').toLowerCase(), game = url.searchParams.get('game') || '';
      if (!SLUG.test(brand) || !(game in BOARDS)) return Response.json({ error: 'invalid' }, { status: 400, headers });
      const bid = url.searchParams.get('bid') || '';
      return Response.json(await board(env, brand, game, BID.test(bid) ? bid : ''), { headers: { ...headers, 'cache-control': 'no-store' } });
    }

    if (request.method === 'GET' && url.pathname === '/hide') {
      if (!env.REPORT_TOKEN || !same(url.searchParams.get('token') || '', env.REPORT_TOKEN)) return new Response('forbidden', { status: 403 });
      const id = Number(url.searchParams.get('id'));
      if (!Number.isInteger(id) || id < 1) return new Response('bad id', { status: 400 });
      await env.DB.prepare('UPDATE scores SET hidden = 1 WHERE id = ?1').bind(id).run();
      return new Response('hidden ' + id);
    }

    if (request.method === 'GET' && url.pathname === '/report') {
      if (!env.REPORT_TOKEN || !same(url.searchParams.get('token') || '', env.REPORT_TOKEN)) return new Response('forbidden', { status: 403 });
      const days = Math.max(1, Math.min(Number(url.searchParams.get('days')) || 14, 90));
      const since = Math.floor(Date.now() / 1000) - days * 86400;
      const [daily, sessions, levels] = await Promise.all([
        env.DB.prepare(REPORT_SQL).bind(since).all(),
        env.DB.prepare(SESSION_SQL).bind(since).all(),
        env.DB.prepare(LEVEL_SQL).bind(since).all()
      ]);
      return Response.json({ days, daily: daily.results, sessions: sessions.results, levels: levels.results });
    }

    return new Response('not found', { status: 404 });
  }
};
