/* ==========================================================================
   home-page.js — 홈 화면(home.html) 동작.
   계산은 SWHome(home.js), 단어 읽기는 SWData, 소리는 SWTTS, 캐릭터 그림 경로는 SWChars.
   ========================================================================== */
(function () {
  'use strict';

  const Home = window.SWHome;
  const Data = window.SWData;
  const TTS = window.SWTTS;
  const Chars = window.SWChars;
  const LOAD_TIMEOUT_MS = 8000;
  const NO_SOUND = '소리가 나지 않아요. 선생님께 알려 주세요.';
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $ = id => document.getElementById(id);
  const state = { entries: [], level: 'all', query: '', todayPool: [], todayIndex: -1, open: false };

  // 1) 캐릭터 그림 — 경로는 SWChars만 안다. 그림이 없으면 조용히 빠진다.
  function placeCharacters() {
    if (!Chars) return;
    document.querySelectorAll('[data-char]').forEach(el => {
      const id = el.getAttribute('data-char');
      const pose = el.getAttribute('data-state') || 'default';
      if (!Chars.get(id)) return;
      const img = document.createElement('img');
      img.src = Chars.src(id, pose);
      img.srcset = Chars.srcset(id, pose);
      img.sizes = el.getAttribute('data-size') || '128px';
      img.width = 256;
      img.height = 256;
      img.alt = '';
      img.decoding = 'async';
      img.className = 'char-img';
      img.addEventListener('error', () => img.remove());
      el.appendChild(img);
    });
  }

  // 2) 소리 — 재생 시간 감시는 SWTTS가 한다(시작 6초·종료 10초·전체 30초).
  function say(el, text) { if (el) el.textContent = text; }

  function speak(parts, statusEl, busyEl) {
    say(statusEl, '');
    if (!TTS || !TTS.snapshot().supported) { say(statusEl, NO_SOUND); return; }
    if (busyEl) { busyEl.classList.add('is-speaking'); busyEl.setAttribute('aria-busy', 'true'); }
    TTS.init()
      .then(() => TTS.play(parts))
      .then(result => { if (result === 'failed') say(statusEl, NO_SOUND); })
      .catch(() => say(statusEl, NO_SOUND))
      .then(() => {
        if (busyEl) { busyEl.classList.remove('is-speaking'); busyEl.removeAttribute('aria-busy'); }
      });
  }

  // 3) 오늘의 단어
  function setupToday(date) {
    const withSentence = state.entries.filter(e => e.sentence);
    state.todayPool = withSentence.length ? withSentence : state.entries.slice();
    const first = Home.wordOfDay(state.todayPool, date);
    state.todayIndex = first ? state.todayPool.indexOf(first) : -1;
    say($('announce-word'), first ? first.word : '…');
    showToday();
  }

  function setOpen(open) {
    state.open = open;
    $('today-back').hidden = !open;
    $('today-flip').setAttribute('aria-expanded', String(open));
    $('today-flip').textContent = open ? '문장 숨기기' : '문장 보기';
  }

  function showToday() {
    const e = state.todayPool[state.todayIndex];
    $('today-listen').disabled = !e;
    $('today-flip').disabled = !e || !e.sentence;
    $('today-next').disabled = state.todayPool.length < 2;
    if (!e) { say($('today-word'), '…'); setOpen(false); return; }
    say($('today-word'), e.word);
    const sentence = $('today-sentence');
    sentence.textContent = '';
    Home.splitSentence(e.sentence, Data.findWord(e.sentence || '', e.word)).forEach(part => {
      if (part.hit) {
        const mark = document.createElement('mark');
        mark.textContent = part.text;
        sentence.appendChild(mark);
      } else {
        sentence.appendChild(document.createTextNode(part.text));
      }
    });
    say($('today-ko'), e.sentenceKo || '');
    setOpen(false);
  }

  function bindToday() {
    $('today-listen').addEventListener('click', () => {
      const e = state.todayPool[state.todayIndex];
      if (!e) return;
      const parts = [{ text: e.word, pause: 500 }, { text: e.word }];
      if (state.open && e.sentence) { parts[1].pause = 700; parts.push({ text: e.sentence }); }
      speak(parts, $('today-status'), $('today-card'));
    });
    $('today-flip').addEventListener('click', () => setOpen(!state.open));
    $('today-next').addEventListener('click', () => {
      if (TTS) TTS.stop();
      state.todayIndex = Home.nextIndex(state.todayPool.length, state.todayIndex);
      say($('today-status'), '');
      showToday();
    });
  }

  // 4) 단어 벽
  function setupChips(dataset) {
    document.querySelectorAll('.chip').forEach(chip => {
      const level = chip.getAttribute('data-level');
      if (level !== 'all') chip.hidden = !(dataset.byLevel[level] || []).length;
    });
  }

  function renderWall() {
    const grid = $('wall-grid');
    const shown = Home.filterWords(state.entries, state.query, state.level);
    const total = Home.filterWords(state.entries, '', state.level).length;
    grid.textContent = '';
    shown.forEach((e, i) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile tile--' + Home.tileColor(i);
      btn.lang = 'en';
      btn.textContent = e.word;
      btn.setAttribute('data-word', e.word);
      li.appendChild(btn);
      grid.appendChild(li);
    });
    const empty = $('wall-empty');
    empty.hidden = shown.length > 0 || !state.entries.length;
    say(empty, state.query ? '“' + state.query.trim() + '”(으)로 찾은 단어가 없어요.' : '이 칸에는 단어가 없어요.');
    say($('wall-count'), state.entries.length ? Home.countLabel(shown.length, total) : '');
  }

  function bindWall() {
    $('wall-grid').addEventListener('click', event => {
      const btn = event.target.closest('.tile');
      if (!btn) return;
      speak([{ text: btn.getAttribute('data-word') }], $('wall-status'), btn);
    });
    document.querySelectorAll('.chip').forEach(chip => {
      chip.addEventListener('click', () => {
        state.level = chip.getAttribute('data-level');
        document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
        renderWall();
      });
    });
    const input = $('search-input');
    let announce;
    input.addEventListener('input', () => {
      state.query = input.value;
      renderWall();
      // 글자를 칠 때마다 읽지 않고, 입력이 멈춘 뒤 한 번만 개수를 알린다.
      clearTimeout(announce);
      announce = setTimeout(() => say($('wall-status'), $('wall-count').textContent), 800);
    });
    $('search-form').addEventListener('submit', event => {
      event.preventDefault();
      state.query = input.value;
      renderWall();
      $('wall').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      const first = document.querySelector('#wall-grid .tile');
      (first || $('wall-title')).focus({ preventScroll: true });
    });
    $('print-wall').addEventListener('click', () => {
      document.body.classList.add('print-wall');
      const done = () => {
        document.body.classList.remove('print-wall');
        window.removeEventListener('afterprint', done);
      };
      window.addEventListener('afterprint', done);
      window.print();
    });
  }

  // 5) words.csv 읽기 — 웹 주소면 fetch(8초 감시). 파일로 열었거나 읽기에 실패하면
  //    js/words-embed.js의 사본(window.SW_WORDS_CSV)을 쓰고, 사본도 없으면 교사가 직접 고른다.
  function useText(text) {
    const dataset = Data.loadWords(String(text).replace(/^﻿/, ''));
    state.entries = dataset.entries;
    state.level = 'all';
    document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c.getAttribute('data-level') === 'all')));
    $('wall-notice').hidden = state.entries.length > 0;
    if (!state.entries.length) {
      say($('wall-notice-detail'), '선생님: words.csv에서 쓸 단어(active가 Y인 행)를 찾지 못했어요. 첫 줄에 word 열이 있는지 확인해 주세요.');
    }
    $('print-wall').disabled = !state.entries.length;
    setupChips(dataset);
    renderWall();
    setupToday(new Date());
  }

  function showNotice(local) {
    $('wall-notice').hidden = false;
    say($('wall-notice-detail'), local
      ? '선생님: home.html을 바로 열면 브라우저가 파일 읽기를 막아요. 폴더의 「로컬에서-열기.cmd」로 연 뒤 주소 끝을 /home.html로 바꾸거나, 아래에서 words.csv를 직접 골라 주세요.'
      : '선생님: words.csv가 home.html과 같은 폴더에 있는지 확인해 주세요. 아래에서 직접 고를 수도 있어요.');
  }

  function embeddedCsv() {
    return typeof window.SW_WORDS_CSV === 'string' && window.SW_WORDS_CSV.trim() ? window.SW_WORDS_CSV : '';
  }

  function loadWords() {
    if (location.protocol === 'file:' || typeof fetch !== 'function') {
      if (embeddedCsv()) useText(embeddedCsv()); else showNotice(true);
      return;
    }
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    let timer;
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => { if (ctrl) ctrl.abort(); reject(new Error('timeout')); }, LOAD_TIMEOUT_MS);
    });
    const request = fetch('words.csv?t=' + Date.now(), { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
    Promise.race([request, timeout])
      .then(useText, () => { if (embeddedCsv()) useText(embeddedCsv()); else showNotice(false); })
      .then(() => clearTimeout(timer));
  }

  function bindFilePick() {
    $('wall-file').addEventListener('change', event => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => useText(reader.result);
      reader.onerror = () => say($('wall-notice-detail'), '파일을 읽지 못했어요. 다시 골라 주세요.');
      reader.readAsText(file, 'utf-8');
    });
  }

  function start() {
    placeCharacters();
    bindToday();
    bindWall();
    bindFilePick();
    if (TTS) TTS.init();
    loadWords();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
