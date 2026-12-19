#!/usr/bin/env node
// Print the usage report: STATS_URL=https://<worker> STATS_TOKEN=... node scripts/report.mjs [days]
const base = process.env.STATS_URL, token = process.env.STATS_TOKEN;
if (!base || !token) { console.error('Set STATS_URL (worker address) and STATS_TOKEN (the REPORT_TOKEN secret).'); process.exit(1); }
const days = Number(process.argv[2]) || 14;
const res = await fetch(`${base.replace(/\/$/, '')}/report?days=${days}&token=${encodeURIComponent(token)}`);
if (!res.ok) { console.error('Report request failed:', res.status); process.exit(1); }
const { daily, sessions, levels = [] } = await res.json();
const total = {};
for (const r of daily) {
  const t = (total[`${r.brand}/${r.game}`] ??= { sessions: 0, plays_started: 0, plays_finished: 0, ad_views: 0, ad_skips: 0 });
  for (const k of Object.keys(t)) t[k] += r[k] || 0;
}
const avg = Object.fromEntries(sessions.map(s => [`${s.brand}/${s.game}`, s.avg_session_seconds]));
console.log(`Last ${days} days`);
console.table(Object.fromEntries(Object.entries(total).map(([k, v]) => [k, { ...v, avg_session_s: avg[k] ?? '' }])));

// How far players get: for each level-based game, how many different players solved each level.
const byGame = {};
for (const l of levels) (byGame[`${l.brand}/${l.game}`] ??= []).push(l);
for (const [game, rows] of Object.entries(byGame)) {
  rows.sort((a, b) => Number(a.spot.replace(/\D/g, '')) - Number(b.spot.replace(/\D/g, '')));
  console.log(`\n${game}: players who solved each level`);
  console.table(Object.fromEntries(rows.map(r => [r.spot, { players: r.players, solves: r.solves }])));
}
