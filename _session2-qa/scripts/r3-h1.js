// H1 (not-allowed repeats -> teacher notice, recheck recovers) + M2 (Hello interrupted by collection)
'use strict';
const { open, wait, closeBrowser } = require('./r3lib');
(async () => {
  const out = {};
  try {
    // H1
    {
      const { ctx, page, log } = await open({ width: 1024, height: 768 });
      await page.waitForTimeout(600);
      await page.evaluate(() => { window.__tts.mode = 'notallowed'; });
      await page.getByRole('button', { name: /소리 확인/ }).first().click();
      await page.waitForTimeout(400);
      const s1 = await page.evaluate(() => ({ status: document.querySelector('.voice-status').textContent, alert: !!document.querySelector('.teacher-alert'), hasEnglish: SWTTS.snapshot().hasEnglish, blocked: SWTTS.snapshot().blocked }));
      await page.getByRole('button', { name: /다시 듣기/ }).first().click();
      await page.waitForTimeout(400);
      const s2 = await page.evaluate(() => ({ alert: !!document.querySelector('.teacher-alert'), alertVisible: !!document.querySelector('.teacher-alert') && document.querySelector('.teacher-alert').offsetParent !== null, tip: (document.querySelector('.teacher-alert__tip') || {}).textContent, yesBtns: [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === '네' && b.offsetParent).length, recheck: [...document.querySelectorAll('button')].some(b => /소리 다시 확인/.test(b.textContent)), focus: document.activeElement.textContent.trim(), hasEnglish: SWTTS.snapshot().hasEnglish }));
      // permission recovers
      await page.evaluate(() => { window.__tts.mode = 'ok'; });
      await page.getByRole('button', { name: /소리 다시 확인/ }).click();
      await page.getByRole('button', { name: /소리 확인/ }).first().click();
      await page.waitForTimeout(500);
      const s3 = await page.evaluate(() => { const y = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '네'); return { yesEnabled: !!y && !y.disabled, alert: !!document.querySelector('.teacher-alert:not([hidden])') && document.querySelector('.teacher-alert').offsetParent !== null }; });
      out.H1 = { afterFirst: s1, afterRetry: s2, afterRecover: s3, errors: log.errors };
      await ctx.close();
    }
    // M2 Hello: interrupted by collection, then return
    {
      const { ctx, page, log } = await open({ width: 1024, height: 768 });
      await page.waitForTimeout(600);
      await page.evaluate(() => { window.__tts.dur = 2500; });
      await page.getByRole('button', { name: /소리 확인/ }).first().click();
      await page.waitForTimeout(300);
      await page.locator('#dex-btn').click();
      await page.waitForTimeout(300);
      const inDex = await page.evaluate(() => ({ status: document.querySelector('.voice-status').textContent, log: window.__tts.log.slice() }));
      await page.evaluate(() => { window.__tts.dur = 150; });
      await page.getByRole('button', { name: /돌아가기/ }).click();
      await page.waitForTimeout(80);
      const justBack = await page.evaluate(() => ({ status: document.querySelector('.voice-status').textContent, log: window.__tts.log.slice() }));
      await page.waitForTimeout(600);
      const later = await page.evaluate(() => { const y = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '네'); return { yesEnabled: !!y && !y.disabled, status: document.querySelector('.voice-status').textContent, log: window.__tts.log.slice() }; });
      out.M2hello = { inDex, justBack, later, errors: log.errors };
      await ctx.close();
    }
  } finally { await closeBrowser(); }
  console.log(JSON.stringify(out, null, 1));
})();
