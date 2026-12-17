// R2 fill for v1 archive: width of the main content column and height of listen activity content
'use strict';
const path = require('path');
const { launch, ensureDir } = require('./lib');
const BASE = process.argv[2] || 'http://127.0.0.1:8090/';
const OUT = ensureDir('C:/Users/User/Desktop/천성재/82. 에이전트 군단 만들기 멀티플렉서 빌드캠프(강사 코난쌤 한준구)/.playwright-mcp/v1-eval');
const R2 = [[1707, 930, 1.5], [1707, 1067, 1.5], [1920, 1080, 1.5], [1280, 800, 1.5], [1180, 820, 1.5], [820, 1180, 1.5]];
const box = page => page.evaluate(() => {
  const els = [...document.querySelectorAll('main *')].filter(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width && r.height && cs.visibility !== 'hidden' && (e.children.length === 0 || /BUTTON|IMG|SVG/.test(e.tagName)); }).map(e => e.getBoundingClientRect());
  const l = Math.min(...els.map(r => r.left)), r = Math.max(...els.map(r => r.right)), t = Math.min(...els.map(r => r.top)), b = Math.max(...els.map(r => r.bottom));
  return { w: +((r - l) / innerWidth).toFixed(3), h: +((b - t) / innerHeight).toFixed(3) };
});
(async () => {
  const out = {};
  for (const [w, h, d] of R2) {
    const { browser, page } = await launch({ width: w, height: h, deviceScaleFactor: d });
    try {
      await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
      const start = await box(page);
      await page.getByRole('button', { name: /소리 확인/ }).first().click();
      await page.getByRole('button', { name: /^네$/ }).first().click();
      try { await page.getByRole('button', { name: /시작하기/ }).first().click({ timeout: 3000 }); } catch (e) {}
      await page.getByRole('button', { name: /레벨 1/ }).first().click();
      await page.getByRole('button', { name: /듣고 고르기/ }).first().click(); await page.waitForTimeout(900);
      const listen = await box(page);
      await page.screenshot({ path: path.join(OUT, `r2fill-listen-${w}x${h}.png`) });
      out[`${w}x${h}`] = { start, listen };
    } catch (e) { out[`${w}x${h}`] = String(e).slice(0, 200); }
    await browser.close();
  }
  console.log(JSON.stringify(out));
})();
