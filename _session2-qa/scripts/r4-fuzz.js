'use strict';
// Randomized interleaving fuzzer for SWProgress (independent tabs, nested cross-tab races,
// arbitrary storage-event delivery order). Usage: node r4-fuzz.js <seeds> <resetWeight> <tabs>
const { world, Node } = require('./r4-world.js');
const LEVELS = [1, 2];
const ACTS = ['flash', 'listen', 'match', 'context'];
const UNLOCKS = [['saebyeok', 3], ['doram', 6], ['podong', 10], ['huchu', 15], ['dusil', 21], ['dubak', 28], ['padorong', 36], ['badami', 45]];
const eligible = s => UNLOCKS.filter(([, t]) => t <= s).map(([id]) => id);

function sameProgress(a, b) { return JSON.stringify(norm(a)) === JSON.stringify(norm(b)); }
function norm(s) { const best = {}; for (const k of Object.keys(s.best).sort()) best[k] = s.best[k]; return { ...s, best }; }

function run(seed, opts) {
  const w = world(opts.tabs, seed, opts.initial || null);
  const R = w.R;
  const busy = [];
  const trace = [];
  const rounds = [];
  const resets = [];
  const seen = [];
  const lastRead = new Array(opts.tabs).fill(0);
  const readAtWrite = new Array(opts.tabs).fill(0);
  let depth = 0;
  let resetStarted = false;
  function interleave(i, method, phase) {
    if (phase === 'after' && method === 'getItem') lastRead[i] = w.clock;
    if (phase === 'before' && method !== 'getItem') readAtWrite[i] = lastRead[i];
    if (depth >= opts.maxDepth || R() >= opts.p) return;
    const free = w.tabs.filter(t => !busy.includes(t.i));
    if (!free.length) return;
    const t = free[Math.floor(R() * free.length)];
    trace.push('  '.repeat(depth + 1) + `[inside tab${i}.${method} ${phase}]`);
    act(t.i);
  }
  w.hooks.before = (i, m) => interleave(i, m, 'before');
  w.hooks.after = (i, m) => interleave(i, m, 'after');

  function act(i) {
    const t = w.tabs[i];
    depth++; busy.push(i);
    const pad = '  '.repeat(depth);
    const start = w.clock;
    try {
      const r = R();
      const total = 4 + 1 + 1 + 1 + 3 + opts.resetWeight;
      let x = r * total;
      if ((x -= 4) < 0) {
        const level = LEVELS[Math.floor(R() * 2)], activity = ACTS[Math.floor(R() * 4)], stars = 1 + Math.floor(R() * 3);
        trace.push(pad + `tab${i}.recordRound(L${level} ${activity} ${stars})`);
        const res = t.store.recordRound({ level, activity, stars, completed: true });
        const wrote = t.lastWrite > start;
        rounds.push({ tab: i, key: 'L' + level + ':' + activity, score: activity === 'flash' ? 1 : stars, gained: res.gained, saved: res.saved, commit: res.saved ? t.lastWrite : 0, wrote, start });
        trace.push(pad + `  -> saved=${res.saved} gained=${res.gained} total=${res.total} commit=${res.saved ? t.lastWrite : '-'}`);
      } else if ((x -= 1) < 0) {
        const key = R() < 0.5 ? 'sound' : 'reduceMotion';
        const cur = t.store.get().settings[key];
        const res = t.store.setSetting(key, !cur);
        trace.push(pad + `tab${i}.setSetting(${key}, ${!cur}) -> saved=${res.saved}`);
      } else if ((x -= 1) < 0) {
        const fresh = t.store.get().fresh;
        if (!fresh.length) { trace.push(pad + `tab${i}.markSeen(none)`); return; }
        const id = fresh[0];
        const res = t.store.markSeen(id);
        seen.push({ tab: i, id, saved: res.saved, commit: res.saved ? t.lastWrite : 0 });
        trace.push(pad + `tab${i}.markSeen(${id}) -> saved=${res.saved}`);
      } else if ((x -= 1) < 0) {
        t.store.reload();
        trace.push(pad + `tab${i}.reload()`);
      } else if ((x -= 3) < 0) {
        if (!t.queue.length) { trace.push(pad + `tab${i}.deliver(none)`); return; }
        const idx = Math.floor(R() * t.queue.length);
        const ev = t.queue[idx];
        trace.push(pad + `tab${i}.deliver(event#${ev.time} from tab${ev.from}, idx ${idx}/${t.queue.length})`);
        w.deliver(i, idx);
      } else {
        if (opts.singleReset && resetStarted) { trace.push(pad + 'skip reset'); return; }
        resetStarted = true;
        const asked = opts.resetMode === 'stale' ? t.store.get() : t.store.reload();
        trace.push(pad + `tab${i}.reset(${opts.resetMode || 'guarded'} asked stars=${asked.stars} rounds=${asked.rounds})`);
        const res = opts.resetMode === 'unguarded' ? t.store.reset() : t.store.reset(asked);
        const wrote = t.lastWrite > start;
        const ev = wrote ? w.writes.find(e => e.time === t.lastWrite) : null;
        resets.push({ tab: i, saved: res.saved, conflict: !!res.conflict, wrote, T: wrote ? t.lastWrite : 0, readClock: readAtWrite[i], asked, overwritten: ev ? ev.oldValue : undefined, start });
        trace.push(pad + `  -> saved=${res.saved} conflict=${!!res.conflict} write=${wrote ? t.lastWrite : '-'}`);
      }
    } finally { busy.pop(); depth--; }
  }

  for (let step = 0; step < opts.steps; step++) act(Math.floor(R() * opts.tabs));
  w.hooks.before = w.hooks.after = null;
  trace.push('-- flush ' + opts.flush);
  w.flush(opts.flush === 'random' ? 'random' : opts.flush);
  // second full pass (duplicate/late redelivery is not modelled; just settle)
  const final = w.saved();

  const problems = [];
  const lastReset = resets.filter(r => r.saved && r.wrote).pop();
  const T = lastReset ? lastReset.T : 0;
  for (const r of rounds) if (r.saved && !r.wrote) problems.push('SAVED_WITHOUT_WRITE');
  const counted = rounds.filter(r => r.saved && r.commit > T);
  const unsaved = rounds.filter(r => !r.saved);
  const init = !lastReset && opts.initial ? JSON.parse(opts.initial) : { rounds: 0, stars: 0, best: {} };
  const lo = init.rounds + counted.length, hi = lo + unsaved.length;
  const sLo = init.stars + counted.reduce((a, r) => a + r.gained, 0), sHi = sLo + unsaved.reduce((a, r) => a + r.gained, 0);
  if (final.rounds < lo) problems.push(`LOST_ROUNDS final=${final.rounds} expected>=${lo}`);
  if (final.rounds > hi) problems.push(`EXTRA_ROUNDS final=${final.rounds} expected<=${hi}`);
  if (final.stars < sLo) problems.push(`LOST_STARS final=${final.stars} expected>=${sLo}`);
  if (final.stars > sHi) problems.push(`EXTRA_STARS final=${final.stars} expected<=${sHi}`);
  if (!opts.initial && JSON.stringify(final.unlocked) !== JSON.stringify(eligible(final.stars))) problems.push(`UNLOCK_MISMATCH stars=${final.stars} unlocked=${final.unlocked}`);
  if (!final.fresh.every(id => final.unlocked.includes(id))) problems.push('FRESH_NOT_UNLOCKED');
  // best must be >= best of counted rounds (and no stale keys when no unsaved rounds)
  const bestLo = Object.assign({}, init.best);
  for (const r of counted) bestLo[r.key] = Math.max(bestLo[r.key] || 0, r.score);
  for (const k of Object.keys(bestLo)) if ((final.best[k] || 0) < bestLo[k]) problems.push(`LOST_BEST ${k}`);
  if (!unsaved.length) for (const k of Object.keys(final.best)) if (final.best[k] > (bestLo[k] || 0)) problems.push(`STALE_BEST ${k}=${final.best[k]} expected ${bestLo[k] || 0}`);
  // markSeen saved after the last reset should stay seen
  for (const s of seen) if (s.saved && s.commit > T && final.fresh.includes(s.id)) problems.push(`SEEN_RESURRECTED ${s.id}`);
  // M1
  for (const r of resets) {
    if (r.conflict && r.wrote) problems.push('CONFLICT_BUT_WROTE');
    if (r.saved && r.wrote && r.overwritten !== undefined) {
      const was = Node.create({ getItem: () => r.overwritten, setItem() {}, removeItem() {} }).get();
      if (!sameProgress(was, r.asked)) {
        const windowWrites = w.writes.filter(e => e.time > r.readClock && e.time < r.T && e.tab !== r.tab);
        problems.push((windowWrites.length ? 'M1_TOCTOU' : 'M1_DELETED_UNCONFIRMED') + ` asked.stars=${r.asked.stars} overwritten.stars=${was.stars}`);
      }
    }
  }
  if (opts.singleReset && lastReset) {
    const pre = rounds.filter(r => r.saved && r.commit < T).length;
    const toctou = rounds.filter(r => r.saved && r.commit > lastReset.readClock && r.commit < T).length;
    const ghost = pre - lastReset.asked.rounds - toctou;
    const extra = final.rounds - hi;
    if (extra > 0) problems.push((extra > ghost + toctou ? 'EXTRA_BEYOND_GHOSTS' : extra <= toctou ? 'EXTRA_TOCTOU_KEPT' : 'EXTRA_GHOST_REPLAYED') + ' extra=' + extra + ' ghosts=' + ghost + ' toctou=' + toctou);
    if (toctou && extra < toctou) problems.push('TOCTOU_ROUND_DELETED n=' + (toctou - Math.max(0, extra)));
  }
  // convergence
  for (const t of w.tabs) {
    const g = t.store.reload();
    if (g.stars !== final.stars || g.rounds !== final.rounds) problems.push(`DIVERGE tab${t.i} mem=${g.stars}/${g.rounds} disk=${final.stars}/${final.rounds}`);
  }
  return { problems, trace, final, counted: counted.length, size: (w.raw() || '').length };
}

if (require.main === module) {
  const seeds = +process.argv[2] || 2000;
  const resetWeight = +(process.argv[3] || 0);
  const tabs = +(process.argv[4] || 2);
  const flush = process.argv[5] || 'random';
  const steps = +(process.argv[6] || 12);
  const opts = { tabs, steps, p: 0.25, maxDepth: 3, resetWeight, flush };
  const byKind = new Map();
  for (let seed = 1; seed <= seeds; seed++) {
    let res;
    try { res = run(seed, opts); } catch (e) { res = { problems: ['CRASH ' + e.message], trace: [] }; }
    for (const p of new Set(res.problems.map(p => p.split(' ')[0]))) {
      if (!byKind.has(p)) byKind.set(p, { count: 0, first: seed, res });
      byKind.get(p).count++;
    }
  }
  console.log(`opts=${JSON.stringify(opts)} seeds=${seeds}`);
  if (!byKind.size) console.log('no problems');
  for (const [k, v] of byKind) console.log(`${k}: ${v.count} seeds (first seed ${v.first}: ${v.res.problems.join(' | ')})`);
}
module.exports = { run };
