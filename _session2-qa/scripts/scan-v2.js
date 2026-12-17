// Round-N measurement for Mongle v2: flows, axe, targets, overflow, keyboard, reduced motion, silent TTS, blocked storage
'use strict';
const path = require('path');
const fs = require('fs');
const { launch, axe, smallTargets, overflow, motionInventory, ensureDir } = require('./lib');
const BASE = process.argv[2] || 'http://127.0.0.1:8095/';
const ROUND = process.argv[3] || 'r1';
const OUT = ensureDir(`C:/Users/User/Desktop/바이브코딩으로 만드는 나의 수업 웹앱/_session2-qa/screenshots/v2-eval-${ROUND}`);
const VIEWS = (process.env.VIEWS ? JSON.parse(process.env.VIEWS) : [[1707, 930, 1.5], [1707, 1067, 1.5], [1920, 1080, 1], [1366, 768, 1], [1280, 800, 1], [1180, 820, 2], [1024, 768, 1], [820, 1180, 2], [768, 1024, 1], [390, 844, 3]]);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const report = { base: BASE, flows: {}, axe: [], small: {}, overflow: {}, console: [], pageErrors: [], external: [], keyboard: {}, reduced: {}, silent: {}, storage: {}, firstLoad: {} };

async function btn(page, re, timeout = 8000) {
  const b = page.getByRole('button', { name: re }).first();
  await b.waitFor({ state: 'visible', timeout });
  return b;
}
async function click(page, re, timeout) { const b = await btn(page, re, timeout); await b.click(); }
async function settle(page, ms = 450) { await page.waitForTimeout(ms); }
async function lastSpoken(page) { return page.evaluate(() => window.__ttsLog[window.__ttsLog.length - 1] || ''); }

async function toLevels(page) {
  await page.goto(BASE, { waitUntil: 'load' });
  await click(page, /소리 확인/);
  await click(page, /^네$/);
  try { await click(page, /시작하기/, 2500); } catch (e) {}
  await page.locator('.stop__card--level').first().waitFor({ timeout: 8000 });
}
async function toActivities(page, level = 1) {
  await toLevels(page);
  await page.locator('.stop__card--level').nth(level - 1).click();
  await page.locator('.stop__card--act').first().waitFor({ timeout: 8000 });
  await settle(page, 300);
}
async function startAct(page, name) {
  await page.locator('.stop__card--act', { hasText: name }).first().click();
  await settle(page, 900);
}

async function playFlash(page, onFirst) {
  for (let i = 0; i < 10; i++) {
    const next = page.getByRole('button', { name: /다음 카드|끝내기/ }).first();
    await next.waitFor({ timeout: 8000 });
    await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => /다음 카드|끝내기/.test(x.textContent)); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true'; }, null, { timeout: 8000 }).catch(() => {});
    if (i === 0 && onFirst) await onFirst();
    await next.click();
    await settle(page, 500);
  }
}
async function playListen(page, { wrongFirst = 0, onFirst } = {}) {
  for (let i = 0; i < 10; i++) {
    await page.waitForFunction(() => { const o = document.querySelector('.option'); return o && !o.disabled; }, null, { timeout: 10000 });
    await settle(page, 200);
    const word = await lastSpoken(page);
    if (i === 0 && onFirst) await onFirst();
    if (i < wrongFirst) {
      const wrong = page.locator('.option').filter({ hasNotText: new RegExp('^' + esc(word) + '$') }).first();
      await wrong.click(); await settle(page, 300);
      if (i === 0 && onFirst) await onFirst('wrong');
    }
    await page.locator('.option').filter({ hasText: new RegExp('^\\s*' + esc(word) + '\\s*$') }).first().click();
    await settle(page, 1700);
  }
}
async function playMatch(page, { onFirst } = {}) {
  // Memory strategy: flip cards one by one, remember words of word cards and sound cards (from TTS log)
  let guard = 0;
  const known = {}; // word -> [indices]
  let shot = false;
  while (guard++ < 60) {
    const state = await page.evaluate(() => [...document.querySelectorAll('.mcard')].map((c, i) => ({ i, done: c.classList.contains('is-done'), up: c.classList.contains('is-up') || c.classList.contains('is-flipped') })));
    if (!state.length) break;
    const remaining = state.filter(s => !s.done);
    if (!remaining.length) break;
    // find a known pair among remaining
    let pair = null;
    for (const w of Object.keys(known)) { const idx = known[w].filter(i => remaining.some(r => r.i === i)); if (idx.length >= 2) { pair = idx.slice(0, 2); break; } }
    const unknown = remaining.filter(r => !Object.values(known).flat().includes(r.i));
    const seq = pair || [unknown[0] && unknown[0].i, unknown[1] && unknown[1].i].filter(x => x !== undefined);
    if (!seq.length) break;
    for (const i of seq) {
      const before = await page.evaluate(() => window.__ttsLog.length);
      await page.locator('.mcard').nth(i).click();
      await settle(page, 450);
      const w = await page.evaluate((i) => { const c = document.querySelectorAll('.mcard')[i]; const e = c.querySelector('.mcard__word'); return e ? e.textContent.trim() : null; }, i);
      const after = await page.evaluate(() => window.__ttsLog.length);
      const word = w || (after > before ? await lastSpoken(page) : null);
      if (word) { known[word] = known[word] || []; if (!known[word].includes(i)) known[word].push(i); }
      if (!shot && onFirst) { await onFirst(); shot = true; }
    }
    await settle(page, 1300);
  }
}
async function playContext(page, { onFirst } = {}) {
  for (let i = 0; i < 10; i++) {
    await page.waitForFunction(() => { const o = document.querySelector('.chip-word'); return o && !o.disabled; }, null, { timeout: 10000 });
    await settle(page, 250);
    if (i === 0 && onFirst) await onFirst();
    const n = await page.locator('.chip-word').count();
    for (let k = 0; k < n; k++) {
      const c = page.locator('.chip-word').nth(k);
      if ((await c.getAttribute('aria-disabled')) === 'true') continue;
      await c.click(); await settle(page, 500);
      const solved = await page.evaluate(() => !!document.querySelector('.chip-word.is-correct, .blank.is-filled, .is-solved'));
      if (solved) break;
    }
    if (i === 0 && onFirst) await onFirst('solved');
    const next = page.getByRole('button', { name: /다음 편지|끝내기/ }).first();
    await next.waitFor({ timeout: 8000 });
    await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => /다음 편지|끝내기/.test(x.textContent)); return b && !b.disabled; }, null, { timeout: 8000 }).catch(() => {});
    await next.click();
    await settle(page, 500);
  }
}

async function measure(page, w, name) {
  await settle(page, 350);
  await page.screenshot({ path: path.join(OUT, `${name}-${w}.png`) });
  report.overflow[`${name}@${w}`] = await overflow(page);
  const s = await smallTargets(page);
  if (s.length) report.small[`${name}@${w}`] = s;
  report.axe.push(await axe(page, name + '@' + w));
}

async function viewportPass(w, h, dpr = 1) {
  const { browser, page, log } = await launch({ width: w, height: h, deviceScaleFactor: dpr });
  const flows = {};
  try {
    await page.goto(BASE, { waitUntil: 'load' }); await settle(page, 900);
    await measure(page, w, '01-start');
    await click(page, /소리 확인/); await settle(page, 400);
    await measure(page, w, '02-soundcheck');
    await click(page, /^네$/);
    try { await click(page, /시작하기/, 2500); } catch (e) {}
    await page.locator('.stop__card--level').first().waitFor({ timeout: 8000 });
    await measure(page, w, '03-levels');
    await page.locator('.stop__card--level').first().click();
    await page.locator('.stop__card--act').first().waitFor({ timeout: 8000 }); await settle(page, 300);
    await measure(page, w, '04-activities');
    // flash
    await startAct(page, '플래시카드');
    await playFlash(page, () => measure(page, w, '05-flash'));
    await settle(page, 1500); await measure(page, w, '06-result-flash'); flows.flash = await page.evaluate(() => document.querySelector('main').innerText.slice(0, 200));
    await click(page, /다른 활동/); await settle(page, 600);
    // listen with 2 wrong
    await startAct(page, '듣고 고르기');
    await playListen(page, { wrongFirst: 2, onFirst: (k) => measure(page, w, k ? '08-listen-wrong' : '07-listen') });
    await settle(page, 2000); await measure(page, w, '09-result-listen'); flows.listen = await page.evaluate(() => document.querySelector('main').innerText.slice(0, 300));
    await click(page, /다른 활동/); await settle(page, 600);
    await startAct(page, '짝 맞추기');
    await playMatch(page, { onFirst: () => measure(page, w, '10-match') });
    await settle(page, 2000); await measure(page, w, '11-result-match'); flows.match = await page.evaluate(() => document.querySelector('main').innerText.slice(0, 300));
    await click(page, /다른 활동/); await settle(page, 600);
    await startAct(page, '문맥 학습');
    await playContext(page, { onFirst: (k) => measure(page, w, k ? '13-context-solved' : '12-context') });
    await settle(page, 2000); await measure(page, w, '14-result-context'); flows.context = await page.evaluate(() => document.querySelector('main').innerText.slice(0, 300));
    await page.locator('#dex-btn').click(); await settle(page, 700);
    await measure(page, w, '15-collection');
    const friend = page.locator('.dex__card, .friend-card, [class*="dex"] button').first();
    try { await friend.click({ timeout: 3000 }); await settle(page, 500); await measure(page, w, '16-friend'); await page.keyboard.press('Escape'); } catch (e) { flows.friendErr = String(e).slice(0, 120); }
    await page.goto(BASE + '?check', { waitUntil: 'load' }); await settle(page, 1500);
    await measure(page, w, '17-check');
  } catch (e) { flows.error = String(e && e.stack || e).slice(0, 500); await page.screenshot({ path: path.join(OUT, `ERR-${w}.png`) }); }
  report.flows[w] = flows;
  report.console.push(...log.console.map(x => `${w}: ${x}`));
  report.pageErrors.push(...log.pageErrors.map(x => `${w}: ${x}`));
  report.external.push(...log.external);
  await browser.close();
}

// Keyboard-only: start -> level 1 -> listen round -> result, using Tab/Enter only
async function keyboardPass() {
  const { browser, page, log } = await launch({ width: 1366, height: 768 });
  const k = { steps: [], focusInvisible: [], ok: false };
  const focusInfo = () => page.evaluate(() => {
    const a = document.activeElement; if (!a || a === document.body) return { tag: 'body' };
    const cs = getComputedStyle(a); const r = a.getBoundingClientRect();
    const visible = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
    // obscured check: element at center is the focused element or its descendant
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const top = document.elementFromPoint(Math.max(0, Math.min(innerWidth - 1, cx)), Math.max(0, Math.min(innerHeight - 1, cy)));
    return { tag: a.tagName, text: (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 30), visible, obscured: !(top && (a === top || a.contains(top) || top.contains(a))), inView: r.bottom > 0 && r.top < innerHeight };
  });
  async function tabTo(re, max = 60) {
    for (let n = 0; n < max; n++) {
      await page.keyboard.press('Tab'); await page.waitForTimeout(60);
      const f = await focusInfo();
      if (f.tag !== 'body' && !f.visible) k.focusInvisible.push(f.text || f.tag);
      if (re.test(f.text)) { k.steps.push(`${re} after ${n + 1} tabs${f.obscured ? ' (OBSCURED)' : ''}`); return true; }
    }
    k.steps.push(`${re} NOT REACHED`); return false;
  }
  try {
    await page.goto(BASE, { waitUntil: 'load' }); await settle(page, 900);
    if (!await tabTo(/소리 확인/)) throw new Error('sound');
    await page.keyboard.press('Enter'); await settle(page, 600);
    if (!await tabTo(/^네$/)) throw new Error('yes');
    await page.keyboard.press('Enter'); await settle(page, 600);
    if (await page.getByRole('button', { name: /시작하기/ }).count()) { await tabTo(/시작하기/); await page.keyboard.press('Enter'); await settle(page, 600); }
    if (!await tabTo(/레벨 1/)) throw new Error('level');
    await page.keyboard.press('Enter'); await settle(page, 1200);
    if (!await tabTo(/듣고 고르기/)) throw new Error('listen');
    await page.keyboard.press('Enter'); await settle(page, 1200);
    for (let i = 0; i < 10; i++) {
      await page.waitForFunction(() => { const o = document.querySelector('.option'); return o && !o.disabled; }, null, { timeout: 10000 });
      const word = await lastSpoken(page);
      if (!await tabTo(new RegExp('^\\s*' + esc(word) + '\\s*$'), 25)) throw new Error('option ' + word);
      await page.keyboard.press('Enter'); await settle(page, 1800);
    }
    await settle(page, 1500);
    k.ok = await page.getByRole('button', { name: /다시 하기/ }).count() > 0;
    // match by keyboard: just verify cards reachable and flippable with Enter
    await tabTo(/다른 활동/); await page.keyboard.press('Enter'); await settle(page, 1000);
    if (await tabTo(/짝 맞추기/)) { await page.keyboard.press('Enter'); await settle(page, 1200);
      const before = await page.evaluate(() => window.__ttsLog.length);
      await page.keyboard.press('Tab'); for (let n = 0; n < 15; n++) { const f = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('mcard')); if (f) break; await page.keyboard.press('Tab'); }
      await page.keyboard.press('Enter'); await settle(page, 600);
      k.matchCardFlipByKeyboard = await page.evaluate(() => document.querySelectorAll('.mcard.is-up, .mcard.is-flipped, .mcard[aria-pressed="true"]').length > 0) || (await page.evaluate(() => window.__ttsLog.length)) > before;
    }
    // context by keyboard
    await page.goto(BASE, { waitUntil: 'load' }); await settle(page, 800);
  } catch (e) { k.error = String(e).slice(0, 200); await page.screenshot({ path: path.join(OUT, 'ERR-keyboard.png') }); }
  k.focusInvisible = [...new Set(k.focusInvisible)];
  report.keyboard = k;
  report.pageErrors.push(...log.pageErrors.map(x => `kbd: ${x}`));
  await browser.close();
}

async function reducedPass() {
  const { browser, page, log } = await launch({ width: 1366, height: 768, reducedMotion: 'reduce' });
  const r = {};
  try {
    await toActivities(page);
    r.htmlClass = await page.evaluate(() => document.documentElement.className);
    await startAct(page, '듣고 고르기');
    await page.waitForFunction(() => { const o = document.querySelector('.option'); return o && !o.disabled; }, null, { timeout: 10000 });
    const word = await lastSpoken(page);
    await page.locator('.option').filter({ hasText: new RegExp('^\\s*' + esc(word) + '\\s*$') }).first().click();
    await page.waitForTimeout(60);
    r.animsAfterCorrect = await motionInventory(page);
    r.particles = await page.evaluate(() => document.querySelectorAll('.particle, .burst, [class*="particle"]').length);
  } catch (e) { r.error = String(e).slice(0, 200); }
  // normal motion for comparison + durations inventory
  const n = await launch({ width: 1366, height: 768 });
  try {
    await toActivities(n.page);
    await startAct(n.page, '듣고 고르기');
    await n.page.waitForFunction(() => { const o = document.querySelector('.option'); return o && !o.disabled; }, null, { timeout: 10000 });
    const word = await lastSpoken(n.page);
    await n.page.locator('.option').filter({ hasText: new RegExp('^\\s*' + esc(word) + '\\s*$') }).first().click();
    await n.page.waitForTimeout(60);
    r.normalAnimsAfterCorrect = await motionInventory(n.page);
  } catch (e) { r.normalError = String(e).slice(0, 200); }
  await n.browser.close();
  report.reduced = r;
  report.pageErrors.push(...log.pageErrors.map(x => `reduced: ${x}`));
  await browser.close();
}

async function silentPass() {
  // real headless Chrome speech (no fake): must not hang; should show teacher notice or allow flow
  const { browser, page, log } = await launch({ width: 1024, height: 768, fakeTts: false });
  const s = {};
  try {
    await page.goto(BASE, { waitUntil: 'load' });
    const t0 = Date.now();
    await page.waitForTimeout(4500);
    s.after4500 = (await page.evaluate(() => document.querySelector('main').innerText)).slice(0, 200);
    const b = page.getByRole('button', { name: /소리 확인/ });
    if (await b.count()) { await b.first().click(); await page.waitForTimeout(20000); s.afterClick20s = (await page.evaluate(() => document.querySelector('main').innerText)).slice(0, 200); }
    s.voices = await page.evaluate(() => speechSynthesis.getVoices().length);
    await page.screenshot({ path: path.join(OUT, 'silent-1024.png') });
  } catch (e) { s.error = String(e).slice(0, 200); }
  s.console = log.console.slice(0, 5); s.pageErrors = log.pageErrors.slice(0, 5);
  report.silent = s;
  await browser.close();
}

async function storagePass() {
  const { browser, page, log } = await launch({ width: 1366, height: 768, blockStorage: true });
  const s = {};
  try {
    await toActivities(page);
    await startAct(page, '듣고 고르기');
    await playListen(page, {});
    await settle(page, 2000);
    s.reachedResult = await page.getByRole('button', { name: /다시 하기/ }).count() > 0;
    s.text = (await page.evaluate(() => document.querySelector('main').innerText)).slice(0, 160);
  } catch (e) { s.error = String(e).slice(0, 200); }
  s.pageErrors = log.pageErrors.slice(0, 5); s.console = log.console.slice(0, 5);
  report.storage = s;
  await browser.close();
}

async function firstLoadBytes() {
  const { browser, page } = await launch({ width: 390, height: 844 });
  const sizes = [];
  page.on('response', async r => { try { const b = await r.body(); sizes.push({ url: r.url().replace(BASE, ''), type: r.request().resourceType(), bytes: b.length }); } catch (e) {} });
  await page.goto(BASE, { waitUntil: 'networkidle' }); await settle(page, 1000);
  const img = sizes.filter(s => s.type === 'image').reduce((a, s) => a + s.bytes, 0);
  report.firstLoad = { imageBytes: img, totalBytes: sizes.reduce((a, s) => a + s.bytes, 0), images: sizes.filter(s => s.type === 'image').map(s => `${s.url} ${s.bytes}`) };
  await browser.close();
}

module.exports = { btn, click, settle, lastSpoken, toLevels, toActivities, startAct, playFlash, playListen, playMatch, playContext };
if (require.main === module) (async () => {
  const only = process.argv[4];
  if (!only || only === 'views') for (const [w, h, d] of VIEWS) await viewportPass(w, h, d);
  if (!only || only === 'kbd') await keyboardPass();
  if (!only || only === 'reduced') await reducedPass();
  if (!only || only === 'silent') await silentPass();
  if (!only || only === 'storage') await storagePass();
  if (!only || only === 'load') await firstLoadBytes();
  fs.writeFileSync(path.join(OUT, `report${only ? '-' + only : ''}.json`), JSON.stringify(report, null, 1));
  console.log('FLOWS', JSON.stringify(report.flows).slice(0, 1500));
  console.log('AXE', report.axe.map(a => `${a.label}: ${a.violations.map(v => `${v.id}(${v.impact},${v.nodes})`).join(' ') || '0'}`).join(' | '));
  console.log('SMALL', JSON.stringify(Object.fromEntries(Object.entries(report.small).map(([k, v]) => [k, v.map(x => `${x.el}[${x.text}] ${x.w}x${x.h}`).slice(0, 4)]))).slice(0, 1500));
  console.log('OVERFLOW', Object.entries(report.overflow).filter(([k, v]) => v.horizontal).map(([k, v]) => `${k}:${v.scrollWidth}`).join(', ') || 'none');
  console.log('CONSOLE', report.console.length, JSON.stringify(report.console.slice(0, 6)));
  console.log('PAGEERR', report.pageErrors.length, JSON.stringify(report.pageErrors.slice(0, 4)).slice(0, 800));
  console.log('EXTERNAL', report.external.length, report.external.slice(0, 3));
  console.log('KEYBOARD', JSON.stringify(report.keyboard));
  console.log('REDUCED', JSON.stringify({ cls: report.reduced.htmlClass, particles: report.reduced.particles, reducedAnims: (report.reduced.animsAfterCorrect || []).length, normalAnims: (report.reduced.normalAnimsAfterCorrect || []).map(a => `${a.name}:${a.duration}`), err: report.reduced.error }).slice(0, 1200));
  console.log('SILENT', JSON.stringify(report.silent).slice(0, 900));
  console.log('STORAGE', JSON.stringify(report.storage).slice(0, 600));
  console.log('FIRSTLOAD', JSON.stringify(report.firstLoad).slice(0, 900));
})().catch(e => { console.error('SCAN FAIL', e); process.exit(1); });
