/* ArcadeHero: the character the player picked, shared by every game on this site.
 * Pick once (in the portal or any game), and every other game opens with the same character.
 * Values: 'avi' | 'koko'. Stored only in this browser. */
(function (root) {
  'use strict';
  if (root.ArcadeHero) return;
  const KEY = 'arcade:hero';
  const VALID = new Set(['avi', 'koko']);
  function get(fallback) {
    try { const v = root.localStorage.getItem(KEY); if (VALID.has(v)) return v; } catch (e) { /* private mode */ }
    return fallback;
  }
  function set(v) {
    if (!VALID.has(v)) return false;
    try { root.localStorage.setItem(KEY, v); return true; } catch (e) { return false; }
  }
  root.ArcadeHero = Object.freeze({ get, set, KEY });
})(window);
