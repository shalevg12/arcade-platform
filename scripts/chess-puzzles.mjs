#!/usr/bin/env node
// Generate the mini-chess puzzle set: node scripts/chess-puzzles.mjs [--seed N] [--out path]
//
// Random 4x4 positions (seeded, so the output is reproducible) are checked by exhaustive search.
// A position becomes a puzzle only if: it is legal, white is to move, white forces mate in exactly N
// (N = 1, 2, 3), no shorter mate exists, and exactly one first move works (promotion choices count as
// different moves). Puzzles are graded and ordered from easy to hard.
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
await import('../games/chess/assets/engine.js');
const E = globalThis.MiniChess;

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEED = Number(opt('--seed', 4417));
const OUT = opt('--out', join(ROOT, 'games/chess/assets/puzzles.json'));
const WANT = { 1: 15, 2: 25, 3: 10 };            // 50 puzzles
const MAX_TRIES = 400000;

function rng(seed) {                               // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rand = rng(SEED);
const pick = list => list[Math.floor(rand() * list.length)];
const weighted = table => { let x = rand() * table.reduce((s, [, w]) => s + w, 0); for (const [v, w] of table) if ((x -= w) < 0) return v; return table[0][0]; };

// Material: white king plus 1-3 pieces, black king plus 0-2 (pawns more likely), so boards stay readable.
const WHITE = [['Q', 3], ['R', 4], ['B', 3], ['N', 3], ['P', 3]];
const BLACK = [['p', 5], ['n', 2], ['b', 2], ['r', 1]];
function randomPosition() {
  const b = new Array(16).fill('');
  const place = p => { for (;;) { const s = Math.floor(rand() * 16); if (!b[s]) { b[s] = p; return; } } };
  place('K'); place('k');
  const nw = weighted([[1, 3], [2, 4], [3, 2]]), nb = weighted([[0, 3], [1, 4], [2, 2]]);
  for (let i = 0; i < nw; i++) place(weighted(WHITE));
  for (let i = 0; i < nb; i++) place(weighted(BLACK));
  return { b, turn: 'w' };
}

const mirror = text => text.split(' ')[0].split('/').map(r => r.replace(/\d/g, d => '.'.repeat(+d)).split('').reverse().join('').replace(/\.+/g, m => m.length)).join('/') + ' w';

// Difficulty: longer mates, quiet first moves, sacrifices and many legal choices make a puzzle harder.
function grade(pos, n, key) {
  const after = E.play(pos, key);
  const check = E.inCheck(after);
  const capture = !!pos.b[key.to];
  const sacrifice = E.attacked(after.b, key.to, 'b') && !E.attacked(after.b, key.to, 'w');
  const choices = E.moves(pos).length;
  const pieces = pos.b.filter(Boolean).length;
  const score = n * 10 + (check ? 0 : 4) + (capture ? 0 : 1.5) + (sacrifice ? 3 : 0) + (key.promo && key.promo !== 'q' ? 3 : 0) + Math.min(choices, 24) / 6 + pieces / 4;
  return { score: Math.round(score * 10) / 10, check, capture, sacrifice, choices };
}

// Main line for hints and the barber's replies: key, the most stubborn defence, then the quickest finish.
function mainLine(pos, n, key) {
  const line = [key];
  let p = E.play(pos, key), left = n - 1;
  while (left > 0 && E.moves(p).length) {
    const d = E.bestDefence(p, left);
    line.push(d);
    p = E.play(p, d);
    const dist = E.mateDistance(p, left);
    const next = E.winningMoves(p, dist)[0];
    line.push(next);
    p = E.play(p, next);
    left = dist - 1;
  }
  return line.map(E.moveText);
}

const found = { 1: [], 2: [], 3: [] };
const seen = new Set();
let tries = 0;
while (tries < MAX_TRIES && Object.entries(WANT).some(([n, w]) => found[n].length < w * 8)) {
  tries++;
  const pos = randomPosition();
  if (!E.legalPosition(pos) || E.status(pos) !== 'play') continue;
  const text = E.fen(pos);
  const canon = [text, mirror(text)].sort()[0];
  if (seen.has(canon)) continue;
  seen.add(canon);
  const cache = new Map();
  const n = E.mateDistance(pos, 3, cache);
  if (!Number.isFinite(n) || found[n].length >= WANT[n] * 8) continue;
  const keys = E.winningMoves(pos, n, cache);
  if (keys.length !== 1) continue;
  found[n].push({ fen: text, n, key: keys[0], ...grade(pos, n, keys[0]) });
}

// From the candidates of each length keep an even spread from easiest to hardest, then order the whole set.
const puzzles = [];
for (const n of [1, 2, 3]) {
  const list = found[n].sort((a, b) => a.score - b.score || a.fen.localeCompare(b.fen));
  if (list.length < WANT[n]) throw new Error(`only ${list.length} mate-in-${n} puzzles found (want ${WANT[n]}); raise MAX_TRIES`);
  for (let i = 0; i < WANT[n]; i++) puzzles.push(list[Math.round(i * (list.length - 1) / (WANT[n] - 1 || 1))]);
}
const header = {
  version: 1,
  seed: SEED,
  rules: '4x4 board, white (the player) to move. Pawns step one square, promote on the last rank. No castling, no en passant.'
};
const rows = puzzles.map((p, i) => {
  const pos = E.parse(p.fen);
  const tags = [p.check ? 'check' : 'quiet', p.capture ? 'capture' : null, p.sacrifice ? 'sacrifice' : null, p.key.promo ? 'promotion' : null].filter(Boolean);
  return JSON.stringify({ id: i + 1, n: p.n, fen: p.fen, solution: mainLine(pos, p.n, p.key), difficulty: p.score, tags });
});
// one puzzle per line keeps diffs readable
writeFileSync(OUT, JSON.stringify(header, null, 2).replace(/\n}$/, ',\n  "puzzles": [\n    ' + rows.join(',\n    ') + '\n  ]\n}\n'));
console.log(`checked ${tries} random positions, kept ${puzzles.length}:`, Object.fromEntries([1, 2, 3].map(n => [n, `${WANT[n]} of ${found[n].length} candidates`])));
