'use strict';
// Stored size vs number of page loads. Each page load = a fresh module instance + store
// (as in a browser tab open/reload) that saves at least one change.
const { world, listen } = require('./r4-world.js');
const KB = 20 * 1024;
function grow(perLoad, loads) {
  const w = world(1, 3);
  const vm = require('vm');
  let firstUtf8 = 0, firstUtf16 = 0;
  const marks = {};
  for (let n = 1; n <= loads; n++) {
    // new tab each time: reuse world's storage by creating a new single-tab world on the same data
    const t = world(1, 1000 + n, w.raw());
    perLoad(t.tabs[0].store, n);
    w.data.set('mongle-wordforest-v1', t.raw());
    const raw = w.raw();
    const u8 = Buffer.byteLength(raw, 'utf8'), u16 = raw.length * 2;
    if (!firstUtf8 && u8 > KB) firstUtf8 = n;
    if (!firstUtf16 && u16 > KB) firstUtf16 = n;
    if ([100, 365, 1095, 1460, 1825, 2190].includes(n)) marks[n] = { utf8: u8, utf16: u16 };
  }
  return { firstUtf8, firstUtf16, marks };
}
console.log('1 round per page load      :', JSON.stringify(grow((s) => listen(s, 2), 2200)));
console.log('dex only (markSeen/setting):', JSON.stringify(grow((s, n) => s.setSetting('sound', n % 2 === 0), 2200)));
console.log('12 rounds x3 stars per load:', JSON.stringify(grow((s) => { for (let i = 0; i < 12; i++) listen(s, 3); }, 1200)));
