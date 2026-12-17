// Fill-ratio check at the user's real viewport (1707x930 CSS px, DPR 1.5) and fullscreen 1707x1067
const path = require('path');
const { launch } = require('./lib');
const OUT = process.argv[2];
(async () => {
  for (const [w, h, tag] of [[1707, 930, 'maximized'], [1707, 1067, 'fullscreen']]) {
    const { browser, page } = await launch({ width: w, height: h, deviceScaleFactor: 1.5 });
    const fill = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, `scale-${tag}-${name}.png`) });
      return page.evaluate(() => { const m = document.querySelector('.screen') || document.querySelector('main'); const r = m.getBoundingClientRect(); const all = [...document.querySelectorAll('main *')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height); const bottom = Math.max(...all.map(r => r.bottom)); return { contentW: Math.round(r.width), vw: innerWidth, wRatio: +(r.width / innerWidth).toFixed(2), contentBottom: Math.round(bottom), vh: innerHeight, hRatio: +(bottom / innerHeight).toFixed(2) }; }); };
    await page.goto('http://127.0.0.1:8095/', { waitUntil: 'load' });
    const res = { start: await fill('start') };
    await page.getByRole('button', { name: /소리 확인/ }).first().click(); await page.getByRole('button', { name: /^네$/ }).first().click();
    await page.locator('.stop__card--level').first().waitFor(); res.levels = await fill('levels');
    await page.locator('.stop__card--level').first().click(); await page.locator('.stop__card--act').first().waitFor(); res.acts = await fill('acts');
    await page.locator('.stop__card--act', { hasText: '듣고 고르기' }).click(); await page.waitForTimeout(900); res.listen = await fill('listen');
    console.log(tag, JSON.stringify(res));
    await browser.close();
  }
})();
