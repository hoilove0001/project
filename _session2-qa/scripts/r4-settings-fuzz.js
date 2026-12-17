'use strict';
// No resets. Only tab 0 changes settings; all tabs play rounds, open the dex, reload, receive events.
// After all notifications: settings must equal tab 0's last saved values; rounds exact.
const { world } = require('./r4-world.js');
const ACTS = ['flash', 'listen', 'match', 'context'];
function run(seed, tabs) {
  const w = world(tabs, seed);
  const R = w.R;
  const busy = [];
  let depth = 0;
  const lastSaved = { sound: true, reduceMotion: false };
  let savedRounds = 0, unsavedRounds = 0, settingUnsaved = false;
  function hook(i) { if (depth >= 3 || R() >= 0.35) return; const free = w.tabs.filter(t => !busy.includes(t.i)); if (free.length) act(free[Math.floor(R() * free.length)].i); }
  w.hooks.before = hook; w.hooks.after = hook;
  function act(i) {
    const t = w.tabs[i]; depth++; busy.push(i);
    try {
      const x = R();
      if (i === 0 && x < 0.35) {
        const key = R() < 0.5 ? 'sound' : 'reduceMotion';
        const v = !t.store.get().settings[key];
        const res = t.store.setSetting(key, v);
        if (res.saved) lastSaved[key] = v; else settingUnsaved = true;
      } else if (x < 0.7) {
        const res = t.store.recordRound({ level: 1 + Math.floor(R() * 2), activity: ACTS[Math.floor(R() * 4)], stars: 1 + Math.floor(R() * 3), completed: true });
        if (res.saved) savedRounds++; else unsavedRounds++;
      } else if (x < 0.8) {
        const f = t.store.get().fresh; if (f.length) t.store.markSeen(f[0]);
      } else if (t.queue.length) w.deliver(i, Math.floor(R() * t.queue.length));
    } finally { busy.pop(); depth--; }
  }
  for (let s = 0; s < 20; s++) act(Math.floor(R() * tabs));
  w.hooks.before = w.hooks.after = null;
  w.flush('random');
  const f = w.saved();
  const p = [];
  if (!settingUnsaved && (f.settings.sound !== lastSaved.sound || f.settings.reduceMotion !== lastSaved.reduceMotion)) p.push(`SETTING_LOST final=${JSON.stringify(f.settings)} lastSaved=${JSON.stringify(lastSaved)}`);
  if (f.rounds < savedRounds || f.rounds > savedRounds + unsavedRounds) p.push(`ROUNDS final=${f.rounds} saved=${savedRounds} unsaved=${unsavedRounds}`);
  return p;
}
for (const tabs of [2, 3]) {
  const kinds = new Map();
  for (let seed = 1; seed <= 1500; seed++) for (const p of run(seed, tabs)) { const k = p.split(' ')[0]; if (!kinds.has(k)) kinds.set(k, { n: 0, seed, p }); kinds.get(k).n++; }
  console.log(`tabs=${tabs}:`, kinds.size ? [...kinds].map(([k, v]) => `${k} x${v.n} (seed ${v.seed}: ${v.p})`).join('; ') : 'no problems');
}
