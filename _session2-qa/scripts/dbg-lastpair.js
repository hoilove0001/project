'use strict';
const { launch } = require('./lib');
const H = require('./scan-v2.js');
(async () => {
  const { browser, context, page, log } = await launch({ width: 1366, height: 768 });
  page.on('crash', () => console.error('CRASH event'));
  page.on('console', m => { if (/ARM|DBG/.test(m.text())) console.error(m.text()); });
  await context.addInitScript(() => {
    const arm = () => {
      const mo = new MutationObserver(() => {
        const cards = document.querySelectorAll('.mcard');
        if (cards.length && [...cards].every(c => c.classList.contains('is-done')) && !window.__armed) {
          window.__armed = Date.now();
          console.log('ARM all done');
        }
      });
      mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
    };
    arm();
  });
  const t = Date.now(); const lap = s => console.error(((Date.now() - t) / 1000).toFixed(1) + 's ' + s);
  await H.toActivities(page); lap('acts');
  await H.startAct(page, '짝 맞추기'); lap('match');
  await H.playMatch(page); lap('played');
  await H.settle(page, 2500);
  lap('result? ' + await page.getByRole('button', { name: /다른 활동/ }).count());
  console.error(JSON.stringify(log.pageErrors).slice(0, 300));
  await browser.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1); });
