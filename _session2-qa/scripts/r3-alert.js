// axe + overflow + targets on the H1 teacher notice and the hello-cancelled state, 390 and 1366 widths
'use strict';
const { open, axe, closeBrowser } = require('./r3lib');
const { smallTargets } = require('./lib');
(async () => {
  const out = {};
  try {
    for (const [w, h] of [[390, 844], [1366, 768]]) {
      const { ctx, page, log } = await open({ width: w, height: h });
      await page.waitForTimeout(600);
      await page.evaluate(() => { window.__tts.mode = 'notallowed'; });
      await page.getByRole('button', { name: /소리 확인/ }).first().click(); await page.waitForTimeout(300);
      await page.getByRole('button', { name: /다시 듣기/ }).first().click(); await page.waitForTimeout(400);
      out['alert@' + w] = {
        axe: await axe(page), small: await smallTargets(page),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        recheckVisible: await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /소리 다시 확인/.test(x.textContent)); return b ? Math.round(b.getBoundingClientRect().bottom) <= innerHeight : false; })
      };
      // keyboard: Tab reaches [소리 다시 확인]
      let reached = false;
      for (let i = 0; i < 12 && !reached; i++) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => /소리 다시 확인/.test(document.activeElement.textContent)); }
      out['alert@' + w].keyboardReachesRecheck = reached;
      out['errors@' + w] = log.errors;
      await ctx.close();
    }
  } catch (e) { out.crash = String(e).slice(0, 300); } finally { await closeBrowser(); }
  console.log(JSON.stringify(out, null, 1));
})();
