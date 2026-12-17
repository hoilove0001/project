'use strict';
// app.js noteSave() treats every {saved:false} as "storage is failing". A no-op markSeen/setSetting
// caused by another tab's earlier change returns {saved:false} without any storage error.
const { world, listen } = require('./r4-world.js');
const w = world(2, 5);
const [A, B] = w.tabs;
listen(A.store, 3); w.flush();                       // both tabs: saebyeok is fresh
B.store.markSeen('saebyeok');                         // child opens the dex in tab B
// tab A opens the dex before its storage event is processed (app.js:1545-1549)
const fresh = A.store.get().fresh;
const results = fresh.map(id => A.store.markSeen(id));
console.log('A.fresh before =', fresh, ' markSeen results =', JSON.stringify(results));
// toggleSetting (app.js:124-126) with a stale in-memory value
B.store.setSetting('sound', false);
const cur = A.store.get().settings.sound;             // still true in A's memory
console.log('A sees sound =', cur, ' setSetting(sound,', !cur, ') ->', JSON.stringify(A.store.setSetting('sound', !cur)));
console.log('storage writes never failed; noteSave() would still set S.saveFailed = true');
