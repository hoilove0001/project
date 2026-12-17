'use strict';
// Claude round-4 independent oracle: conservation law instead of "commit after reset write".
// Each confirmed reset erases exactly what the teacher saw (asked). Everything else must survive.
// final.rounds in [sum(saved) - sum(asked.rounds), sum(saved) + sum(unsaved) - sum(asked.rounds)], same for stars.
// Usage: node r4c-conserve.js <seeds> <resetWeight> <tabs> [steps]
const { run } = require('./r4c-fuzzcopy.js');
const seeds = +process.argv[2] || 2000, resetWeight = +(process.argv[3] || 1), tabs = +(process.argv[4] || 3), steps = +(process.argv[5] || 12);
const depth = +(process.env.DEPTH ?? 3), inOrder = process.env.INORDER === '1';
const opts = { tabs, steps, p: 0.25, maxDepth: depth, resetWeight, flush: inOrder ? 'fifo' : 'random', inOrder };
const byKind = new Map();
const ignore = /^(EXTRA_ROUNDS|EXTRA_STARS|LOST_ROUNDS|LOST_STARS|LOST_BEST|STALE_BEST|M1_TOCTOU|M1_DELETED_UNCONFIRMED)$/;
let resetsSaved = 0, toctouCases = 0;
for (let seed = 1; seed <= seeds; seed++) {
  let res, problems = [];
  try { res = run(seed, opts); } catch (e) { problems.push('CRASH ' + e.message); res = null; }
  if (res) {
    for (const p of res.problems) if (!ignore.test(p.split(' ')[0])) problems.push('ORIG_' + p);
    const saved = res.rounds.filter(r => r.saved), unsaved = res.rounds.filter(r => !r.saved);
    const done = res.resets.filter(r => r.saved && r.wrote);
    resetsSaved += done.length;
    for (const r of res.resets) if (r.saved && !r.wrote && r.asked.rounds > 0) problems.push('RESET_SAVED_NO_WRITE asked=' + r.asked.rounds);
    const aR = done.reduce((a, r) => a + r.asked.rounds, 0), aS = done.reduce((a, r) => a + r.asked.stars, 0);
    const lo = saved.length - aR, hi = lo + unsaved.length;
    const sLo = saved.reduce((a, r) => a + r.gained, 0) - aS, sHi = sLo + unsaved.reduce((a, r) => a + r.gained, 0);
    if (res.final.rounds < lo) problems.push(`C_LOST_ROUNDS final=${res.final.rounds} lo=${lo}`);
    if (res.final.rounds > hi) problems.push(`C_EXTRA_ROUNDS final=${res.final.rounds} hi=${hi}`);
    if (res.final.stars < sLo) problems.push(`C_LOST_STARS final=${res.final.stars} lo=${sLo}`);
    if (res.final.stars > sHi) problems.push(`C_EXTRA_STARS final=${res.final.stars} hi=${sHi}`);
    if (res.problems.some(p => p.startsWith('M1_TOCTOU'))) toctouCases++;
  }
  for (const p of new Set(problems.map(p => p.split(' ')[0]))) {
    if (!byKind.has(p)) byKind.set(p, { count: 0, first: seed, sample: problems.join(' | ') });
    byKind.get(p).count++;
  }
}
console.log(`conserve opts=${JSON.stringify(opts)} seeds=${seeds} confirmedResets=${resetsSaved} seedsWithTOCTOUwindow=${toctouCases}`);
if (!byKind.size) console.log('no problems');
for (const [k, v] of byKind) console.log(`${k}: ${v.count} seeds (first seed ${v.first}: ${v.sample.slice(0, 300)})`);
