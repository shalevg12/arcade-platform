import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
await import('../games/chess/assets/engine.js');
const E = globalThis.MiniChess;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SET = JSON.parse(readFileSync(join(ROOT, 'games/chess/assets/puzzles.json'), 'utf8'));
const texts = pos => E.moves(pos).map(E.moveText).sort();

test('positions round-trip through the text form', () => {
  for (const t of ['k3/4/4/K3 w', '1k2/1P1p/K2n/3Q w', '4/P2Q/rP2/k2K b']) assert.equal(E.fen(E.parse(t)), t);
  assert.throws(() => E.parse('k3/4/4 w'));
  assert.throws(() => E.parse('k4/4/4/K3 w'));
});

test('king moves stay on the board', () => {
  assert.deepEqual(texts(E.parse('k3/4/4/K3 w')), ['a1a2', 'a1b1', 'a1b2']);
});

test('kings may not step next to each other', () => {
  assert.deepEqual(texts(E.parse('4/k3/4/K3 w')), ['a1b1']);
});

test('a pinned piece cannot move', () => {
  // black rook a1 pins the white bishop on c1 to the king on d1
  const moves = texts(E.parse('k3/4/4/r1BK w'));
  assert.ok(moves.every(m => !m.startsWith('c1')), moves.join(' '));
  assert.deepEqual(moves, ['d1c2', 'd1d2']);
});

test('pawns step one square, capture diagonally and promote to four pieces', () => {
  assert.deepEqual(texts(E.parse('k3/2P1/4/K3 w')).filter(m => m.startsWith('c3')), ['c3c4b', 'c3c4n', 'c3c4q', 'c3c4r']);
  assert.deepEqual(texts(E.parse('k3/4/1P2/K3 w')).filter(m => m.startsWith('b2')), ['b2b3']);          // no double step
  assert.deepEqual(texts(E.parse('k3/p1p1/1P2/K3 w')).filter(m => m.startsWith('b2')), ['b2a3', 'b2b3', 'b2c3']);
  assert.deepEqual(texts(E.parse('k3/1p2/4/K3 b')).filter(m => m.startsWith('b3')), ['b3b2']);         // black moves down
  assert.equal(E.play(E.parse('k3/2P1/4/K3 w'), E.parseMove('c3c4n')).b[E.parseSquare('c4')], 'N');
});

test('check, checkmate and stalemate are told apart', () => {
  assert.equal(E.status(E.parse('k3/1Q2/2K1/4 b')), 'checkmate');
  assert.equal(E.status(E.parse('k3/2Q1/1K2/4 b')), 'stalemate');
  assert.equal(E.status(E.parse('k2R/4/4/K3 b')), 'check');
  assert.equal(E.status(E.parse('k3/4/4/K3 w')), 'play');
});

test('illegal start positions are refused', () => {
  assert.equal(E.legalPosition(E.parse('k3/4/4/K3 w')), true);
  assert.equal(E.legalPosition(E.parse('k3/K3/4/4 w')), false);       // kings touching
  assert.equal(E.legalPosition(E.parse('k2R/4/4/K3 w')), false);      // side not to move is in check
  assert.equal(E.legalPosition(E.parse('kP2/4/4/K3 w')), false);      // pawn on the last rank
  assert.equal(E.legalPosition(E.parse('k3/4/4/KK2 w')), false);      // two white kings
});

test('mate search: mate in 1, and a quiet mate in 2', () => {
  const m1 = E.checkPuzzle('k3/4/1K2/3R w', 1);
  assert.ok(m1.ok, m1.why); assert.equal(E.moveText(m1.key), 'd1d4');
  assert.equal(E.mateDistance(E.parse('k3/4/3K/3R w'), 3), 2);
  assert.equal(E.checkPuzzle('k3/4/3K/3R w', 1).ok, false);
});

test('random games never leave a king in check after a legal move and never capture a king', () => {
  let seed = 7;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const start of ['k3/1p1p/P1P1/K3 w', '1k1r/2p1/1N2/QK2 w', 'rk2/pp2/2PP/2KR w']) {
    for (let g = 0; g < 40; g++) {
      let pos = E.parse(start);
      for (let ply = 0; ply < 40; ply++) {
        const list = E.moves(pos);
        if (!list.length) break;
        const m = list[Math.floor(rand() * list.length)];
        assert.ok(!/k/i.test(pos.b[m.to]), 'captured a king');
        const next = E.play(pos, m);
        assert.equal(E.inCheck(next, pos.turn), false);
        pos = next;
      }
    }
  }
});

test('puzzle set: 50 puzzles, mate in 1 to 3, easy to hard', () => {
  const ps = SET.puzzles;
  assert.equal(ps.length, 50);
  assert.deepEqual(ps.map(p => p.id), ps.map((_, i) => i + 1));
  const count = n => ps.filter(p => p.n === n).length;
  assert.ok(count(1) >= 10 && count(2) >= 15 && count(3) >= 5, `${count(1)}/${count(2)}/${count(3)}`);
  for (let i = 1; i < ps.length; i++) {
    assert.ok(ps[i].n >= ps[i - 1].n, `puzzle ${ps[i].id} has a shorter mate than the one before`);
    if (ps[i].n === ps[i - 1].n) assert.ok(ps[i].difficulty >= ps[i - 1].difficulty, `puzzle ${ps[i].id} is easier than ${ps[i - 1].id}`);
  }
  assert.equal(new Set(ps.map(p => p.fen)).size, ps.length, 'duplicate positions');
});

test('every puzzle is sound: exact mate length, one winning first move, main line ends in mate', () => {
  for (const p of SET.puzzles) {
    const r = E.checkPuzzle(p.fen, p.n);
    assert.ok(r.ok, `puzzle ${p.id}: ${r.why}`);
    assert.equal(E.moveText(r.key), p.solution[0], `puzzle ${p.id}: key move`);
    assert.equal(p.solution.length, 2 * p.n - 1, `puzzle ${p.id}: main line length`);
    let pos = E.parse(p.fen);
    for (const t of p.solution) {
      const m = E.parseMove(t);
      assert.ok(E.moves(pos).some(x => E.sameMove(x, m)), `puzzle ${p.id}: ${t} is not legal`);
      pos = E.play(pos, m);
    }
    assert.equal(E.status(pos), 'checkmate', `puzzle ${p.id}: main line does not end in mate`);
  }
});

test('the generator is reproducible', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'chess-')), 'p.json');
  execFileSync(process.execPath, [join(ROOT, 'scripts/chess-puzzles.mjs'), '--seed', String(SET.seed), '--out', out]);
  assert.equal(readFileSync(out, 'utf8'), readFileSync(join(ROOT, 'games/chess/assets/puzzles.json'), 'utf8'));
});
