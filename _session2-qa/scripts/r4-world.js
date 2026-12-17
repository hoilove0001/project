'use strict';
// Shared harness: N independent "tabs" (separate vm contexts, separate module instances)
// sharing one storage Map. Storage events are queued per tab and delivered on demand.
const fs = require('fs');
const vm = require('vm');
const APP = 'C:/Users/User/Desktop/바이브코딩으로 만드는 나의 수업 웹앱/sightword-app';
const src = fs.readFileSync(APP + '/js/progress.js', 'utf8');
const script = new vm.Script(src, { filename: 'progress.js' });
const KEY = 'mongle-wordforest-v1';
const Node = require(APP + '/js/progress.js');

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function world(n, seed = 1, initial = null) {
  const R = mulberry32(seed);
  const data = new Map(initial === null ? [] : [[KEY, initial]]);
  const writes = [];
  let clock = 0;
  const hooks = { before: null, after: null }; // (tabIndex, method) => void
  const tabs = [];
  for (let i = 0; i < n; i++) {
    const listeners = [];
    const win = { addEventListener(type, l) { if (type === 'storage') listeners.push(l); } };
    const ctx = { self: win, window: win, crypto: { getRandomValues(arr) { for (let k = 0; k < arr.length; k++) arr[k] = Math.floor(R() * 65536); return arr; } } };
    script.runInNewContext(ctx);
    const tab = { i, listeners, queue: [], closed: false, lastWrite: 0 };
    const area = {
      getItem(k) {
        if (hooks.before) hooks.before(i, 'getItem');
        const v = data.has(k) ? data.get(k) : null;
        if (hooks.after) hooks.after(i, 'getItem');
        return v;
      },
      setItem(k, v) {
        if (hooks.before) hooks.before(i, 'setItem');
        write(i, String(v));
        if (hooks.after) hooks.after(i, 'setItem');
      },
      removeItem(k) {
        if (hooks.before) hooks.before(i, 'removeItem');
        write(i, null);
        if (hooks.after) hooks.after(i, 'removeItem');
      }
    };
    tab.area = area;
    tab.store = win.SWProgress.create(area);
    tabs.push(tab);
  }
  function write(i, v) {
    const before = data.has(KEY) ? data.get(KEY) : null;
    if (v === before) return;
    if (v === null) data.delete(KEY); else data.set(KEY, v);
    clock++;
    tabs[i].lastWrite = clock;
    writes.push({ tab: i, time: clock, oldValue: before, newValue: v });
    for (const t of tabs) if (t.i !== i && !t.closed) t.queue.push({ oldValue: before, newValue: v, time: clock, from: i });
  }
  function deliver(j, idx = 0) {
    const t = tabs[j];
    const [ev] = t.queue.splice(idx, 1);
    for (const l of t.listeners) l({ key: KEY, oldValue: ev.oldValue, newValue: ev.newValue, storageArea: t.area });
    t.store.reload(); // app.js listener
    if (api.onDeliver) api.onDeliver(j, ev);
    return ev;
  }
  function flush(order = 'fifo', limit = 500) {
    let steps = 0;
    for (;;) {
      const pending = tabs.filter(t => t.queue.length && !t.closed);
      if (!pending.length) return steps;
      if (++steps > limit) throw new Error('flush did not settle');
      const t = order === 'random' ? pending[Math.floor(R() * pending.length)] : pending[0];
      const idx = order === 'lifo' ? t.queue.length - 1 : order === 'random' ? Math.floor(R() * t.queue.length) : 0;
      deliver(t.i, idx);
    }
  }
  function saved() { return Node.create({ getItem: () => data.has(KEY) ? data.get(KEY) : null, setItem() {}, removeItem() {} }).get(); }
  const api = { R, data, tabs, writes, hooks, deliver, flush, saved, onDeliver: null, get clock() { return clock; }, raw: () => data.has(KEY) ? data.get(KEY) : null };
  return api;
}

const listen = (s, stars) => s.recordRound({ level: 1, activity: 'listen', stars, completed: true });
module.exports = { world, KEY, Node, listen, mulberry32 };
