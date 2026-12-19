/* ArcadeStats: privacy-light usage analytics for the arcade games.
 *
 * - No cookies, no names, no phone numbers, no IP address is ever stored by our worker.
 * - A random anonymous device id lives in localStorage so "unique players" can be counted.
 * - Respects Do Not Track and Global Privacy Control.
 * - With no endpoint configured it does nothing over the network (safe default).
 *
 * Usage: <script src="core/analytics.js" data-endpoint="https://..." data-brand="gabay" data-game="flappy"></script>
 * Then anywhere: window.ArcadeStats?.track('game_over');
 */
(function (root) {
  'use strict';
  if (root.ArcadeStats) return;

  const script = document.currentScript;
  const data = (script && script.dataset) || {};
  const cfg = {
    endpoint: data.endpoint || '',
    brand: data.brand || 'unknown',
    game: data.game || 'unknown'
  };
  const ALLOWED = new Set(['visit', 'game_start', 'game_over', 'ad_view', 'ad_skip', 'ad_end', 'remove_ads_click', 'session_end', 'level_done']);
  const MAX_BATCH = 10;

  const nav = root.navigator || {};
  const optedOut = nav.doNotTrack === '1' || root.doNotTrack === '1' || nav.globalPrivacyControl === true;

  function randomId() {
    const bytes = new Uint8Array(12);
    (root.crypto || {}).getRandomValues ? root.crypto.getRandomValues(bytes) : bytes.forEach((_, i) => (bytes[i] = Math.random() * 256));
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }
  function stored(storage, key) {
    try {
      let v = storage.getItem(key);
      if (!v) { v = randomId(); storage.setItem(key, v); }
      return v;
    } catch (e) { return randomId(); }
  }

  const deviceId = stored(root.localStorage || {}, 'arcade:did');
  const sessionId = stored(root.sessionStorage || {}, 'arcade:sid');
  const startedAt = Date.now();
  let visibleMs = 0, visibleSince = document.visibilityState === 'visible' ? Date.now() : 0;
  let queue = [];
  const sent = []; // in-memory log, handy for tests and debugging

  function post(events) {
    if (!cfg.endpoint || !events.length) return;
    const body = JSON.stringify({ events });
    try {
      if (nav.sendBeacon && nav.sendBeacon(cfg.endpoint, new Blob([body], { type: 'text/plain' }))) return;
    } catch (e) { /* fall through */ }
    try { root.fetch(cfg.endpoint, { method: 'POST', body, keepalive: true, mode: 'cors', headers: { 'content-type': 'text/plain' } }).catch(() => {}); } catch (e) { /* analytics must never break a game */ }
  }

  function flush() {
    if (!queue.length) return;
    const batch = queue; queue = [];
    for (let i = 0; i < batch.length; i += MAX_BATCH) post(batch.slice(i, i + MAX_BATCH));
  }

  function track(type, extra) {
    try {
      if (optedOut || !ALLOWED.has(type)) return false;
      const event = { type, brand: cfg.brand, game: (extra && extra.game) || cfg.game, did: deviceId, sid: sessionId };
      if (extra && Number.isFinite(extra.ms)) event.ms = Math.max(0, Math.min(Math.round(extra.ms), 86400000));
      if (extra && typeof extra.spot === 'string') event.spot = extra.spot.slice(0, 32);
      sent.push(event);
      queue.push(event);
      if (queue.length >= MAX_BATCH) flush();
      return true;
    } catch (e) { return false; }
  }

  let ended = false;
  function endSession() {
    if (ended) return;
    ended = true;
    if (visibleSince) visibleMs += Date.now() - visibleSince;
    track('session_end', { ms: visibleMs });
    flush();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (visibleSince) { visibleMs += Date.now() - visibleSince; visibleSince = 0; }
      flush();
    } else {
      visibleSince = Date.now();
      ended = false;
    }
  });
  root.addEventListener('pagehide', endSession);

  track('visit');
  setTimeout(flush, 2000);

  root.ArcadeStats = Object.freeze({ track, flush, config: Object.freeze({ ...cfg }), optedOut, log: sent, startedAt });
})(window);
