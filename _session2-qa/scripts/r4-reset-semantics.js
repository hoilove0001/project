'use strict';
// Two tabs only: student A and teacher T (teacher confirms with reload() then reset(asked), as app.js does).
const { world, listen } = require('./r4-world.js');
function perms(a) { return a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])); }
function allOrders(build) {
  const probe = build();
  const sizes = probe.w.tabs.map(t => t.queue.length);
  const out = new Map();
  const ordersPerTab = sizes.map(n => perms([...Array(n).keys()]));
  const combos = ordersPerTab.reduce((acc, list) => acc.flatMap(c => list.map(o => [...c, o])), [[]]);
  for (const combo of combos) {
    const { w } = build();
    const qs = w.tabs.map(t => t.queue.splice(0));
    w.tabs.forEach((t, k) => { for (const idx of combo[k]) { t.queue.push(qs[k][idx]); w.deliver(k, t.queue.length - 1); } });
    w.flush();
    const f = w.saved();
    const key = `rounds=${f.rounds} stars=${f.stars} best=${JSON.stringify(f.best)}`;
    out.set(key, (out.get(key) || 0) + 1);
  }
  return { info: probe.info, out, n: combos.length };
}
function show(title, r) {
  console.log(title);
  console.log('  call results:', JSON.stringify(r.info));
  for (const [k, c] of r.out) console.log(`  ${c}/${r.n} delivery orders -> ${k}`);
}

// (1) TOCTOU: A's round lands between the teacher's last confirming read and the reset write.
show('(1) round saved between reset()\'s final re-read and its write', allOrders(() => {
  const w = world(2, 21);
  const [A, T] = w.tabs;
  listen(A.store, 3); w.flush();
  const info = {};
  const asked = T.store.reload();
  let reads = 0;
  w.hooks.after = (i, m) => {
    if (i === 1 && m === 'getItem' && ++reads === 2) {      // 2nd read inside reset(asked) = last check before writing
      w.hooks.after = null;
      info.studentRound = A.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved;
    }
  };
  const res = T.store.reset(asked);
  info.asked = asked.stars + ' stars'; info.reset = res;
  info.reset = { saved: res.saved, conflict: !!res.conflict };
  return { w, info };
}));
console.log('  M1 expectation: the L2:match round was not in `asked`, so it must survive (or reset must report conflict).\n');

// (2a) ghost round: A's round was overwritten by T's stale write before the teacher confirmed; reset.
show('(2a) overwritten (not yet restored) round, then confirmed reset', allOrders(() => {
  const w = world(2, 22);
  const [A, T] = w.tabs;
  listen(A.store, 3); w.flush();
  const info = {};
  w.hooks.before = (i, m) => { if (i === 1 && m === 'setItem') { w.hooks.before = null; info.ghost = A.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved; } };
  info.teacherRound = T.store.recordRound({ level: 1, activity: 'context', stars: 1, completed: true }).saved;
  const asked = T.store.reload();
  info.asked = asked.stars + '/' + asked.rounds;
  info.reset = T.store.reset(asked).saved;
  return { w, info };
}));
// (2b) identical, except A saves one more round whose write lands just after the reset.
show('(2b) same as (2a) + A saves one more round that lands right after the reset write', allOrders(() => {
  const w = world(2, 22);
  const [A, T] = w.tabs;
  listen(A.store, 3); w.flush();
  const info = {};
  w.hooks.before = (i, m) => { if (i === 1 && m === 'setItem') { w.hooks.before = null; info.ghost = A.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved; } };
  info.teacherRound = T.store.recordRound({ level: 1, activity: 'context', stars: 1, completed: true }).saved;
  w.hooks.before = (i, m) => {
    if (i === 0 && m === 'setItem') {
      w.hooks.before = null;
      const asked = T.store.reload();
      info.asked = asked.stars + '/' + asked.rounds;
      info.reset = T.store.reset(asked).saved;
    }
  };
  info.afterReset = A.store.recordRound({ level: 1, activity: 'flash', completed: true }).saved;
  return { w, info };
}));
console.log('  (2a) deletes the overwritten L2:match round; (2b) keeps it. Only difference: an unrelated later save by A.');
