// H3 (failing optional replay after last pair), M3 (replay stays enabled after not-allowed; switching), L2 (prompt after 1st sound card)
'use strict';
const { open, wait, toActivity, closeBrowser } = require('./r3lib');

async function cardInfo(page) {
  return page.evaluate(() => [...document.querySelectorAll('.mcard')].map((b, i) => ({
    i, label: b.getAttribute('aria-label'), up: b.classList.contains('is-up'), done: b.classList.contains('is-done'),
    sound: !!b.querySelector('.mcard__front--sound'), word: (b.querySelector('.mcard__word') || {}).textContent || null
  })));
}
async function lastSpoken(page) { return page.evaluate(() => window.__tts.log[window.__tts.log.length - 1]); }
async function state(page) {
  return page.evaluate(() => ({
    bubble: (document.querySelector('.play__aside .bubble__text') || {}).textContent,
    face: document.querySelector('.play__aside .buddy').getAttribute('data-state'),
    replayDisabled: [...document.querySelectorAll('.btn--listen')][0].disabled,
    trail: document.querySelector('.trail').getAttribute('aria-valuenow'),
    screen: document.body.getAttribute('data-screen')
  }));
}
// open a sound card, wait for it to finish, return its word
async function hearSound(page, idx) {
  await page.locator('.mcard').nth(idx).click();
  await page.waitForTimeout(1100);
  return lastSpoken(page);
}

(async () => {
  const out = {};
  try {
    // L2 + H3
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768 });
      await page.waitForTimeout(500);
      await toActivity(page, '짝 맞추기');
      await page.locator('.mcard').first().waitFor();
      let cards = await cardInfo(page);
      const sounds = cards.filter(c => c.sound).map(c => c.i);
      const L2 = [];
      for (let k = 0; k < sounds.length; k++) {
        const w = await hearSound(page, sounds[k]);
        const st = await state(page);
        if (k === 0) L2.push({ afterFirstSound: st });
        cards = await cardInfo(page);
        const wi = cards.find(c => !c.sound && c.word === w).i;
        if (k === sounds.length - 1) {
          // last pair: then immediately press replay, which fails (not-allowed) after 1.6 s
          await page.locator('.mcard').nth(wi).click();
          await page.evaluate(() => { window.__tts.mode = 'notallowed'; window.__tts.errDelay = 1600; });
          const t0 = Date.now();
          await page.locator('.btn--listen').first().click();
          let screen = '';
          for (let n = 0; n < 60; n++) { await page.waitForTimeout(100); screen = await page.evaluate(() => document.body.getAttribute('data-screen')); if (screen === 'result') break; }
          const rec = await page.evaluate(() => SWApp.store.get());
          out.H3 = { resultAfterMs: Date.now() - t0, screen, rounds: rec.rounds, stars: rec.stars };
        } else {
          await page.locator('.mcard').nth(wi).click();
          await page.waitForTimeout(150);
        }
      }
      out.L2 = L2;
      out.errorsA = log.errors;
      await ctx.close();
    }
    // M3: first sound card fails (not-allowed) -> replay enabled, card stays up, no score; replay then scores
    {
      const { ctx, page, log } = await open({ width: 1366, height: 768 });
      await page.waitForTimeout(500);
      await toActivity(page, '짝 맞추기');
      await page.locator('.mcard').first().waitFor();
      let cards = await cardInfo(page);
      const s0 = cards.find(c => c.sound).i;
      await page.evaluate(() => { window.__tts.mode = 'notallowed'; window.__tts.errDelay = 10; });
      await page.locator('.mcard').nth(s0).click();
      await page.waitForTimeout(300);
      const afterFail = Object.assign(await state(page), { cardUp: (await cardInfo(page))[s0].up });
      const w = await lastSpoken(page);
      // try to score the unheard card with its matching word card -> must not pair
      cards = await cardInfo(page);
      const wi = cards.find(c => !c.sound && c.word === w).i;
      await page.locator('.mcard').nth(wi).click();
      await page.waitForTimeout(300);
      const afterWordWhileUnheard = Object.assign(await state(page), { pairs: (await cardInfo(page)).filter(c => c.done).length });
      // recover and press replay -> pair completes after hearing
      await page.evaluate(() => { window.__tts.mode = 'ok'; });
      await page.locator('.btn--listen').first().click();
      await page.waitForTimeout(800);
      const afterReplay = Object.assign(await state(page), { pairs: (await cardInfo(page)).filter(c => c.done).length });
      out.M3 = { afterFail, afterWordWhileUnheard, afterReplay, errors: log.errors };

      // switching: long sound; press another sound card during playback -> previous stops, new card opens
      await page.evaluate(() => { window.__tts.dur = 3000; });
      cards = await cardInfo(page);
      const freeSounds = cards.filter(c => c.sound && !c.done && !c.up).map(c => c.i);
      await page.locator('.mcard').nth(freeSounds[0]).click();
      await page.waitForTimeout(300);
      const logBefore = await page.evaluate(() => window.__tts.log.length);
      await page.locator('.mcard').nth(freeSounds[1]).click();
      await page.waitForTimeout(200);
      cards = await cardInfo(page);
      // quick tap: open a sound card and its word card 250 ms later (sound still playing)
      out.M3switchPre = true;
      out.M3switch = { bothUp: cards[freeSounds[0]].up && cards[freeSounds[1]].up, newSpeech: (await page.evaluate(() => window.__tts.log.length)) > logBefore };
      await ctx.close();
    }
  } finally { await closeBrowser(); }
  console.log(JSON.stringify(out, null, 1));
})();
