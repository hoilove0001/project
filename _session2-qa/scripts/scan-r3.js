// Round-3 targeted checks: M7 start span, M8 result buttons, M9 image resolution, H1 permission-denied, H3 last-pair replay failure
// usage: node scan-r3.js <base> <roundTag> [part]
'use strict';
const path = require('path');
const fs = require('fs');
const { launch, ensureDir } = require('./lib');
const BASE = process.argv[2] || 'http://127.0.0.1:8095/';
const OUT = ensureDir(`C:/Users/User/Desktop/바이브코딩으로 만드는 나의 수업 웹앱/_session2-qa/screenshots/v2-eval-${process.argv[3] || 'r3'}`);
const PART = process.argv[4] || 'all';
const H = require('./scan-v2.js');
const R2 = [[1707, 930, 1.5], [1707, 1067, 1.5], [1920, 1080, 1.5], [1280, 800, 1.5], [1180, 820, 1.5], [820, 1180, 1.5]];
const out = {};

// Switchable failure: window.__failTts = 'not-allowed' makes every speak() error out.
const FAIL_PATCH = `(() => { const wait = () => { const s = window.speechSynthesis; if (!s || !s.speak) return setTimeout(wait, 5);
  const orig = s.speak.bind(s);
  s.speak = function (u) { if (window.__failTts) { (window.__ttsLog || []).push('FAIL:' + u.text); setTimeout(() => { u.onerror && u.onerror({ error: window.__failTts, utterance: u }); }, 20); return; } return orig(u); }; };
  wait(); })();`;

async function span(page) {
  return page.evaluate(() => {
    const body = document.querySelector('.start__body');
    if (!body) return null;
    const kids = [...body.children].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    const l = Math.min(...kids.map(r => r.left)), r = Math.max(...kids.map(r => r.right));
    return { spanPx: Math.round(r - l), ratio: +((r - l) / innerWidth).toFixed(3) };
  });
}
async function buttonsBottom(page) {
  return page.evaluate(() => {
    const bs = [...document.querySelectorAll('main button, main a')].filter(b => /도감|처음으로|다시 하기|다른 활동|한 판 더/.test(b.textContent) && b.getBoundingClientRect().width);
    return { vh: innerHeight, scrollY: scrollY, items: bs.map(b => ({ t: b.textContent.trim().slice(0, 12), bottom: Math.round(b.getBoundingClientRect().bottom) })), maxBottom: Math.max(...bs.map(b => Math.round(b.getBoundingClientRect().bottom))) };
  });
}
async function imgRes(page, label) {
  return page.evaluate((label) => [...document.querySelectorAll('img')].filter(i => i.getBoundingClientRect().width > 0 && i.complete).map(i => {
    const w = i.getBoundingClientRect().width; const need = Math.ceil(w * devicePixelRatio);
    const src = (i.currentSrc || i.src).split('/').pop(); const filePx = /-256\.webp/.test(src) ? 256 : 512; return { label, src, shownCss: Math.round(w), need, filePx, short: filePx < need && filePx < 512, over512: need > 512 };
  }), label);
}

async function layoutPart() {
  out.start = {}; out.result = {}; out.images = [];
  for (const [w, h, d] of R2) {
    const { browser, page } = await launch({ width: w, height: h, deviceScaleFactor: d });
    try {
      await page.goto(BASE, { waitUntil: 'load' }); await H.settle(page, 900);
      out.start[`${w}x${h}`] = await span(page);
      out.images.push(...(await imgRes(page, `start@${w}x${h}`)).filter(x => x.short));
      await page.screenshot({ path: path.join(OUT, `r3-start-${w}x${h}.png`) });
      await H.click(page, /소리 확인/); await H.click(page, /^네$/);
      try { await H.click(page, /시작하기/, 2500); } catch (e) {}
      await page.locator('.stop__card--level').first().click();
      await page.locator('.stop__card--act').first().waitFor(); await H.settle(page, 300);
      await H.startAct(page, '플래시카드');
      out.images.push(...(await imgRes(page, `flash@${w}x${h}`)).filter(x => x.short));
      await H.playFlash(page);
      await H.settle(page, 1600);
      out.result[`${w}x${h} flash(10 review)`] = await buttonsBottom(page);
      await page.screenshot({ path: path.join(OUT, `r3-result-flash-${w}x${h}.png`) });
      await H.click(page, /다른 활동/); await H.settle(page, 600);
      await H.startAct(page, '짝 맞추기');
      await H.playMatch(page);
      await H.settle(page, 2200);
      out.result[`${w}x${h} match(new friend)`] = await buttonsBottom(page);
      out.images.push(...(await imgRes(page, `result-match@${w}x${h}`)).filter(x => x.short));
      await page.screenshot({ path: path.join(OUT, `r3-result-match-${w}x${h}.png`) });
      await page.locator('#dex-btn').click(); await H.settle(page, 700);
      out.images.push(...(await imgRes(page, `dex@${w}x${h}`)).filter(x => x.short));
    } catch (e) { out[`err-${w}x${h}`] = String(e).slice(0, 300); await page.screenshot({ path: path.join(OUT, `r3-ERR-${w}x${h}.png`) }); }
    await browser.close();
  }
}

async function permissionPart() {
  // H1: one English voice, every speak() rejected with not-allowed
  const { browser, context, page, log } = await launch({ width: 1024, height: 768 });
  await context.addInitScript(FAIL_PATCH);
  await page.addInitScript(() => { window.__failTts = 'not-allowed'; });
  await page.goto(BASE, { waitUntil: 'load' }); await H.settle(page, 1200);
  const steps = [];
  const notice = () => page.evaluate(() => /선생님께 알려|tell your teacher/i.test(document.querySelector('main').innerText));
  try {
    await H.click(page, /소리 확인/); await H.settle(page, 2500); steps.push({ step: 'check', notice: await notice() });
    for (let i = 0; i < 4 && !(await notice()); i++) {
      const b = page.getByRole('button', { name: /다시 듣기|다시 확인|소리 확인|다시 해/ }).first();
      if (!(await b.count())) { steps.push({ step: 'retry' + i, noButton: true }); break; }
      await b.click(); await H.settle(page, 2500); steps.push({ step: 'retry' + i, notice: await notice() });
    }
    // recovery: permission comes back, child re-checks
    await page.evaluate(() => { window.__failTts = null; });
    const again = page.getByRole('button', { name: /다시 확인|소리 확인|다시 듣기/ }).first();
    let recovered = 'no-button';
    if (await again.count()) { await again.click(); await H.settle(page, 800); const sc = page.getByRole('button', { name: /^소리 확인$/ }).first(); if (await sc.count()) { await sc.click(); } await H.settle(page, 1500); recovered = await page.getByRole('button', { name: /^네$/ }).first().isEnabled().catch(() => false); }
    out.permission = { steps, teacherNotice: await notice(), recoveredYesEnabled: recovered, errors: log.pageErrors.concat(log.console) };
  } catch (e) { out.permission = { steps, error: String(e).slice(0, 300) }; }
  await page.screenshot({ path: path.join(OUT, 'r3-permission.png') }).catch(() => {});
  await browser.close();
}

async function lastPairPart() {
  // H3: when the 4th pair completes, immediately press replay and make it fail
  const { browser, context, page, log } = await launch({ width: 1366, height: 768 });
  await context.addInitScript(FAIL_PATCH);
  await context.addInitScript(() => {
    const arm = () => {
      const mo = new MutationObserver(() => {
        const cards = document.querySelectorAll('.mcard');
        if (cards.length && [...cards].every(c => c.classList.contains('is-done')) && !window.__armed) {
          window.__armed = Date.now();
          window.__failTts = 'not-allowed';
          const b = [...document.querySelectorAll('button')].find(x => /다시 듣기/.test(x.textContent));
          window.__replayState = b ? { disabled: b.disabled, aria: b.getAttribute('aria-disabled') } : 'none';
          if (b) b.click();
        }
      });
      mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
    };
    if (document.documentElement) arm(); else document.addEventListener('DOMContentLoaded', arm);
  });
  try {
    await H.toActivities(page);
    await H.startAct(page, '짝 맞추기');
    await H.playMatch(page);
    let resultAt = null;
    for (let i = 0; i < 40; i++) {
      await H.settle(page, 500);
      const onResult = await page.getByRole('button', { name: /다른 활동/ }).count();
      if (onResult) { resultAt = (i + 1) * 0.5; break; }
    }
    const st = await page.evaluate(() => ({ armed: !!window.__armed, replay: window.__replayState, log: (window.__ttsLog || []).slice(-3) }));
    out.lastPair = { armed: st.armed, replayButton: st.replay, resultOpenedAfterSec: resultAt, lastTts: st.log, errors: log.pageErrors.concat(log.console) };
  } catch (e) { out.lastPair = { error: String(e).slice(0, 300) }; }
  await page.screenshot({ path: path.join(OUT, 'r3-lastpair.png') }).catch(e => { out.lastPairShot = String(e).slice(0, 80); });
  await browser.close();
}

(async () => {
  if (PART === 'all' || PART === 'layout') await layoutPart();
  if (PART === 'all' || PART === 'perm') await permissionPart();
  if (PART === 'all' || PART === 'lastpair') await lastPairPart();
  fs.writeFileSync(path.join(OUT, `r3-${PART}.json`), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1).slice(0, 6000));
})().catch(e => { console.error('R3 FAIL', e); process.exit(1); });
