// Round-3 QA helpers: controllable fake speechSynthesis (dev only; never copied into the app)
'use strict';
const fs = require('fs');
const { chromium } = require('playwright-core');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = 'http://127.0.0.1:8096/';

// window.__tts.mode: 'ok' | 'notallowed' | 'error' | 'silent' or fn(text) -> mode
// window.__tts.dur: ms between start and end; window.__tts.errDelay: ms before an error
const FAKE = `(() => {
  const voices = [{ name: 'Fake US', lang: 'en-US', localService: true, default: true, voiceURI: 'fake-us' },
                  { name: 'Fake KO', lang: 'ko-KR', localService: true, default: false, voiceURI: 'fake-ko' }];
  window.__voices = voices;
  const ls = {};
  let current = null, timers = [];
  window.__tts = { mode: 'ok', dur: 120, errDelay: 10, log: [] };
  const synth = {
    speaking: false, pending: false, paused: false,
    getVoices() { return window.__voices.slice(); },
    speak(u) {
      const T = window.__tts; T.log.push(u.text);
      const mode = typeof T.mode === 'function' ? T.mode(u.text) : T.mode;
      current = u; synth.speaking = true;
      if (mode === 'notallowed' || mode === 'error') {
        timers.push(setTimeout(() => { if (current !== u) return; current = null; synth.speaking = false;
          u.onerror && u.onerror({ error: mode === 'notallowed' ? 'not-allowed' : 'synthesis-failed', utterance: u }); }, T.errDelay));
        return;
      }
      if (mode === 'silent') return;
      timers.push(setTimeout(() => { if (current !== u) return; u.onstart && u.onstart({ utterance: u });
        timers.push(setTimeout(() => { if (current !== u) return; synth.speaking = false; current = null; u.onend && u.onend({ utterance: u }); }, T.dur)); }, 30));
    },
    cancel() { timers.forEach(clearTimeout); timers = []; const u = current; current = null; synth.speaking = false;
      if (u && u.onerror) u.onerror({ error: 'interrupted', utterance: u }); },
    pause() {}, resume() {},
    addEventListener(n, f) { (ls[n] = ls[n] || []).push(f); },
    removeEventListener(n, f) { ls[n] = (ls[n] || []).filter(x => x !== f); },
    onvoiceschanged: null
  };
  window.__fireVoices = () => { (ls.voiceschanged || []).forEach(f => f()); synth.onvoiceschanged && synth.onvoiceschanged(); };
  class U { constructor(t) { this.text = t; this.lang = ''; this.voice = null; this.rate = 1; } }
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = U;
  setTimeout(window.__fireVoices, 50);
})();`;

let browser = null;
async function getBrowser() {
  if (!browser) browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
  return browser;
}
async function closeBrowser() { if (browser) { await browser.close(); browser = null; } }

async function open({ width = 1366, height = 768, dpr = 1, reducedMotion = 'no-preference', url = BASE, init = [], context = null } = {}) {
  const b = await getBrowser();
  const ctx = context || await b.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion });
  if (!context) { await ctx.addInitScript(FAKE); for (const s of init) await ctx.addInitScript(s); }
  const page = await ctx.newPage();
  const log = { errors: [], external: [] };
  page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text()); });
  page.on('pageerror', e => log.errors.push(String(e)));
  page.on('request', r => { const u = r.url(); if (!/^(http:\/\/127\.0\.0\.1:8096\/|data:|blob:|file:)/.test(u)) log.external.push(u); });
  if (url) await page.goto(url, { waitUntil: 'load' });
  return { ctx, page, log };
}

async function axe(page) {
  await page.evaluate(AXE);
  return page.evaluate(async () => {
    const res = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return res.violations.map(v => v.id + ':' + v.nodes.length + ' ' + v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | '));
  });
}

const wait = ms => new Promise(r => setTimeout(r, ms));

// start screen -> sound check -> yes -> levels
async function passVoice(page) {
  await page.getByRole('button', { name: /소리 확인/ }).first().click();
  await page.getByRole('button', { name: /^네$/ }).first().waitFor();
  await page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '네'); return b && !b.disabled; });
  await page.getByRole('button', { name: /^네$/ }).first().click();
  await page.locator('.stop__card--level').first().waitFor();
}
async function toActivity(page, name, level = 1) {
  await passVoice(page);
  await page.locator('.stop__card--level').nth(level - 1).click();
  await page.locator('.stop__card--act').first().waitFor();
  await page.locator('.stop__card--act', { hasText: name }).click();
}

module.exports = { FAKE, BASE, open, axe, wait, passVoice, toActivity, getBrowser, closeBrowser };
