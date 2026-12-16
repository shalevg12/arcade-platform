// Arcade stats collector for Cloudflare Workers + D1 (free tier is enough to start).
// POST /e       { events: [...] }  -> stores events (text/plain body, so no CORS preflight)
// GET  /report?token=...&days=14   -> aggregated numbers per brand / game / day
// Never stores IP addresses or any personal data.

const TYPES = new Set(['visit', 'game_start', 'game_over', 'ad_view', 'ad_skip', 'ad_end', 'remove_ads_click', 'session_end']);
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = cors(env, request);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' } });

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

    if (request.method === 'GET' && url.pathname === '/report') {
      if (!env.REPORT_TOKEN || !same(url.searchParams.get('token') || '', env.REPORT_TOKEN)) return new Response('forbidden', { status: 403 });
      const days = Math.max(1, Math.min(Number(url.searchParams.get('days')) || 14, 90));
      const since = Math.floor(Date.now() / 1000) - days * 86400;
      const [daily, sessions] = await Promise.all([
        env.DB.prepare(REPORT_SQL).bind(since).all(),
        env.DB.prepare(SESSION_SQL).bind(since).all()
      ]);
      return Response.json({ days, daily: daily.results, sessions: sessions.results });
    }

    return new Response('not found', { status: 404 });
  }
};
