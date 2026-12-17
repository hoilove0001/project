const { run } = require('./r4-fuzz.js');
// unguarded reset() only after storage already holds data (key present => removal fires an event)
let found = 0, total = 0, best = null;
for (const steps of [6, 10, 16]) for (let seed = 1; seed <= 1500; seed++) {
  const opts = { tabs: 2, steps, p: 0.3, maxDepth: 3, resetWeight: 1, flush: 'random', resetMode: 'unguarded', singleReset: true, initial: JSON.stringify({ version: 1, stars: 2, rounds: 1, best: { 'L1:listen': 2 }, met: ['solbami','dalpong','borong','mulbit','noari','jeomsol','songul','sonamu'], unlocked: [], fresh: [], settings: { sound: true, reduceMotion: false } }) };
  let res; try { res = run(seed, opts); } catch (e) { continue; }
  total++;
  if (res.problems.some(p => p.startsWith('LOST_ROUNDS'))) { found++; if (!best || res.trace.length < best.res.trace.length) best = { seed, steps, res }; }
}
console.log(`LOST_ROUNDS with key present at reset: ${found}/${total}`);
if (best) { console.log('shortest: seed', best.seed, 'steps', best.steps); console.log(best.res.trace.join('\n')); console.log(best.res.problems); }
