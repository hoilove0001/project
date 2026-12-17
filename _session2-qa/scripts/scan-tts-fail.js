// TTS failure scenarios: (a) English voice exists but speak() never starts (silent device), (b) no English voice at all
'use strict';
const path = require('path');
const { chromium } = require('playwright-core');
const { CHROME } = require('./lib');
const BASE = process.argv[2] || 'http://127.0.0.1:8095/';
const OUT = process.argv[3];
const mk = (voices, speakWorks) => `(() => {
  const voices = ${JSON.stringify(voices)}; const ls = {};
  const synth = { speaking:false, pending:false, paused:false, getVoices(){ return voices.slice(); },
    speak(u){ window.__spoken = (window.__spoken||0)+1; ${speakWorks ? "setTimeout(()=>{u.onstart&&u.onstart({});setTimeout(()=>u.onend&&u.onend({}),100)},30);" : ''} },
    cancel(){}, pause(){}, resume(){}, addEventListener(n,f){(ls[n]=ls[n]||[]).push(f)}, removeEventListener(){}, onvoiceschanged:null };
  Object.defineProperty(window,'speechSynthesis',{value:synth,configurable:true});
  window.SpeechSynthesisUtterance = class { constructor(t){ this.text=t; } };
})();`;
(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const out = {};
  for (const [name, voices, works] of [
    ['silent-device', [{ name: 'US', lang: 'en-US', localService: true }, { name: 'GB', lang: 'en-GB', localService: true }], false],
    ['no-english', [{ name: 'KO', lang: 'ko-KR', localService: true }], true]
  ]) {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    await ctx.addInitScript(mk(voices, works));
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForTimeout(4000);
    const t0 = Date.now();
    const b = page.getByRole('button', { name: /소리 확인/ });
    if (await b.count()) await b.first().click();
    // wait up to 40s for a terminal state
    let text = '';
    for (let i = 0; i < 40; i++) { await page.waitForTimeout(1000); text = await page.evaluate(() => document.querySelector('main').innerText); if (/tell your teacher|선생님께 알려/i.test(text)) break; }
    out[name] = { teacherNotice: /tell your teacher|선생님께 알려/i.test(text), secondsAfterClick: Math.round((Date.now() - t0) / 1000), canStart: await page.getByRole('button', { name: /시작하기|^네$/ }).count(), errors: errs, text: text.replace(/\s+/g, ' ').slice(0, 160) };
    if (OUT) await page.screenshot({ path: path.join(OUT, `tts-${name}.png`) });
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
