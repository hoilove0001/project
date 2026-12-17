// file:// flow, L1 save notice in the open collection, L4 fallback text + axe
'use strict';
const { open, axe, closeBrowser, passVoice, getBrowser, FAKE } = require('./r3lib');
const APP = 'C:/Users/User/Desktop/바이브코딩으로 만드는 나의 수업 웹앱/sightword-app';
const QA = 'C:/Users/User/AppData/Local/Temp/claude/s/200199292220/scratchpad/qa/';
(async () => {
  const out = {};
  try {
    // file://
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768, url: 'file:///' + APP + '/index.html' });
      try {
        await page.waitForTimeout(1200);
        await page.getByRole('button', { name: /소리 확인/ }).first().click();
        await page.waitForTimeout(800);
        out.fileAfterCheck = await page.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' ').slice(0, 300));
        await passVoice(page).catch(async e => { await page.screenshot({ path: QA + 'r3-file-err.png' }); throw e; });
        await page.locator('.stop__card--level').first().click();
        await page.locator('.stop__card--act', { hasText: '짝 맞추기' }).click();
        await page.waitForTimeout(800);
        out.file = { errors: log.errors, external: log.external, cards: await page.locator('.mcard').count() };
      } catch (e) { out.fileErr = String(e).slice(0, 200); out.fileLog = log.errors; }
      await ctx.close();
    }
    // L1
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768 });
      await page.waitForTimeout(800);
      await page.locator('#dex-btn').click(); await page.waitForTimeout(400);
      const note = () => page.evaluate(() => { const n = document.querySelector('.settings__note'); return n ? { text: n.textContent, bad: n.classList.contains('bad') } : null; });
      const n0 = await note();
      await page.evaluate(() => { window.__origSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
      const sound = page.getByRole('button', { name: /효과음/ }).first();
      await sound.click(); await page.waitForTimeout(200);
      const n1 = await note();
      await page.evaluate(() => { Storage.prototype.setItem = window.__origSet; });
      await sound.click(); await page.waitForTimeout(200);
      const n2 = await note();
      out.L1 = { n0, n1, n2, errors: log.errors };
      await ctx.close();
    }
    // L4
    {
      const b = await getBrowser();
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
      await ctx.addInitScript(FAKE);
      await ctx.route('**/*.webp', r => r.fulfill({ status: 200, contentType: 'image/webp', body: Buffer.from('not an image') }));
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', e => errs.push(String(e)));
      await page.goto('http://127.0.0.1:8096/', { waitUntil: 'load' }); await page.waitForTimeout(1000);
      const shown = () => page.evaluate(() => [...document.querySelectorAll('.img-fallback')].filter(f => f.getBoundingClientRect().width).slice(0, 3).map(f => {
        const r = f.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), text: [...f.children].map(c => getComputedStyle(c, '::before').content).join(' '), clipped: f.scrollHeight > f.clientHeight + 1 || f.scrollWidth > f.clientWidth + 1 };
      }));
      out.L4start = await shown();
      out.L4startAxe = await axe(page);
      await page.locator('#dex-btn').click(); await page.waitForTimeout(600);
      out.L4dex = await shown();
      out.L4dexAxe = await axe(page);
      await page.locator('.dex-card').first().click(); await page.waitForTimeout(600);
      out.L4friend = await page.evaluate(() => { const f = document.querySelector('.friend-dialog .img-fallback'); if (!f) return null; const r = f.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), text: [...f.children].map(c => getComputedStyle(c, '::before').content).join(' '), clipped: f.scrollHeight > f.clientHeight + 1 }; });
      out.L4friendAxe = await axe(page);
      await page.screenshot({ path: QA + 'r3-l4-friend.png' });
      out.L4errs = errs;
      await ctx.close();
    }
  } catch (e) { out.crash = String(e).slice(0, 300); } finally { await closeBrowser(); }
  console.log(JSON.stringify(out, null, 1));
})();
