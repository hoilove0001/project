// Scan v1 archive with the same instruments as v2 (axe, targets, overflow, console, external requests, screenshots)
'use strict';
const path = require('path');
const fs = require('fs');
const { launch, axe, smallTargets, overflow, ensureDir } = require('./lib');
const BASE = process.argv[2] || 'http://127.0.0.1:8090/';
const OUT = ensureDir(process.argv[3] || 'C:/Users/User/Desktop/천성재/82. 에이전트 군단 만들기 멀티플렉서 빌드캠프(강사 코난쌤 한준구)/.playwright-mcp/v1-eval');
const VIEWS = [[1366, 768], [1024, 768], [768, 1024], [390, 844]];

async function clickText(page, re, timeout = 8000) {
  const b = page.getByRole('button', { name: re }).first();
  await b.waitFor({ state: 'visible', timeout });
  await b.click();
}

async function toActivities(page) {
  await page.goto(BASE, { waitUntil: 'load' });
  await clickText(page, /소리 확인/);
  await clickText(page, /^네$/);
  try { await clickText(page, /시작하기/, 3000); } catch (e) {}
}

(async () => {
  const report = { base: BASE, screens: [], axe: [], small: {}, overflow: {}, console: [], pageErrors: [], external: [] };
  for (const [w, h] of VIEWS) {
    const { browser, page, log } = await launch({ width: w, height: h });
    const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, `${name}-${w}x${h}.png`) }); report.overflow[`${name}@${w}`] = await overflow(page); const s = await smallTargets(page); if (s.length) report.small[`${name}@${w}`] = s; if (w === 1366) report.axe.push(await axe(page, name)); };
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await shot('start');
    await toActivities(page);
    await page.waitForTimeout(500);
    await shot('levels');
    await clickText(page, /레벨 1/);
    await shot('activities');
    await clickText(page, /듣고 고르기/);
    await page.waitForTimeout(700);
    await shot('listen');
    // play the round answering correctly
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(500);
      const word = await page.evaluate(() => window.__ttsLog[window.__ttsLog.length - 1]);
      const btn = page.locator('button.en, button .en').filter({ hasText: new RegExp('^' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).first();
      try { await btn.click({ timeout: 3000 }); } catch (e) { const b2 = page.getByRole('button', { name: new RegExp('^' + word + '$') }).first(); await b2.click({ timeout: 3000 }); }
      await page.waitForTimeout(900);
      try { await clickText(page, /다음|끝내기/, 2500); } catch (e) {}
    }
    await page.waitForTimeout(800);
    await shot('result');
    await page.goto(BASE + '?check', { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await shot('check');
    report.console.push(...log.console.map(x => `${w}: ${x}`));
    report.pageErrors.push(...log.pageErrors);
    report.external.push(...log.external);
    await browser.close();
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  const ax = report.axe.map(a => `${a.label}: ${a.violations.map(v => `${v.id}(${v.impact},${v.nodes})`).join(' ') || '0'}`);
  console.log('AXE\n' + ax.join('\n'));
  console.log('SMALL', JSON.stringify(Object.fromEntries(Object.entries(report.small).map(([k, v]) => [k, v.length]))));
  console.log('SMALL sample', JSON.stringify(Object.values(report.small)[0] || []).slice(0, 600));
  console.log('OVERFLOW', Object.entries(report.overflow).filter(([k, v]) => v.horizontal).map(([k]) => k).join(', ') || 'none');
  console.log('CONSOLE', report.console.length, report.console.slice(0, 5));
  console.log('PAGEERR', report.pageErrors.length, report.pageErrors.slice(0, 3));
  console.log('EXTERNAL', report.external.length);
})().catch(e => { console.error('SCAN FAIL', e); process.exit(1); });
