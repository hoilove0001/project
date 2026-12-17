'use strict';
// Round-4 UI check in real Chromium: teacher reset on ?check (tab B) while a student app tab (tab A) is open.
// A's app store keeps its pre-reset memory; after the reset A writes through the app (header sound button)
// -> the deleted rounds must not come back. Also: the confirm text follows a save made while it is open.
// Usage: node r4-ui-reset.js <base>
const { chromium } = require('playwright-core');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const base = process.argv[2] || 'http://127.0.0.1:8095/';
(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  const A = await ctx.newPage(); const B = await ctx.newPage();
  for (const p of [A, B]) { p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push('console ' + m.text()); }); }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await A.goto(base); await A.evaluate(() => localStorage.clear()); await A.reload(); await wait(300);
  const play = (p, n) => p.evaluate(n => { const s = SWProgress.create(localStorage); const o = []; for (let i = 0; i < n; i++) o.push(s.recordRound({ level: 1, activity: 'listen', stars: 3, completed: true }).saved); return o; }, n);
  const disk = p => p.evaluate(() => { const s = SWProgress.create(localStorage).get(); return { stars: s.stars, rounds: s.rounds, unlocked: s.unlocked.length, sound: s.settings.sound }; });
  const warn = async () => (await B.locator('.reset__warn').textContent().catch(() => 'none')).slice(0, 34);
  const R = {};
  R.seed = await play(A, 2); await wait(200);
  await A.click('#sound-btn'); await wait(200);              // A's app store writes (sound off)
  R.beforeReset = await disk(A);
  await B.goto(base + '?check'); await wait(400);
  await B.getByRole('button', { name: '기록 지우기' }).click();
  R.ask1 = await warn();
  await B.getByRole('button', { name: '네, 기록을 지울게요' }).click(); await wait(300);
  R.msg1 = await B.locator('.reset').innerText().then(t => t.split('\n')[0]);
  R.afterReset = await disk(B);
  await wait(300);
  await A.click('#sound-btn'); await wait(300);              // A writes through its stale app store after the reset
  R.afterStaleTabWrite = await disk(A);
  R.aDexCount = await A.locator('#dex-count, .dex__count, [id*=dex]').first().innerText().catch(() => 'n/a');
  // live update of the confirm text
  await play(A, 1); await wait(300);
  await B.getByRole('button', { name: '기록 지우기' }).click();
  R.ask2 = await warn();
  await play(A, 1); await wait(300);
  R.ask2AfterOtherSave = await warn();
  await B.getByRole('button', { name: '네, 기록을 지울게요' }).click(); await wait(300);
  R.afterReset2 = await disk(B);
  await A.reload(); await B.reload(); await wait(400);
  R.afterReload = await disk(B);
  R.errors = errors;
  console.log(JSON.stringify(R, null, 1));
  await browser.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
