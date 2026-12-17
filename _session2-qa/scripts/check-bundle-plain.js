'use strict';
const { launch, overflow } = require('./lib');
const { pathToFileURL } = require('url');
const U = pathToFileURL('C:/Users/User/Desktop/바이브코딩으로 만드는 나의 수업 웹앱/몽글 단어숲 열기.html').href;
(async () => {
  const out = {};
  for (const [w, h] of [[1366, 768], [390, 844]]) for (const q of ['', '?check']) {
    const { browser, page, log } = await launch({ width: w, height: h });
    const failed = []; page.on('requestfailed', r => failed.push(r.url().split('/').pop()));
    await page.goto(U + q, { waitUntil: 'load' }); await page.waitForTimeout(2500);
    const imgs = await page.evaluate(() => [...document.images].map(i => i.complete && i.naturalWidth > 0));
    out[`${w}${q}`] = { console: log.console, pageErrors: log.pageErrors, failed, imgsOk: imgs.filter(Boolean).length + '/' + imgs.length, overflow: (await overflow(page)).horizontal,
      text: (await page.evaluate(() => document.querySelector('main').innerText)).replace(/\s+/g, ' ').slice(0, 110) };
    await browser.close();
  }
  console.log(JSON.stringify(out, null, 1));
})();
