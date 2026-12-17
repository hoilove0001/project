const { launch, axe } = require('./lib');
(async () => {
  for (const [w,h] of [[390,844],[768,1024],[1024,768]]) {
    const { browser, page } = await launch({ width: w, height: h });
    await page.goto('http://127.0.0.1:8095/?check', { waitUntil: 'load' }); await page.waitForTimeout(1500);
    const a = await axe(page, 'check@' + w);
    console.log(a.label, a.violations.map(v => v.id + '(' + v.impact + ')').join(' ') || '0');
    await browser.close();
  }
  const { browser, page, log } = await launch({ width: 1366, height: 768 });
  const f = 'file:///C:/Users/User/Desktop/바이브코딩으로 만드는 나의 수업 웹앱/sightword-app/index.html';
  await page.goto(f, { waitUntil: 'load' }); await page.waitForTimeout(2000);
  console.log('file:// console', JSON.stringify(log.console.slice(0, 4)), 'pageErrors', log.pageErrors.length);
  await browser.close();
})();
