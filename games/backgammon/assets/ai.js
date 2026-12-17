/* The barber's opponent brain. Scores every distinct end position of a turn and plays the best one.
 * Not a neural net: a handful of rules a decent club player follows (race, safety, points, primes, hits). */
(function (root) {
  'use strict';
  const E = root.ShesBesh;

  // Chance-ish weight that an opponent checker `d` pips away hits a lone checker.
  const SHOT = [0, 11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 1, 1].map(x => x / 36);

  function contact(v) {
    // Any of my checkers still behind any of theirs?
    let myBack = v.bar > 0 ? 25 : 0, theirBack = v.oppBar > 0 ? 0 : 25;
    for (let i = 24; i >= 1; i--) if (v.p[i] > 0) { myBack = Math.max(myBack, i); break; }
    for (let i = 1; i <= 24; i++) if (v.p[i] < 0) { theirBack = Math.min(theirBack, i); break; }
    return myBack > theirBack;
  }

  // Score from the mover's side (the mover just finished; the opponent moves next).
  function evaluate(v) {
    const { mine, theirs } = E.pips(v);
    if (!contact(v)) return (theirs - mine) * 2 + v.off * 4;   // pure race: count and bear off
    let score = theirs - mine;
    // lone checkers the opponent can hit (they move low -> high in this view; their bar enters at 1..6)
    for (let i = 1; i <= 24; i++) {
      if (v.p[i] !== 1) continue;
      let risk = 0;
      for (let j = Math.max(0, i - 12); j < i; j++) {
        const shooters = j === 0 ? v.oppBar : (v.p[j] < 0 ? -v.p[j] : 0);
        if (shooters) risk += SHOT[i - j] * Math.min(shooters, 2);
      }
      score -= Math.min(risk, 1) * (25 - i) * 0.9;
    }
    // made points, most valuable at home and on the 7, then anchors deep in their side
    let run = 0, prime = 0;
    for (let i = 1; i <= 24; i++) {
      if (v.p[i] >= 2) {
        score += i <= 6 ? 4 + i * 0.4 : i === 7 ? 5 : i <= 11 ? 2 : i >= 18 ? 2.5 : 0.5;
        run++; prime = Math.max(prime, run);
        if (v.p[i] > 4) score -= (v.p[i] - 4) * 0.8;               // too many on one point
      } else run = 0;
    }
    if (prime >= 3) score += (prime - 2) * 4;
    score += v.oppBar * 9;                                         // they must come back in
    score += v.off * 2;
    return score;
  }

  /* Pick the barber's play. level: 0 relaxed .. 2 sharp (adds less randomness). */
  function choose(s, d1, d2, level = 1) {
    const v = E.view(s, 'ai');
    const options = E.finals(v, d1, d2);
    const noise = [9, 4, 0.5][level] ?? 4;
    let best = null, bestScore = -Infinity;
    for (const o of options) {
      const sc = evaluate(o.v) + (Math.random() - 0.5) * noise;
      if (sc > bestScore) { bestScore = sc; best = o; }
    }
    return best.steps;   // steps in the barber's view
  }

  root.ShesBeshAI = { choose, evaluate };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ShesBeshAI;
})(typeof window !== 'undefined' ? window : globalThis);
