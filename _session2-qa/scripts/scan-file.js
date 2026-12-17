// file:// open: console errors/warnings for index and ?check, plus 390 overflow on file picker screen
const { launch, overflow } = require('./lib');
const APP = process.argv[2];
(async () => {
  const out = {};
  for (const [w, h] of [[1366, 768], [390, 844]]) for (const q of ['', '?check']) {
    const { browser, page, log } = await launch({ width: w, height: h });
    await page.goto('file:///' + APP.replace(/\\/g, '/') + '/index.html' + q, { waitUntil: 'load' }); await page.waitForTimeout(2500);
    out[`${w}${q}`] = { console: log.console, pageErrors: log.pageErrors, overflow: (await overflow(page)).horizontal, text: (await page.evaluate(() => document.querySelector('main').innerText)).replace(/\s+/g, ' ').slice(0, 120) };
    await browser.close();
  }
  console.log(JSON.stringify(out, null, 1));
})();
