/* Mini chess rules engine for a 4x4 board. No DOM, no dependencies; runs in the browser (window.MiniChess) and in Node.
 *
 * Squares: index = rank * 4 + file, rank 0..3 = ranks 1..4, file 0..3 = files a..d. Names like "a1", "d4".
 * Pieces: 'K','Q','R','B','N','P' for white (the player), lowercase for black (the barber). '' = empty.
 * Position: { b: Array(16), turn: 'w' | 'b' }.
 * FEN-like text: ranks 4 to 1 separated by '/', digits for empty runs, then the side to move: "1k2/3p/2P1/K2R w".
 * Move: { from, to, promo } (promo only when a pawn reaches the last rank). Text form: "d1d4", "b3b4q".
 *
 * Rules on this board: normal piece moves; pawns step one square forward and capture one square diagonally;
 * a pawn reaching the last rank must promote (Q, R, B or N). No castling, no en passant, no pawn double step. */
(function (root) {
  'use strict';

  const FILES = 'abcd';
  const PROMOS = ['q', 'r', 'b', 'n'];
  const KING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  const sq = (file, rank) => rank * 4 + file;
  const fileOf = s => s & 3;
  const rankOf = s => s >> 2;
  const on = (f, r) => f >= 0 && f < 4 && r >= 0 && r < 4;
  const name = s => FILES[fileOf(s)] + (rankOf(s) + 1);
  const parseSquare = t => { const f = FILES.indexOf(t[0]), r = +t[1] - 1; if (f < 0 || !(r >= 0 && r < 4)) throw new Error('bad square ' + t); return sq(f, r); };
  const colorOf = p => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
  const other = c => (c === 'w' ? 'b' : 'w');

  function parse(text) {
    const [rows, turn = 'w'] = String(text).trim().split(/\s+/);
    const ranks = rows.split('/');
    if (ranks.length !== 4) throw new Error('need 4 ranks: ' + text);
    const b = new Array(16).fill('');
    ranks.forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/[1-4]/.test(ch)) f += +ch;
        else if (/[kqrbnp]/i.test(ch)) { if (f > 3) throw new Error('rank too long: ' + row); b[sq(f, 3 - i)] = ch; f++; }
        else throw new Error('bad character ' + ch);
      }
      if (f !== 4) throw new Error('rank must have 4 squares: ' + row);
    });
    if (turn !== 'w' && turn !== 'b') throw new Error('bad side to move ' + turn);
    return { b, turn };
  }

  function fen(pos) {
    const rows = [];
    for (let r = 3; r >= 0; r--) {
      let row = '', empty = 0;
      for (let f = 0; f < 4; f++) {
        const p = pos.b[sq(f, r)];
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += p;
      }
      rows.push(row + (empty || ''));
    }
    return rows.join('/') + ' ' + pos.turn;
  }

  const kingSquare = (b, c) => b.indexOf(c === 'w' ? 'K' : 'k');

  // Is square s attacked by any piece of colour `by`?
  function attacked(b, s, by) {
    const f = fileOf(s), r = rankOf(s);
    const mine = p => p && colorOf(p) === by;
    const is = (p, t) => mine(p) && p.toLowerCase() === t;
    // pawns attack diagonally forward: a white pawn on (f±1, r-1) attacks s
    const pr = by === 'w' ? r - 1 : r + 1;
    for (const df of [-1, 1]) if (on(f + df, pr) && is(b[sq(f + df, pr)], 'p')) return true;
    for (const [df, dr] of KNIGHT) if (on(f + df, r + dr) && is(b[sq(f + df, r + dr)], 'n')) return true;
    for (const [df, dr] of KING) if (on(f + df, r + dr) && is(b[sq(f + df, r + dr)], 'k')) return true;
    for (const [dirs, kinds] of [[ROOK, 'rq'], [BISHOP, 'bq']]) {
      for (const [df, dr] of dirs) {
        let x = f + df, y = r + dr;
        while (on(x, y)) {
          const p = b[sq(x, y)];
          if (p) { if (mine(p) && kinds.includes(p.toLowerCase())) return true; break; }
          x += df; y += dr;
        }
      }
    }
    return false;
  }

  function inCheck(pos, c = pos.turn) {
    const k = kingSquare(pos.b, c);
    return k >= 0 && attacked(pos.b, k, other(c));
  }

  // Moves that follow piece movement, ignoring whether the own king is left in check.
  function pseudoMoves(pos) {
    const { b, turn } = pos, out = [];
    const free = s => !b[s];
    const enemy = s => b[s] && colorOf(b[s]) !== turn;
    for (let s = 0; s < 16; s++) {
      const p = b[s];
      if (!p || colorOf(p) !== turn) continue;
      const f = fileOf(s), r = rankOf(s), t = p.toLowerCase();
      const add = to => out.push({ from: s, to });
      if (t === 'p') {
        const dr = turn === 'w' ? 1 : -1, last = turn === 'w' ? 3 : 0;
        const push = to => { if (rankOf(to) === last) for (const promo of PROMOS) out.push({ from: s, to, promo }); else add(to); };
        if (on(f, r + dr) && free(sq(f, r + dr))) push(sq(f, r + dr));
        for (const df of [-1, 1]) if (on(f + df, r + dr) && enemy(sq(f + df, r + dr))) push(sq(f + df, r + dr));
      } else if (t === 'n' || t === 'k') {
        for (const [df, dr] of t === 'n' ? KNIGHT : KING) {
          if (!on(f + df, r + dr)) continue;
          const to = sq(f + df, r + dr);
          if (free(to) || enemy(to)) add(to);
        }
      } else {
        const dirs = t === 'r' ? ROOK : t === 'b' ? BISHOP : ROOK.concat(BISHOP);
        for (const [df, dr] of dirs) {
          let x = f + df, y = r + dr;
          while (on(x, y)) {
            const to = sq(x, y);
            if (free(to)) add(to);
            else { if (enemy(to)) add(to); break; }
            x += df; y += dr;
          }
        }
      }
    }
    return out;
  }

  function play(pos, m) {
    const b = pos.b.slice();
    let p = b[m.from];
    if (!p) throw new Error('no piece on ' + name(m.from));
    if (m.promo) p = pos.turn === 'w' ? m.promo.toUpperCase() : m.promo.toLowerCase();
    b[m.to] = p;
    b[m.from] = '';
    return { b, turn: other(pos.turn) };
  }

  function moves(pos) {
    return pseudoMoves(pos).filter(m => !inCheck(play(pos, m), pos.turn));
  }

  // 'checkmate' | 'stalemate' | 'check' | 'play'
  function status(pos) {
    const check = inCheck(pos);
    if (moves(pos).length) return check ? 'check' : 'play';
    return check ? 'checkmate' : 'stalemate';
  }

  // A position a puzzle may start from: one king each, kings apart, the side not to move is not in check,
  // and no pawn on the first or last rank.
  function legalPosition(pos) {
    const b = pos.b;
    if (b.filter(p => p === 'K').length !== 1 || b.filter(p => p === 'k').length !== 1) return false;
    const wk = kingSquare(b, 'w'), bk = kingSquare(b, 'b');
    if (Math.abs(fileOf(wk) - fileOf(bk)) <= 1 && Math.abs(rankOf(wk) - rankOf(bk)) <= 1) return false;
    for (let s = 0; s < 16; s++) if (b[s].toLowerCase() === 'p' && (rankOf(s) === 0 || rankOf(s) === 3)) return false;
    return !inCheck(pos, other(pos.turn));
  }

  const moveText = m => name(m.from) + name(m.to) + (m.promo || '');
  function parseMove(t) { return { from: parseSquare(t.slice(0, 2)), to: parseSquare(t.slice(2, 4)), ...(t[4] ? { promo: t[4] } : {}) }; }
  const sameMove = (a, b) => a.from === b.from && a.to === b.to && (a.promo || '') === (b.promo || '');

  // ---- mate search ----------------------------------------------------------------
  // Can the side to move force checkmate within n of its own moves? Exhaustive search, cached per call tree.
  function forcesMate(pos, n, cache = new Map()) {
    if (n <= 0) return false;
    const key = fen(pos) + n;
    if (cache.has(key)) return cache.get(key);
    let found = false;
    for (const m of moves(pos)) {
      if (mates(play(pos, m), n, cache)) { found = true; break; }
    }
    cache.set(key, found);
    return found;
  }

  // After the attacker's move: is the defender (side to move) mated now, or mated within n-1 more attacker moves
  // whatever it plays? Stalemate counts as failure.
  function mates(after, n, cache) {
    const replies = moves(after);
    if (!replies.length) return inCheck(after);
    if (n <= 1) return false;
    for (const r of replies) if (!forcesMate(play(after, r), n - 1, cache)) return false;
    return true;
  }

  // Fewest attacker moves to force mate, up to max; Infinity if none within max.
  function mateDistance(pos, max, cache = new Map()) {
    for (let n = 1; n <= max; n++) if (forcesMate(pos, n, cache)) return n;
    return Infinity;
  }

  // Every move of the side to move that forces mate within n (its own move included).
  function winningMoves(pos, n, cache = new Map()) {
    return moves(pos).filter(m => mates(play(pos, m), n, cache));
  }

  // The defender's most stubborn reply: the one after which mate takes longest (ties: first in move order).
  function bestDefence(pos, max = 3, cache = new Map()) {
    let best = null, bestD = -1;
    for (const r of moves(pos)) {
      const d = mateDistance(play(pos, r), max, cache);
      if (d > bestD) { best = r; bestD = d; }
    }
    return best;
  }

  // Full check of a puzzle: legal start, white to move, mate in exactly n, and exactly one first move that works.
  function checkPuzzle(text, n) {
    const pos = parse(text);
    if (!legalPosition(pos)) return { ok: false, why: 'illegal position' };
    if (pos.turn !== 'w') return { ok: false, why: 'white must move first' };
    const cache = new Map();
    if (n > 1 && forcesMate(pos, n - 1, cache)) return { ok: false, why: 'a shorter mate exists' };
    const keys = winningMoves(pos, n, cache);
    if (keys.length !== 1) return { ok: false, why: keys.length ? keys.length + ' winning first moves' : 'no mate in ' + n };
    return { ok: true, key: keys[0] };
  }

  const api = {
    parse, fen, moves, play, status, inCheck, attacked, legalPosition, name, parseSquare,
    moveText, parseMove, sameMove, forcesMate, mateDistance, winningMoves, bestDefence, checkPuzzle, colorOf
  };
  root.MiniChess = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
