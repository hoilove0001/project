const { run } = require('./r4-fuzz.js');
const configs = JSON.parse(process.argv[2]);
const seeds = +process.argv[3] || 1500;
for (const opts of configs) {
  const byKind = new Map();
  for (let seed = 1; seed <= seeds; seed++) {
    let res; try { res = run(seed, opts); } catch (e) { res = { problems: ['CRASH ' + e.message] }; }
    for (const p of new Set(res.problems.map(p => p.split(' ')[0]))) { if (!byKind.has(p)) byKind.set(p, { count: 0, first: seed, ex: res.problems.join(' | ') }); byKind.get(p).count++; }
  }
  console.log(JSON.stringify({ ...opts, initial: opts.initial ? 'legacy' : null }));
  if (!byKind.size) console.log('  no problems');
  for (const [k, v] of byKind) console.log('  ' + k + ': ' + v.count + ' (first seed ' + v.first + ': ' + v.ex.slice(0, 200) + ')');
}
