'use strict';
// Two tabs. reset() is called while the key is ABSENT (nothing saved yet, or already removed).
// removeItem on a missing key fires no storage event, but the resetting tab silently moves itself to
// generation 1 (progress.js:586-589). The other tab's round then loses in one notification order.
const { world, listen } = require('./r4-world.js');
for (const order of [[0, 1], [1, 0]]) {
  const w = world(2, 31);
  const [A, T] = w.tabs;
  const reset = T.store.reset();                               // key absent -> removeItem no-op, saved:true
  w.hooks.before = (i, m) => {                                 // A has read (null); T changes a setting first
    if (i === 0 && m === 'setItem') { w.hooks.before = null; T.store.setSetting('sound', false); }
  };
  const round = A.store.recordRound({ level: 2, activity: 'match', stars: 3, completed: true });
  for (const k of order) while (w.tabs[k].queue.length) w.deliver(k, 0);
  w.flush();
  const f = w.saved();
  console.log(`reset=${JSON.stringify({ saved: reset.saved })} round.saved=${round.saved} deliver ${order[0] === 0 ? 'A first' : 'T first'} -> rounds=${f.rounds} stars=${f.stars} sound=${f.settings.sound}`);
}
console.log('expected in both orders: rounds=1 stars=3 sound=false');
