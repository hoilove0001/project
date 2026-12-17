// M2: listen first reading and match sound card interrupted by the collection -> resumed once, then the next action opens
'use strict';
const { open, toActivity, closeBrowser } = require('./r3lib');
(async () => {
  const out = {};
  try {
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768 });
      await page.waitForTimeout(500);
      await page.evaluate(() => { window.__tts.dur = 120; });
      await toActivity(page, '듣고 고르기');
      await page.evaluate(() => { window.__tts.dur = 1500; });
      await page.waitForTimeout(150);
      const n0 = await page.evaluate(() => window.__tts.log.length);
      await page.locator('#dex-btn').click(); await page.waitForTimeout(300);
      await page.evaluate(() => { window.__tts.dur = 120; });
      await page.getByRole('button', { name: /돌아가기/ }).click();
      await page.waitForTimeout(2500);
      out.listen = await page.evaluate((n0) => ({ readsAfterReturn: window.__tts.log.length - n0, optionsEnabled: [...document.querySelectorAll('.option')].every(o => !o.disabled), face: document.querySelector('.play__aside .buddy').getAttribute('data-state') }), n0);
      // second visit after options are ready: no extra reading
      const n1 = await page.evaluate(() => window.__tts.log.length);
      await page.locator('#dex-btn').click(); await page.waitForTimeout(200);
      await page.getByRole('button', { name: /돌아가기/ }).click(); await page.waitForTimeout(600);
      out.listenReadyRevisit = await page.evaluate((n1) => window.__tts.log.length - n1, n1);
      out.errorsListen = log.errors;
      await ctx.close();
    }
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768 });
      await page.waitForTimeout(500);
      await toActivity(page, '짝 맞추기');
      await page.locator('.mcard').first().waitFor();
      const info = await page.evaluate(() => [...document.querySelectorAll('.mcard')].map((b, i) => ({ i, sound: !!b.querySelector('.mcard__front--sound'), word: (b.querySelector('.mcard__word') || {}).textContent || null })));
      const s = info.find(c => c.sound).i;
      await page.evaluate(() => { window.__tts.mode = 'silent'; });
      await page.locator('.mcard').nth(s).click();
      await page.waitForTimeout(200);
      await page.locator('#dex-btn').click(); await page.waitForTimeout(300);
      await page.evaluate(() => { window.__tts.mode = 'ok'; });
      const n0 = await page.evaluate(() => window.__tts.log.length);
      await page.getByRole('button', { name: /돌아가기/ }).click();
      await page.waitForTimeout(1200);
      const w = await page.evaluate(() => window.__tts.log[window.__tts.log.length - 1]);
      out.match = await page.evaluate((n0) => ({ readsAfterReturn: window.__tts.log.length - n0, bubble: document.querySelector('.play__aside .bubble__text').textContent, face: document.querySelector('.play__aside .buddy').getAttribute('data-state') }), n0);
      const wi = info.find(c => !c.sound && c.word === w).i;
      await page.locator('.mcard').nth(wi).click(); await page.waitForTimeout(300);
      out.matchPairAfterResume = await page.evaluate(() => document.querySelectorAll('.mcard.is-done').length);
      out.errorsMatch = log.errors;
      await ctx.close();
    }
    {
      const APP = 'C:/Users/User/Desktop/바이브코딩으로 만드는 나의 수업 웹앱/sightword-app';
      const { ctx, page, log } = await open({ width: 1366, height: 768, url: 'file:///' + APP + '/index.html' });
      await page.waitForTimeout(1000);
      await page.locator('input[type=file]').setInputFiles(APP + '/words.csv');
      await page.waitForTimeout(600);
      await page.getByRole('button', { name: /소리 확인/ }).first().click().catch(() => {});
      await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '네'); return b && !b.disabled; }, null, { timeout: 8000 });
      await page.getByRole('button', { name: /^네$/ }).first().click();
      await page.locator('.stop__card--level').first().click();
      await page.locator('.stop__card--act', { hasText: '짝 맞추기' }).click();
      await page.waitForTimeout(800);
      out.file = { cards: await page.locator('.mcard').count(), errors: log.errors, external: log.external };
      await ctx.close();
    }
  } catch (e) { out.crash = String(e).slice(0, 300); } finally { await closeBrowser(); }
  console.log(JSON.stringify(out, null, 1));
})();
