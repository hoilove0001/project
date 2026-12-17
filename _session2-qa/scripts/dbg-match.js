'use strict';
const { launch } = require('./lib');
const H = require('./scan-v2.js');
(async () => {
  const { browser, page, log } = await launch({ width: 1366, height: 768 });
  page.on('crash', () => console.error('CRASH event'));
  const t = Date.now(); const lap = s => console.error(((Date.now() - t) / 1000).toFixed(1) + 's ' + s);
  await H.toActivities(page); lap('acts');
  await H.startAct(page, '짝 맞추기'); lap('match');
  await H.playMatch(page); lap('played');
  await H.settle(page, 2500);
  lap('result? ' + await page.getByRole('button', { name: /다른 활동/ }).count());
  await browser.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1); });
