// QA helpers for Mongle v2 evaluation (dev only; never copied into the app)
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

// Fake speechSynthesis: one en-US local voice, speak() fires start then end shortly after.
const FAKE_TTS = `(() => {
  const voices = [{ name: 'Fake US', lang: 'en-US', localService: true, default: true, voiceURI: 'fake-us' },
                  { name: 'Fake KO', lang: 'ko-KR', localService: true, default: false, voiceURI: 'fake-ko' }];
  const listeners = {};
  let current = null, timers = [];
  window.__ttsLog = [];
  const synth = {
    speaking: false, pending: false, paused: false,
    getVoices() { return voices.slice(); },
    speak(u) {
      window.__ttsLog.push(u.text);
      synth.speaking = true; current = u;
      timers.push(setTimeout(() => { if (current !== u) return; u.onstart && u.onstart({ utterance: u });
        timers.push(setTimeout(() => { if (current !== u) return; synth.speaking = false; current = null; u.onend && u.onend({ utterance: u }); }, 120)); }, 30));
    },
    cancel() { timers.forEach(clearTimeout); timers = []; const u = current; current = null; synth.speaking = false;
      if (u && u.onerror) u.onerror({ error: 'interrupted', utterance: u }); },
    pause() {}, resume() {},
    addEventListener(n, f) { (listeners[n] = listeners[n] || []).push(f); },
    removeEventListener(n, f) { listeners[n] = (listeners[n] || []).filter(x => x !== f); },
    onvoiceschanged: null
  };
  class FakeUtterance { constructor(t) { this.text = t; this.lang = ''; this.voice = null; this.rate = 1; this.pitch = 1; this.volume = 1; } }
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = FakeUtterance;
  setTimeout(() => { (listeners.voiceschanged || []).forEach(f => f()); synth.onvoiceschanged && synth.onvoiceschanged(); }, 50);
})();`;

async function launch({ width = 1366, height = 768, fakeTts = true, reducedMotion = 'no-preference', blockStorage = false, hasTouch = false, isMobile = false, deviceScaleFactor = 1 } = {}) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion, hasTouch, isMobile, deviceScaleFactor });
  if (fakeTts) await context.addInitScript(FAKE_TTS);
  if (blockStorage) await context.addInitScript(`(() => { const thrower = { get() { throw new DOMException('blocked', 'SecurityError'); } }; try { Object.defineProperty(window, 'localStorage', thrower); } catch (e) {} })();`);
  const page = await context.newPage();
  const log = { console: [], pageErrors: [], external: [], requests: [] };
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') log.console.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => log.pageErrors.push(String(e && e.stack || e)));
  page.on('request', r => { const u = r.url(); log.requests.push(u); if (!/^(http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|file:)/.test(u)) log.external.push(u); });
  return { browser, context, page, log };
}

async function axe(page, label) {
  await page.evaluate(AXE);
  const r = await page.evaluate(async () => {
    const res = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations', 'incomplete'] });
    return {
      violations: res.violations.map(v => ({ id: v.id, impact: v.impact, tags: v.tags.filter(t => /wcag|best/.test(t)).join(','), nodes: v.nodes.length, sample: v.nodes.slice(0, 3).map(n => n.target.join(' ') + ' :: ' + (n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 160)) })),
      incomplete: res.incomplete.map(v => ({ id: v.id, nodes: v.nodes.length }))
    };
  });
  r.label = label;
  return r;
}

// Every visible interactive element smaller than min (CSS px)
async function smallTargets(page, min = 44) {
  return page.evaluate((min) => {
    const sel = 'button, a[href], [role=button], [role=link], [role=checkbox], [role=switch], [role=tab], [role=radio], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
    const out = [];
    document.querySelectorAll(sel).forEach(el => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') return;
      if (el.closest('[inert],[aria-hidden="true"]')) return;
      if (r.width < min - 0.5 || r.height < min - 0.5) out.push({ el: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''), text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) });
    });
    return out;
  }, min);
}

async function overflow(page) {
  return page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, horizontal: document.documentElement.scrollWidth > window.innerWidth + 1 }));
}

// Collect running/declared animation & transition durations (ms)
async function motionInventory(page) {
  return page.evaluate(() => {
    const anims = document.getAnimations ? document.getAnimations().map(a => {
      const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
      return { name: a.animationName || a.transitionProperty || a.constructor.name, duration: t.duration, iterations: t.iterations, target: a.effect && a.effect.target ? (a.effect.target.className || a.effect.target.tagName) : '' };
    }) : [];
    return anims;
  });
}

function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); return d; }

module.exports = { launch, axe, smallTargets, overflow, motionInventory, ensureDir, FAKE_TTS, CHROME };
