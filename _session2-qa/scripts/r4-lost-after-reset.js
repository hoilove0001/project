'use strict';
// Repro: a round saved AFTER a confirmed reset is lost in every notification order.
// Tabs: A (student), B (student), T (teacher). All three see 1 earlier round (r1).
//  1. B reads storage for its save (last read before its setItem).
//  2. A reads storage for its save; T resets (confirmed) -> blank g1; A's setItem lands on top
//     of the blank (A's round r2 = saved:true, written after the reset).
//  3. B's setItem lands on top of A's write (B's round rB = saved:true, after the reset).
//  4. T plays a round (adopts the reset generation; storage = g1 {T's round}).
// Expected after all notifications: T's round + r2 + rB = 3 rounds (the reset only removed r1).
const { world, listen } = require('./r4-world.js');
function perms(a) { return a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])); }

function scenario(orders) {
  const w = world(3, 11);
  const [A, B, T] = w.tabs;
  listen(A.store, 3);                               // r1
  w.flush();
  const log = {};
  let bReads = 0;
  w.hooks.after = (i, m) => {
    if (i === 1 && m === 'getItem' && ++bReads === 2) {   // B's last read before its setItem
      w.hooks.after = null;
      w.hooks.before = (j, n) => {
        if (j === 0 && n === 'setItem') {                // A has read; teacher resets now
          w.hooks.before = null;
          log.reset = T.store.reset(T.store.reload()).saved;
        }
      };
      log.r2 = A.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved;
    }
  };
  log.rB = B.store.recordRound({ level: 1, activity: 'context', stars: 3, completed: true }).saved;
  log.rT = listen(T.store, 1).saved;
  const queues = w.tabs.map(t => t.queue.splice(0));
  if (!orders) return { log, sizes: queues.map(q => q.length) };
  // deliver each tab's events in the given permutation, tab by tab
  w.tabs.forEach((t, k) => { for (const idx of orders[k]) { t.queue.push(queues[k][idx]); w.deliver(k, t.queue.length - 1); } });
  w.flush();
  return { log, final: w.saved() };
}

const { log, sizes } = scenario(null);
console.log('results:', log, 'events per tab:', sizes);
const outcomes = new Map();
let n = 0;
for (const a of perms([...Array(sizes[0]).keys()])) for (const b of perms([...Array(sizes[1]).keys()])) for (const t of perms([...Array(sizes[2]).keys()])) {
  const { final } = scenario([a, b, t]);
  const k = `rounds=${final.rounds} stars=${final.stars} best=${JSON.stringify(final.best)}`;
  outcomes.set(k, (outcomes.get(k) || 0) + 1); n++;
}
console.log(`${n} delivery orders tried. Expected: rounds=3 stars=6 best={"L1:listen":1,"L2:match":2,"L1:context":3}`);
for (const [k, c] of outcomes) console.log(`  ${c} orders -> ${k}`);
