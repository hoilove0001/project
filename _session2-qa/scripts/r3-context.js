// M2 (context confirm read across a collection round trip), M5 (drag/click), L6 hint, match quick tap
'use strict';
const { open, wait, toActivity, closeBrowser } = require('./r3lib');

async function ctxState(page) {
  return page.evaluate(() => ({
    nextVisible: !document.querySelector('.btn--next').closest('.btn-row').hidden,
    log: window.__tts.log.slice(-4),
    filled: !!document.querySelector('.blank.is-filled'),
    bubble: (document.querySelector('.play__aside .bubble__text') || {}).textContent
  }));
}
async function answer(page) {
  return page.evaluate(() => {
    // the right answer is the chip whose word, put into the blank, equals the spoken sentence
    const s = window.__tts.log[window.__tts.log.length - 1] || '';
    const before = document.querySelector('.letter__sentence').firstChild.textContent;
    const chips = [...document.querySelectorAll('.chip-word')];
    const words = chips.map(c => c.textContent.trim());
    const after = document.querySelector('.blank').nextSibling ? document.querySelector('.blank').nextSibling.textContent : '';
    for (let k = 0; k < words.length; k++) {
      const w = words[k];
      if ((before + w + after).toLowerCase() === s.toLowerCase()) return k;
    }
    return -1;
  });
}
async function readyQuestion(page) {
  await page.waitForFunction(() => [...document.querySelectorAll('.chip-word')].some(c => !c.disabled));
}

(async () => {
  const out = {};
  try {
    const { ctx, page, log } = await open({ width: 1366, height: 768 });
    await page.waitForTimeout(500);
    await toActivity(page, '문맥 학습');
    await readyQuestion(page);
    out.L6hint = await page.evaluate(() => document.querySelector('.hint').textContent);

    // Q1: answer, wait 540 ms (confirm read in progress), open collection, come back
    await page.evaluate(() => { window.__tts.dur = 1500; });
    let k = await answer(page);
    await page.locator('.chip-word').nth(k).click();
    await page.waitForTimeout(540);
    const before = await page.evaluate(() => window.__tts.log.length);
    await page.locator('#dex-btn').click();
    await page.waitForTimeout(2500);
    const inDex = await ctxState(page);
    await page.getByRole('button', { name: /돌아가기/ }).click();
    await page.waitForTimeout(100);
    const justBack = Object.assign(await ctxState(page), { reads: (await page.evaluate(() => window.__tts.log.length)) - before });
    await page.waitForTimeout(2000);
    const afterRead = await ctxState(page);
    out.M2confirmDuring = { inDex, justBack, afterRead };

    // Q2: answer and open collection within 450 ms (before the scheduled read)
    await page.evaluate(() => { window.__tts.dur = 120; });
    await page.locator('.btn--next').click();
    await readyQuestion(page);
    await page.evaluate(() => { window.__tts.dur = 1200; });
    k = await answer(page);
    const n0 = await page.evaluate(() => window.__tts.log.length);
    await page.locator('.chip-word').nth(k).click();
    await page.locator('#dex-btn').click();
    await page.waitForTimeout(800);
    await page.getByRole('button', { name: /돌아가기/ }).click();
    await page.waitForTimeout(100);
    const back2 = await ctxState(page);
    await page.waitForTimeout(1800);
    const after2 = Object.assign(await ctxState(page), { readsSinceAnswer: (await page.evaluate(() => window.__tts.log.length)) - n0 });
    out.M2confirmBefore450 = { back2, after2 };

    // M5: Q3 — press near the right edge of a wrong chip, move 6 px right (outside), release
    await page.evaluate(() => { window.__tts.dur = 120; });
    await page.locator('.btn--next').click();
    await readyQuestion(page);
    k = await answer(page);
    const wrong = k === 0 ? 1 : 0;
    const box = await page.locator('.chip-word').nth(wrong).boundingBox();
    await page.mouse.move(box.x + box.width - 1.5, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 4.5, box.y + box.height / 2, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(150);
    const outsideRelease = await page.evaluate((i) => ({ wrongMarked: document.querySelectorAll('.chip-word')[i].getAttribute('aria-disabled') === 'true', ghost: !!document.querySelector('.chip--ghost') }), wrong);
    // then a normal click on the same chip right away is accepted (marks wrong)
    await page.waitForTimeout(50);
    await page.locator('.chip-word').nth(wrong).click();
    await page.waitForTimeout(100);
    const newPressAccepted = await page.evaluate((i) => document.querySelectorAll('.chip-word')[i].getAttribute('aria-disabled') === 'true', wrong);
    // drag correct chip far away (not to blank), release; then press same chip 99 ms later -> accepted
    const cb = await page.locator('.chip-word').nth(k).boundingBox();
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
    await page.mouse.down();
    await page.mouse.move(cb.x + cb.width / 2 + 60, cb.y + cb.height / 2 + 120, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(99);
    const solvedAfterDrag = await page.evaluate(() => !!document.querySelector('.blank.is-filled'));
    await page.locator('.chip-word').nth(k).click();
    await page.waitForTimeout(60);
    const solvedAfterPress = await page.evaluate(() => !!document.querySelector('.blank.is-filled'));
    out.M5 = { outsideRelease, newPressAccepted, solvedAfterDrag, solvedAfterPress };

    // M5 keyboard: Q4 drag a wrong chip away then press Enter on it immediately
    await page.waitForTimeout(1200);
    await page.locator('.btn--next').click();
    await readyQuestion(page);
    k = await answer(page);
    const w2 = k === 0 ? 1 : 0;
    const wb = await page.locator('.chip-word').nth(w2).boundingBox();
    await page.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2);
    await page.mouse.down();
    await page.mouse.move(wb.x + wb.width / 2 + 50, wb.y + wb.height / 2 + 100, { steps: 5 });
    await page.mouse.up();
    await page.locator('.chip-word').nth(w2).focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(60);
    out.M5keyboard = await page.evaluate((i) => document.querySelectorAll('.chip-word')[i].getAttribute('aria-disabled') === 'true', w2);
    out.errors = log.errors;
    await ctx.close();

    // Match quick tap: sound card, then its word card 250 ms later (sound started, still playing) -> pair immediately
    {
      const o = await open({ width: 1366, height: 768 });
      await o.page.waitForTimeout(500);
      await toActivity(o.page, '짝 맞추기');
      await o.page.locator('.mcard').first().waitFor();
      const info = await o.page.evaluate(() => [...document.querySelectorAll('.mcard')].map((b, i) => ({ i, sound: !!b.querySelector('.mcard__front--sound'), word: (b.querySelector('.mcard__word') || {}).textContent || null })));
      const s = info.find(c => c.sound).i;
      await o.page.locator('.mcard').nth(s).click();
      await o.page.waitForTimeout(250);
      const w = await o.page.evaluate(() => window.__tts.log[window.__tts.log.length - 1]);
      const wi = info.find(c => !c.sound && c.word === w).i;
      await o.page.locator('.mcard').nth(wi).click();
      await o.page.waitForTimeout(100);
      out.matchQuickTap = await o.page.evaluate(() => ({ pairs: document.querySelectorAll('.mcard.is-done').length / 2, speaking: window.speechSynthesis.speaking }));
      out.errorsMatch = o.log.errors;
      await o.ctx.close();
    }

    // L2 flash: replay of a revealed card cancelled by the collection -> expression restored
    {
      const o = await open({ width: 1366, height: 768 });
      await o.page.waitForTimeout(500);
      await toActivity(o.page, '플래시카드');
      await o.page.locator('.btn--next:not([disabled])').waitFor();
      await o.page.evaluate(() => { window.__tts.dur = 2000; });
      await o.page.locator('.btn--listen').first().click();
      await o.page.waitForTimeout(200);
      const during = await o.page.evaluate(() => document.querySelector('.play__aside .buddy').getAttribute('data-state'));
      await o.page.locator('#dex-btn').click();
      await o.page.waitForTimeout(300);
      await o.page.getByRole('button', { name: /돌아가기/ }).click();
      await o.page.waitForTimeout(200);
      out.L2flash = { during, afterReturn: await o.page.evaluate(() => ({ face: document.querySelector('.play__aside .buddy').getAttribute('data-state'), speaking: window.speechSynthesis.speaking })) };
      out.errorsFlash = o.log.errors;
      await o.ctx.close();
    }
  } finally { await closeBrowser(); }
  console.log(JSON.stringify(out, null, 1));
})();
