// overflow at 4 sizes, axe, small targets, reduced motion, ?check (M4/L3/M1), L1, L4, M6, file://
'use strict';
const path = require('path');
const { open, axe, closeBrowser, passVoice, getBrowser, FAKE } = require('./r3lib');
const { smallTargets, motionInventory } = require('./lib');
const APP = 'C:/Users/User/Desktop/바이브코딩으로 만드는 나의 수업 웹앱/sightword-app';
const SEED = (stars, extra = '') => `(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
  localStorage.setItem('mongle-wordforest-v1', JSON.stringify({ version: 1, stars: ${stars}, rounds: 1, best: {}, unlocked: [], fresh: [], settings: { sound: true, reduceMotion: false } })); ${extra} } })();`;
const ovf = page => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 ? document.documentElement.scrollWidth : 0);

(async () => {
  const out = { overflow: {}, axe: {}, small: {}, check: {}, errors: {} };
  try {
    // 1) overflow + axe + small targets at 4 sizes (start, sound check, levels, result w/ new friend, collection, friend, check)
    for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1366, 768]]) {
      const { ctx, page, log } = await open({ width: w, height: h, init: [SEED(2)] });
      const k = w + 'x' + h;
      const rec = async (name) => {
        await page.waitForTimeout(350);
        const o = await ovf(page); if (o) out.overflow[name + '@' + k] = o;
        const a = await axe(page); if (a.length) out.axe[name + '@' + k] = a;
        const s = await smallTargets(page); if (s.length) out.small[name + '@' + k] = s;
      };
      try {
        await page.waitForTimeout(800); await rec('start');
        await page.getByRole('button', { name: /소리 확인/ }).first().click(); await page.waitForTimeout(500); await rec('soundcheck');
        await page.getByRole('button', { name: /^네$/ }).first().click();
        await page.locator('.stop__card--level').first().waitFor(); await rec('levels');
        await page.locator('.stop__card--level').first().click();
        await page.locator('.stop__card--act', { hasText: '플래시카드' }).click();
        await page.waitForTimeout(700); await rec('flash');
        for (let i = 0; i < 12; i++) {
          if (await page.evaluate(() => document.body.getAttribute('data-screen')) === 'result') break;
          await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => /다음 카드|끝내기/.test(x.textContent)); return b && !b.disabled; });
          await page.getByRole('button', { name: /다음 카드|끝내기/ }).first().click(); await page.waitForTimeout(200);
        }
        await page.waitForTimeout(1500); await rec('result');
        await page.locator('#dex-btn').click(); await page.waitForTimeout(500); await rec('collection');
        await page.locator('.dex-card').first().click(); await page.waitForTimeout(500); await rec('friend');
        await page.keyboard.press('Escape');
        await page.goto('http://127.0.0.1:8096/?check', { waitUntil: 'load' }); await page.waitForTimeout(1000); await rec('check');
      } catch (e) { out.errors['flow@' + k] = String(e).slice(0, 300); }
      if (log.errors.length || log.external.length) out.errors[k] = log.errors.concat(log.external);
      await ctx.close();
    }

    // 2) ?check: M4 voice refresh keeps focus & neutral, L3 cells, M1 reset conflict
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768, url: 'http://127.0.0.1:8096/?check', init: [SEED(7)] });
      await page.waitForTimeout(1000);
      const test = page.locator('[data-k="test"]');
      await test.click(); await page.waitForTimeout(800);
      const afterTest = await page.evaluate(() => ({ msg: document.getElementById('check-test-msg').textContent, cls: document.getElementById('check-test-msg').className }));
      await test.focus();
      await page.evaluate(() => { window.__voices.push({ name: 'Fake GB', lang: 'en-GB', localService: true, default: false, voiceURI: 'fake-gb' }); window.__fireVoices(); });
      await page.waitForTimeout(300);
      const afterRefresh = await page.evaluate(() => ({ msg: document.getElementById('check-test-msg').textContent, cls: document.getElementById('check-test-msg').className, focus: document.activeElement.getAttribute('data-k'), rows: document.querySelectorAll('#main tbody tr').length }));
      // failing test then reset failures
      await page.evaluate(() => { window.__tts.mode = 'notallowed'; });
      await page.locator('[data-k="test"]').click(); await page.waitForTimeout(800);
      const afterFail = await page.evaluate(() => ({ msg: document.getElementById('check-test-msg').textContent, cls: document.getElementById('check-test-msg').className, retry: !!document.querySelector('[data-k="retry"]'), sel: document.querySelector('#check-voice').parentElement.querySelector('p').textContent }));
      await page.evaluate(() => { window.__tts.mode = 'ok'; });
      const retry = page.locator('[data-k="retry"]');
      let afterRetry = null;
      if (await retry.count()) {
        await retry.click(); await page.waitForTimeout(300);
        afterRetry = await page.evaluate(() => ({ msg: document.getElementById('check-test-msg').textContent, cls: document.getElementById('check-test-msg').className, focus: document.activeElement.getAttribute('data-k') }));
      }
      out.check.M4 = { afterTest, afterRefresh, afterFail, afterRetry };
      out.check.L3 = await page.evaluate(() => [...document.querySelectorAll('td.ok, td.bad')].slice(0, 4).map(td => td.textContent));
      // M1: open confirm, another tab adds a round (simulate by writing storage + storage event), then confirm
      await page.getByRole('button', { name: /기록 지우기/ }).click(); await page.waitForTimeout(200);
      const warn1 = await page.evaluate(() => document.querySelector('.reset__warn').textContent);
      const ctx2page = await ctx.newPage();
      await ctx2page.goto('http://127.0.0.1:8096/', { waitUntil: 'load' });
      await ctx2page.evaluate(() => { const st = SWApp.store.get(); SWApp.store.recordRound({ level: 1, activity: 'listen', stars: 2, completed: true }); return st; });
      await ctx2page.waitForTimeout(200);
      const afterConflict = await page.evaluate(() => ({ text: document.querySelector('.reset').textContent.slice(0, 200), stored: JSON.parse(localStorage.getItem('mongle-wordforest-v1')).stars }));
      const warn2 = await page.evaluate(() => document.querySelector('.reset__warn') ? document.querySelector('.reset__warn').textContent : null);
      // path B: another tab writes between the screen's own check and reset(expected)
      await page.evaluate(() => { const orig = SWApp.store.reset; SWApp.store.reset = function (exp) { SWApp.store.reset = orig; const raw = JSON.parse(localStorage.getItem('mongle-wordforest-v1')); raw.stars += 3; raw.rounds += 1; localStorage.setItem('mongle-wordforest-v1', JSON.stringify(raw)); window.__resetRes = orig.call(SWApp.store, exp); return window.__resetRes; }; });
      await page.getByRole('button', { name: /네, 기록을 지울게요/ }).click(); await page.waitForTimeout(300);
      const afterRaceConflict = await page.evaluate(() => ({ res: window.__resetRes && { saved: window.__resetRes.saved, conflict: window.__resetRes.conflict }, warn: document.querySelector('.reset__warn') ? document.querySelector('.reset__warn').textContent : null, status: (document.querySelector('.reset [role=status]') || {}).textContent, stored: JSON.parse(localStorage.getItem('mongle-wordforest-v1')).stars, focus: document.activeElement.textContent.trim() }));
      await page.getByRole('button', { name: /네, 기록을 지울게요/ }).click(); await page.waitForTimeout(300);
      const afterConfirm = await page.evaluate(() => ({ text: document.querySelector('.reset').textContent.slice(0, 120), stored: localStorage.getItem('mongle-wordforest-v1') }));
      out.check.M1 = { warn1, afterConflict, warn2, afterRaceConflict, afterConfirm };
      out.check.errors = log.errors;
      await ctx.close();
    }

    // 3) M6: result screen updates when another tab adds stars; L1 save notice in open collection
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768, init: [SEED(0)] });
      await page.waitForTimeout(600);
      await passVoice(page);
      await page.locator('.stop__card--level').first().click();
      await page.locator('.stop__card--act', { hasText: '플래시카드' }).click();
      for (let i = 0; i < 12; i++) {
        if (await page.evaluate(() => document.body.getAttribute('data-screen')) === 'result') break;
        await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => /다음 카드|끝내기/.test(x.textContent)); return b && !b.disabled; });
        await page.getByRole('button', { name: /다음 카드|끝내기/ }).first().click(); await page.waitForTimeout(200);
      }
      await page.waitForTimeout(1200);
      const read = () => page.evaluate(() => ({ title: document.querySelector('.dex-progress__title').textContent, text: document.querySelector('.dex-progress__text').textContent, bar: (document.querySelector('.meter__bar') || {}).style ? document.querySelector('.meter__bar').style.width : null, stored: JSON.parse(localStorage.getItem('mongle-wordforest-v1')).stars }));
      const before = await read();
      const p2 = await ctx.newPage();
      await p2.goto('http://127.0.0.1:8096/', { waitUntil: 'load' });
      await p2.evaluate(() => SWApp.store.recordRound({ level: 1, activity: 'match', stars: 3, completed: true }));
      await page.waitForTimeout(400);
      const after = await read();
      await p2.close();
      out.M6 = { before, after };
      // L1: block storage writes, toggle sound in collection (if a switch exists) -> notice changes; unblock -> clears
      await page.locator('#dex-btn').click(); await page.waitForTimeout(400);
      const note = () => page.evaluate(() => { const n = document.querySelector('.dex__save, [class*="save"]'); return n ? n.textContent : '(none)'; });
      const n0 = await note();
      await page.evaluate(() => { window.__origSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
      const sw = page.locator('.dex [role="switch"], .dex input[type="checkbox"], [role="dialog"] [role="switch"]').first();
      let n1 = null, n2 = null;
      if (await sw.count()) {
        await sw.click(); await page.waitForTimeout(200); n1 = await note();
        await page.evaluate(() => { Storage.prototype.setItem = window.__origSet; });
        await sw.click(); await page.waitForTimeout(200); n2 = await note();
      } else n1 = 'no switch in collection';
      out.L1 = { n0, n1, n2 };
      out.errorsM6 = log.errors;
      await ctx.close();
    }

    // 4) L4: images fail to decode at 390x844 -> fallback slot text
    {
      const b = await getBrowser();
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
      await ctx.addInitScript(FAKE);
      await ctx.route('**/*.webp', r => r.fulfill({ status: 200, contentType: 'image/webp', body: Buffer.from('not an image') }));
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', e => errs.push(String(e)));
      await page.goto('http://127.0.0.1:8096/', { waitUntil: 'load' }); await page.waitForTimeout(1000);
      const start = await page.evaluate(() => [...document.querySelectorAll('.img-fallback')].map(f => { const r = f.getBoundingClientRect(); return { cls: f.className, text: f.textContent, w: Math.round(r.width), h: Math.round(r.height), clipped: f.scrollHeight > f.clientHeight + 1 || f.scrollWidth > f.clientWidth + 1 }; }));
      const brokenVisible = await page.evaluate(() => [...document.querySelectorAll('img.is-broken')].map(i => Math.round(i.getBoundingClientRect().width)));
      await page.locator('#dex-btn').click(); await page.waitForTimeout(600);
      const dex = await page.evaluate(() => [...document.querySelectorAll('.img-fallback')].slice(0, 3).map(f => { const r = f.getBoundingClientRect(); return { text: f.textContent, w: Math.round(r.width), h: Math.round(r.height), clipped: f.scrollHeight > f.clientHeight + 1 }; }));
      const a = await axe(page);
      out.L4 = { start, brokenVisible, dex, axe: a, errs };
      await ctx.close();
    }

    // 5) reduced motion: animations on start, result
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768, reducedMotion: 'reduce', init: [SEED(2)] });
      await page.waitForTimeout(800);
      const m0 = await motionInventory(page);
      await passVoice(page);
      await page.locator('.stop__card--level').first().click();
      await page.locator('.stop__card--act', { hasText: '플래시카드' }).click();
      for (let i = 0; i < 12; i++) {
        if (await page.evaluate(() => document.body.getAttribute('data-screen')) === 'result') break;
        await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => /다음 카드|끝내기/.test(x.textContent)); return b && !b.disabled; });
        await page.getByRole('button', { name: /다음 카드|끝내기/ }).first().click(); await page.waitForTimeout(150);
      }
      await page.waitForTimeout(300);
      const m1 = await motionInventory(page);
      out.reduced = { start: m0.filter(a => a.duration > 0).length, result: m1.filter(a => a.duration > 0).length, errors: log.errors };
      await ctx.close();
    }

    // 6) file:// 0 console errors through to a match round start
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768, url: 'file:///' + APP + '/index.html' });
      await page.waitForTimeout(1200);
      await passVoice(page);
      await page.locator('.stop__card--level').first().click();
      await page.locator('.stop__card--act', { hasText: '짝 맞추기' }).click();
      await page.waitForTimeout(800);
      out.file = { errors: log.errors, external: log.external, cards: await page.locator('.mcard').count() };
      await ctx.close();
    }
  } catch (e) { out.crash = String(e).slice(0, 400); } finally { await closeBrowser(); }
  console.log(JSON.stringify(out, null, 1));
})();
