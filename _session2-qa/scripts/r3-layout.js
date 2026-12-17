// M7 start span, M8 result buttons (new friend + 10-word review), M9 image resolution, activity fill at R2 sizes
'use strict';
const { open, closeBrowser, passVoice } = require('./r3lib');
const R2 = [[1707, 930], [1707, 1067], [1920, 1080], [1280, 800], [1180, 820], [820, 1180]];
const SEED = `(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
  localStorage.setItem('mongle-wordforest-v1', JSON.stringify({ version: 1, stars: 2, rounds: 1, best: {}, unlocked: [], fresh: [], settings: { sound: true, reduceMotion: false } })); } })();`;

async function span(page) {
  return page.evaluate(() => {
    const body = document.querySelector('.start__body');
    const kids = [...body.children].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    const l = Math.min(...kids.map(r => r.left)), r = Math.max(...kids.map(r => r.right));
    const ps = [...document.querySelectorAll('.start__card p, .start__card h1, .start__card h2')].filter(p => p.getBoundingClientRect().width);
    const measure = Math.max(...ps.map(p => p.getBoundingClientRect().width / parseFloat(getComputedStyle(p).fontSize)));
    const buddy = document.querySelector('.start__buddy img');
    return { ratio: +((r - l) / innerWidth).toFixed(3), spanPx: Math.round(r - l), maxLineEm: +measure.toFixed(1), buddyImgPx: buddy ? Math.round(buddy.getBoundingClientRect().width) : null, vscroll: document.documentElement.scrollHeight > innerHeight + 1 };
  });
}
async function buttons(page) {
  return page.evaluate(() => {
    const want = { dex: /도감에서 보기/, home: /처음으로/, again: /다시 하기/, other: /다른 활동/ };
    const o = { vh: innerHeight, reviewChips: document.querySelectorAll('.review__chip').length, newFriend: document.querySelectorAll('.newfriend').length };
    for (const k in want) {
      const b = [...document.querySelectorAll('main button')].find(x => want[k].test(x.textContent));
      o[k] = b ? Math.round(b.getBoundingClientRect().bottom) : null;
    }
    o.ok = ['dex', 'home', 'again'].every(k => o[k] !== null && o[k] <= innerHeight) && scrollY === 0;
    return o;
  });
}
async function imgs(page, label) {
  return page.evaluate((label) => [...document.querySelectorAll('img')].filter(i => i.getBoundingClientRect().width > 0 && i.complete && i.naturalWidth).map(i => {
    const w = i.getBoundingClientRect().width; const need = Math.ceil(w * devicePixelRatio);
    return { label, cls: i.className.split(' ')[0], src: (i.currentSrc || i.src).split('/').pop(), shownCss: Math.round(w), need, natural: i.naturalWidth, short: i.naturalWidth < need && i.naturalWidth < 512 };
  }), label);
}
async function fill(page) {
  return page.evaluate(() => {
    const s = document.querySelector('.screen');
    const kids = [...s.children].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    const l = Math.min(...kids.map(r => r.left)), r = Math.max(...kids.map(r => r.right));
    const t = Math.min(...kids.map(r => r.top)), b = Math.max(...kids.map(r => r.bottom));
    return { w: +((r - l) / innerWidth).toFixed(3), h: +((Math.min(b, innerHeight) - Math.max(t, 0)) / innerHeight).toFixed(3) };
  });
}
async function lastSpoken(page) { return page.evaluate(() => window.__tts.log[window.__tts.log.length - 1] || ''); }
async function playFlash(page) {
  for (let i = 0; i < 12; i++) {
    if (await page.evaluate(() => document.body.getAttribute('data-screen')) === 'result') return;
    await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => /다음 카드|끝내기/.test(x.textContent)); return b && !b.disabled; }, null, { timeout: 8000 });
    await page.getByRole('button', { name: /다음 카드|끝내기/ }).first().click();
    await page.waitForTimeout(250);
  }
}
async function playMatch(page) {
  for (let guard = 0; guard < 8; guard++) {
    const info = await page.evaluate(() => [...document.querySelectorAll('.mcard')].map((b, i) => ({ i, done: b.classList.contains('is-done'), sound: !!b.querySelector('.mcard__front--sound'), word: (b.querySelector('.mcard__word') || {}).textContent || null })));
    const s = info.find(c => c.sound && !c.done);
    if (!s) return;
    await page.locator('.mcard').nth(s.i).click();
    await page.waitForTimeout(900);
    const w = await lastSpoken(page);
    const wi = info.find(c => !c.sound && !c.done && c.word === w).i;
    await page.locator('.mcard').nth(wi).click();
    await page.waitForTimeout(1500);
  }
}

(async () => {
  const out = { start: {}, flashResult: {}, matchResult: {}, fill: {}, shortImgs: [], picked: {} };
  try {
    for (const [w, h] of R2) {
      const key = w + 'x' + h;
      const { ctx, page, log } = await open({ width: w, height: h, dpr: 1.5, init: [SEED] });
      try {
        await page.waitForTimeout(900);
        out.start[key] = await span(page);
        out.shortImgs.push(...(await imgs(page, 'start@' + key)).filter(x => x.short));
        await passVoice(page);
        await page.locator('.stop__card--level').first().click();
        await page.locator('.stop__card--act').first().waitFor();
        await page.locator('.stop__card--act', { hasText: '플래시카드' }).click();
        await page.waitForTimeout(700);
        out.fill['flash@' + key] = await fill(page);
        const fl = await imgs(page, 'flash@' + key);
        out.picked['flash-buddy@' + key] = fl.filter(x => /buddy/.test(x.cls)).map(x => x.src + ' ' + x.shownCss + 'css need ' + x.need).join(', ');
        out.shortImgs.push(...fl.filter(x => x.short));
        await playFlash(page);
        await page.waitForTimeout(1500);
        out.flashResult[key] = await buttons(page);
        out.shortImgs.push(...(await imgs(page, 'result-flash@' + key)).filter(x => x.short));
        if (w === 1707 && h === 930) await page.screenshot({ path: 'C:/Users/User/AppData/Local/Temp/claude/s/200199292220/scratchpad/qa/r3-result-flash-1707x930.png' });
        if (w === 820) await page.screenshot({ path: 'C:/Users/User/AppData/Local/Temp/claude/s/200199292220/scratchpad/qa/r3-result-flash-820x1180.png' });
        await page.getByRole('button', { name: /다른 활동/ }).click();
        await page.locator('.stop__card--act', { hasText: '짝 맞추기' }).click();
        await page.locator('.mcard').first().waitFor();
        await page.waitForTimeout(300);
        out.fill['match@' + key] = await fill(page);
        await playMatch(page);
        await page.waitForTimeout(2600);
        out.matchResult[key] = await buttons(page);
        // other activities fill
        await page.getByRole('button', { name: /다른 활동/ }).click();
        await page.locator('.stop__card--act', { hasText: '듣고 고르기' }).click();
        await page.waitForTimeout(900);
        out.fill['listen@' + key] = await fill(page);
        await page.locator('#dex-btn').click();
        await page.waitForTimeout(600);
        const dx = await imgs(page, 'dex@' + key);
        out.picked['dex-thumb@' + key] = (dx.find(x => /dex-card/.test(x.cls)) || {}).src + ' ' + ((dx.find(x => /dex-card/.test(x.cls)) || {}).shownCss);
        out.shortImgs.push(...dx.filter(x => x.short));
        await page.locator('.dex-card').first().click();
        await page.waitForTimeout(600);
        const fd = await imgs(page, 'friend@' + key);
        const big = fd.find(x => /friend-dialog__img/.test(x.cls));
        out.picked['detail@' + key] = big ? big.src + ' ' + big.shownCss + 'css need ' + big.need : 'none';
        out.shortImgs.push(...fd.filter(x => x.short));
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: /돌아가기/ }).click();
        await page.waitForTimeout(300);
        await page.evaluate(() => SWApp.go.activities());
        await page.locator('.stop__card--act', { hasText: '문맥 학습' }).click().catch(() => {});
        await page.waitForTimeout(900);
        if (await page.evaluate(() => document.body.getAttribute('data-screen')) === 'context') out.fill['context@' + key] = await fill(page);
        out['errors@' + key] = log.errors;
      } catch (e) { out['err@' + key] = String(e).slice(0, 400); }
      await ctx.close();
    }
  } finally { await closeBrowser(); }
  console.log(JSON.stringify(out, null, 1));
})();
