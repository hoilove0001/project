'use strict';
// Repro: a round deleted by a confirmed second reset comes back, depending only on
// the order in which the student tab receives storage events.
const { world, listen } = require('./r4-world.js');

function perms(a) { return a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])); }

function scenario(orderA, orderT) {
  const w = world(2, 7);
  const [A, T] = w.tabs;            // A = student tab, T = teacher tab
  listen(A.store, 3);               // r1 (gen 0)
  w.flush();
  let r3, reset1;
  // A saves r2. Its last read is before the teacher's first reset; its setItem lands after it.
  w.hooks.before = (i, m) => {
    if (i === 0 && m === 'setItem') {
      w.hooks.before = null;
      reset1 = T.store.reset(T.store.reload());          // teacher reset #1 (confirmed)
    }
  };
  w.hooks.after = (i, m) => {
    if (i === 0 && m === 'setItem') {
      w.hooks.after = null;
      r3 = T.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }); // teacher tab plays r3
    }
  };
  const r2 = A.store.recordRound({ level: 2, activity: 'listen', stars: 1, completed: true });
  const asked = T.store.reload();
  const reset2 = T.store.reset(asked);                    // teacher reset #2, confirmed {stars:2, rounds:1}
  const commits = { reset1: reset1.saved, r2: r2.saved, r3: r3.saved, asked: asked.stars + '/' + asked.rounds, reset2: reset2.saved };
  // deliver A's queue in the requested order, then T's queue in the requested order
  const qa = A.queue.slice(), qt = T.queue.slice();
  A.queue.length = 0; T.queue.length = 0;
  for (const k of orderA) { A.queue.push(qa[k]); w.deliver(0, A.queue.length - 1); }
  for (const k of orderT) { if (qt[k]) { T.queue.push(qt[k]); w.deliver(1, T.queue.length - 1); } }
  w.flush();
  return { commits, final: w.saved(), nA: qa.length, nT: qt.length };
}

const probe = scenario([], []);
console.log('writes/flags:', probe.commits, 'events for A:', probe.nA, 'events for T:', probe.nT);
let bad = 0, total = 0;
for (const oa of perms([0, 1, 2])) for (const ot of perms([...Array(probe.nT).keys()])) {
  const { final } = scenario(oa, ot);
  total++;
  const tag = final.rounds === 0 ? 'ok (empty after reset #2)' : `RESURRECTED rounds=${final.rounds} stars=${final.stars} best=${JSON.stringify(final.best)}`;
  if (final.rounds) bad++;
  console.log(`A order ${oa.join('')} / T order ${ot.join('')}: ${tag}`);
}
console.log(`${bad}/${total} delivery orders end with data the teacher deleted in reset #2`);
