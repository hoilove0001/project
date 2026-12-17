'use strict';
const { launch } = require('./lib');
const H = require('./scan-v2.js');
const FAIL_PATCH = `(() => { const wait = () => { const s = window.speechSynthesis; if (!s || !s.speak) return setTimeout(wait, 5);
  const orig = s.speak.bind(s);
  s.speak = function (u) { if (window.__failTts) { (window.__ttsLog || []).push('FAIL:' + u.text); setTimeout(() => { u.onerror && u.onerror({ error: window.__failTts, utterance: u }); }, 20); return; } return orig(u); }; };
  wait(); })();`;
(async () => {
  const { browser, context, page } = await launch({ width: 1024, height: 768 });
  await context.addInitScript(FAIL_PATCH);
  await page.addInitScript(() => { window.__failTts = 'not-allowed'; });
  await page.goto(process.argv[2], { waitUntil: 'load' }); await H.settle(page, 1200);
  const dump = async (tag) => console.log(tag, JSON.stringify(await page.evaluate(() => ({ text: document.querySelector('main').innerText.replace(/\s+/g, ' ').slice(0, 260), buttons: [...document.querySelectorAll('main button')].filter(b => b.getBoundingClientRect().width).map(b => b.textContent.trim() + (b.disabled || b.getAttribute('aria-disabled') === 'true' ? '(off)' : '')), log: window.__ttsLog.slice(-4) }))));
  await H.click(page, /소리 확인/); await H.settle(page, 2500); await dump('after check');
  await page.getByRole('button', { name: /다시 듣기/ }).first().click(); await H.settle(page, 2500); await dump('after retry');
  await page.evaluate(() => { window.__failTts = null; });
  await page.getByRole('button', { name: /소리 다시 확인/ }).first().click(); await H.settle(page, 2000); await dump('after recover');
  await browser.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1); });
