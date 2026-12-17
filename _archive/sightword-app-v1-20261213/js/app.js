/* ==========================================================================
   app.js — 화면 흐름·활동 UI  (PRD 5장, 6장)
   [시작(음성 점검)] → [레벨 선택] → [활동 선택] → [활동 진행] → [결과]
   [교사용 점검 화면] 주소 끝 ?check
   의존: SWData(js/data.js), SWTTS(js/tts.js)
   ========================================================================== */
(function () {
  'use strict';

  var D = window.SWData;
  var T = window.SWTTS;
  var stage = document.getElementById('stage');
  var footerVoice = document.getElementById('footer-voice');
  var SKIP_KEY = 'sw-skip-voice';
  var IS_CHECK = /(^|[?&])check(=|&|$)/.test(location.search.slice(1));

  var S = {
    dataset: null,
    dataError: null,
    dataSource: '',
    loadedAt: null,
    dataPromise: null,
    voiceInit: null,       // T.init() Promise
    voiceOk: false,        // 학생이 [네]를 눌렀음
    bypass: readSkip(),    // 교사 우회(탭을 닫을 때까지만)
    level: null,
    screen: ''
  };

  var ACTIVITIES = [
    { key: 'flash',   name: '플래시카드', desc: '단어와 문장 보기',   icon: 'flash' },
    { key: 'listen',  name: '듣고 고르기', desc: '듣고 단어 찾기',     icon: 'listen' },
    { key: 'match',   name: '짝 맞추기',   desc: '소리와 단어 짝 찾기', icon: 'match' },
    { key: 'context', name: '문맥 학습',   desc: '문장 빈칸 채우기',   icon: 'context' }
  ];
  var LEVELS = [
    { n: 1, name: '레벨 1', meta: '1~2글자 단어' },
    { n: 2, name: '레벨 2', meta: '3글자 단어' }
  ];
  var PRAISE = [
    ['Great!', '잘했어요!'], ['Good job!', '최고예요!'], ['Super!', '멋져요!'],
    ['Yes!', '맞았어요!'], ['Nice!', '훌륭해요!']
  ];

  /* ── 작은 도구들 ──────────────────────────────────────────────────── */
  function readSkip() {
    try { return sessionStorage.getItem(SKIP_KEY) === '1'; } catch (e) { return false; }
  }
  function setBypass(enabled) {
    S.bypass = enabled;
    try {
      if (enabled) sessionStorage.setItem(SKIP_KEY, '1');
      else sessionStorage.removeItem(SKIP_KEY);
    } catch (e) { /* 저장이 제한된 기기에서는 현재 화면의 상태만 사용한다. */ }
  }

  function leaveCheck() {
    IS_CHECK = false;
    var url = new URL(location.href);
    url.searchParams.delete('check');
    history.replaceState(null, '', url.href);
  }

  /** DOM 만들기. CSV 내용은 항상 text로만 넣는다(HTML로 해석하지 않음). */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'svg') el.innerHTML = v;            // 코드 안 고정 SVG 문자열만
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.setAttribute('style', v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    el.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  function en(text, cls) { return h('span', { class: 'en' + (cls ? ' ' + cls : ''), lang: 'en', text: text }); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  var screenId = 0;
  var voicePanel = null;   // 현재 화면에서만 음성 목록 변경을 받는다.
  /** 화면 바꾸기: 소리·예약 동작을 모두 끊고 새로 그린다. */
  function go(name, render) {
    screenId++;
    voicePanel = null;
    T.stop();
    S.screen = name;
    stage.replaceChildren();
    window.scrollTo(0, 0);
    render(screenId);
    // 화면 읽기 프로그램용으로 새 화면 제목에 초점 (테두리는 CSS에서 숨김)
    var focusTarget = stage.querySelector('h1, h2');
    if (focusTarget) { focusTarget.setAttribute('tabindex', '-1'); focusTarget.focus({ preventScroll: true }); }
  }
  /** 현재 화면이 그대로일 때만 실행되는 지연 동작 */
  function after(ms, fn) {
    var id = screenId;
    return setTimeout(function () { if (id === screenId) fn(); }, ms);
  }

  // 다시 듣기로 교체된 발화나 떠난 화면의 완료 신호로 다음 동작을 열지 않는다.
  function afterPlayback(id, playback, done) {
    playback.then(function (result) {
      if (id === screenId && result !== 'cancelled') done();
    });
  }

  /* ── 효과음 (Web Audio, 파일 없음) ─────────────────────────────────── */
  var actx = null;
  function audio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!actx) { try { actx = new AC(); } catch (e) { return null; } }
    if (actx.state === 'suspended') { try { actx.resume(); } catch (e) { /* noop */ } }
    return actx;
  }
  function tone(ctx, freq, start, dur, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(start); o.stop(start + dur + 0.05);
  }
  function chime(kind) {
    var ctx = audio();
    if (!ctx) return;
    var t = ctx.currentTime + 0.01;
    var notes = kind === 'fanfare' ? [523.25, 659.25, 783.99, 1046.5] : [783.99, 1174.66];
    notes.forEach(function (f, i) { tone(ctx, f, t + i * 0.11, 0.32, 0.16); });
  }
  // 아이패드: 첫 터치 때 오디오를 깨워 둔다
  document.addEventListener('pointerdown', function unlock() {
    audio();
    document.removeEventListener('pointerdown', unlock);
  });

  /* ── 아이콘 (자체 제작 단순 SVG) ──────────────────────────────────── */
  var ICON = {
    speaker: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
    flash: '<svg viewBox="0 0 72 72" aria-hidden="true"><rect x="16" y="10" width="40" height="52" rx="6" fill="#FED902" transform="rotate(-8 36 36)"/><rect x="18" y="12" width="40" height="52" rx="6" fill="#fff" stroke="#4A4639" stroke-width="3"/><text x="38" y="46" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="22" fill="#4A4639">Aa</text></svg>',
    listen: '<svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30" fill="#19C8B9"/><path d="M18 30v12h8l10 8V22l-10 8h-8z" fill="#fff"/><path d="M44 28a10 10 0 0 1 0 16M49 22a17 17 0 0 1 0 28" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/></svg>',
    match: '<svg viewBox="0 0 72 72" aria-hidden="true"><rect x="6" y="14" width="26" height="36" rx="5" fill="#19C8B9" stroke="#4A4639" stroke-width="3"/><path d="M13 29v8h5l6 5V24l-6 5z" fill="#fff"/><rect x="40" y="22" width="26" height="36" rx="5" fill="#FED902" stroke="#4A4639" stroke-width="3"/><text x="53" y="46" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="14" fill="#4A4639">abc</text><path d="M30 56c6 6 14 6 18 2" stroke="#DE6A6C" stroke-width="4" fill="none" stroke-linecap="round"/></svg>',
    context: '<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M8 16c10-4 20-4 28 2v40c-8-6-18-6-28-2z" fill="#fff" stroke="#4A4639" stroke-width="3" stroke-linejoin="round"/><path d="M64 16c-10-4-20-4-28 2v40c8-6 18-6 28-2z" fill="#B5DDBF" stroke="#4A4639" stroke-width="3" stroke-linejoin="round"/><path d="M14 28h14M14 36h8M42 28h16M42 36h16" stroke="#4A4639" stroke-width="3" stroke-linecap="round"/><path d="M24 36h8" stroke="#DB701F" stroke-width="4" stroke-linecap="round"/></svg>',
    abc: '<svg viewBox="0 0 48 48" aria-hidden="true"><text x="24" y="31" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="18" fill="#4A4639">abc</text></svg>',
    star: '<svg class="star" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 L62 38 L96 39 L69 60 L79 93 L50 74 L21 93 L31 60 L4 39 L38 38 Z"/></svg>'
  };

  function listenButton(onClick, label) {
    return h('button', { type: 'button', class: 'listen-btn', onclick: onClick, svg: ICON.speaker },
      h('span', { text: label || '다시 듣기' }));
  }

  /* ── 데이터 불러오기 (PRD 4.6: 저장본 쓰지 않기) ─────────────────── */
  var dataVersion = 0;

  // 웹 요청과 직접 고른 파일 중 가장 최근에 시작한 읽기만 데이터에 반영한다.
  function readCSV(source, read, abort) {
    var version = ++dataVersion;
    var timeout;
    var limit = new Promise(function (_, reject) {
      timeout = setTimeout(function () {
        reject(new Error('단어 파일을 읽는 시간이 너무 길어요.'));
        if (abort) abort();
      }, 15000);
    });
    S.dataPromise = Promise.race([read, limit]).then(function (text) {
      if (version !== dataVersion) return;
      S.dataset = D.loadWords(text);
      S.dataError = null;
      S.dataSource = source;
      S.loadedAt = new Date();
    }).catch(function (err) {
      if (version !== dataVersion) return;
      S.dataError = err;
      S.dataset = null;
    }).finally(function () { clearTimeout(timeout); });
    return S.dataPromise;
  }

  function loadData() {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var options = { cache: 'no-store' };
    if (controller) options.signal = controller.signal;
    var read = fetch('words.csv?t=' + Date.now(), options).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    });
    return readCSV('words.csv (웹에서 불러옴)', read, function () {
      if (controller) controller.abort();
    });
  }

  /** 웹 주소 없이 파일로 열었을 때: 교사가 words.csv를 직접 고른다 */
  function filePicker(onLoaded) {
    var input = h('input', { type: 'file', accept: '.csv,text/csv' });
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) return;
      input.disabled = true;
      var reader = new FileReader();
      var read = new Promise(function (resolve, reject) {
        reader.onload = function () { resolve(String(reader.result || '')); };
        reader.onerror = function () { reject(reader.error); };
        reader.readAsText(f, 'utf-8');
      });
      readCSV(f.name + ' (직접 고른 파일)', read, function () { reader.abort(); }).then(onLoaded);
    });
    return input;
  }
  function dataProblemNotice(onLoaded) {
    var local = location.protocol === 'file:';
    return h('div', { class: 'notice', role: 'alert' },
      h('div', { text: '단어 파일(words.csv)을 불러오지 못했어요. 선생님께 알려 주세요.' }),
      h('div', { class: 'muted', style: 'margin-top:8px;font-weight:400',
        text: local
          ? '선생님: 컴퓨터에서 index.html을 바로 열면 브라우저가 파일 읽기를 막아요. 폴더의 「로컬에서-열기.cmd」로 열거나, 아래에서 words.csv를 직접 골라 주세요.'
          : '선생님: words.csv가 index.html과 같은 폴더에 있는지 확인해 주세요. 아래에서 직접 고를 수도 있어요.' }),
      filePicker(onLoaded));
  }

  function updateFooter() {
    var snap = T.snapshot();
    footerVoice.textContent = snap.label
      ? '음성: ' + snap.label + (snap.allFailed ? ' (재생 실패)' : '')
      : (snap.ready ? '음성: 영어 음성 없음' : '');
  }
  T.on('change', function (snap) {
    updateFooter();
    if (voicePanel) voicePanel(snap);
    if (snap.ready && !snap.candidates.length && S.voiceOk && !S.bypass && !IS_CHECK) {
      S.voiceOk = false;
      renderStart();
    }
  });
  T.on('allfailed', function () {
    if (S.bypass || IS_CHECK) return;
    S.voiceOk = false;
    if (S.screen !== 'start') renderStart();
  });

  // CSV를 기다리는 중에도 [처음으로]나 음성 오류가 이전 이동 요청을 무효화한다.
  function goLevels() {
    go('loading', function (id) {
      stage.append(h('p', { class: 'voice-status', role: 'status', text: '단어를 불러오고 있어요.' }));
      S.dataPromise.then(function () {
        if (id !== screenId) return;
        if (!S.bypass && (!S.voiceOk || !T.snapshot().hasEnglish)) {
          S.voiceOk = false;
          renderStart();
          return;
        }
        if (S.dataset) renderLevels();
        else renderStart();
      });
    });
  }

  /* ── 1. 시작 화면 (음성 점검, PRD 5.1) ─────────────────────────────── */
  function renderStart() {
    go('start', function (id) {
      var status = h('p', { class: 'voice-status', 'aria-live': 'polite' });
      var actions = h('div', { class: 'btn-row' });
      var question = h('div', { hidden: true });
      var alertBox = h('div', { hidden: true });
      var label = h('p', { class: 'voice-label' });
      var dataBox = h('div');
      var canCheck = null;
      var helloRequest = 0;

      stage.append(h('section', { class: 'panel' },
        h('div', { class: 'sign' },
          en('Sight Words', 'sign__en'),
          h('span', { class: 'sign__ko', text: '영어 단어 소풍' })),
        h('h1', { class: 'sr-only', text: '시작 화면' }),
        status, question, actions, alertBox, dataBox, label));

      function showLabel(snap) {
        label.replaceChildren();
        if (snap.label) label.append('음성: ', en(snap.label), snap.allFailed ? ' (재생 실패)' : '');
        updateFooter();
      }

      function checkData() {
        if (id !== screenId) return;
        dataBox.replaceChildren();
        if (!S.dataset && S.dataError) dataBox.append(dataProblemNotice(checkData));
      }
      S.dataPromise.then(checkData);

      function showNoVoice() {
        S.voiceOk = false;
        status.textContent = '';
        actions.replaceChildren();
        question.hidden = true;
        alertBox.hidden = false;
        alertBox.replaceChildren(h('div', { class: 'alert', role: 'alert' },
          en('Please tell your teacher.', 'alert__en'),
          h('span', { class: 'alert__ko', text: '(선생님께 알려 주세요)' })),
          h('div', { class: 'btn-row' },
            listenButton(function () { T.playAnyVoice('Please tell your teacher.'); }, '안내 듣기')));
      }

      function recheck() {
        setBypass(false);
        S.voiceOk = false;
        T.resetFailures();
        renderStart();
      }

      function askToListen() {
        var yes = h('button', { type: 'button', class: 'btn btn--primary', text: '네', disabled: true,
          onclick: function () {
            if (yes.disabled || id !== screenId || !T.snapshot().hasEnglish) return;
            S.voiceOk = true;
            goLevels();
          } });
        function sayHello() {
          var request = ++helloRequest;
          yes.disabled = true;
          status.textContent = '“Hello”가 들리는지 확인해요.';
          T.play('Hello').then(function (res) {
            if (id !== screenId || request !== helloRequest || res === 'cancelled') return;
            var snap = T.snapshot();
            updateVoiceCheck(snap);
            if (!snap.hasEnglish) return;
            yes.disabled = res !== 'done';
            status.textContent = yes.disabled ? '소리가 나지 않았어요. 다시 듣기를 눌러 주세요.' : '';
          });
        }

        actions.replaceChildren();
        question.hidden = false;
        question.replaceChildren(
          h('p', { class: 'voice-status', text: '소리가 잘 들리나요?' }),
          h('div', { class: 'btn-row' }, yes,
            h('button', { type: 'button', class: 'btn btn--secondary', text: '다시 듣기', onclick: sayHello })));
        sayHello();   // 첫 speak()는 클릭 처리 안에서 동기 호출한다.
      }

      function updateVoiceCheck(snap) {
        if (id !== screenId || !snap.ready) return;
        showLabel(snap);
        if (canCheck === snap.hasEnglish) return;
        canCheck = snap.hasEnglish;
        helloRequest++;
        if (!canCheck) { showNoVoice(); return; }
        alertBox.hidden = true;
        status.textContent = '이어폰을 끼고 버튼을 눌러 보세요.';
        actions.replaceChildren(h('button', { type: 'button', class: 'btn btn--primary',
          svg: ICON.speaker, onclick: askToListen }, h('span', { text: '소리 확인' })));
      }

      if (S.voiceOk || S.bypass) {
        status.textContent = S.bypass ? '선생님이 음성 점검을 건너뛰었어요.' : '소리 확인을 마쳤어요.';
        actions.append(
          h('button', { type: 'button', class: 'btn btn--primary', onclick: goLevels, text: '시작하기' }),
          h('button', { type: 'button', class: 'btn btn--secondary', onclick: recheck, text: '소리 다시 확인' }));
        voicePanel = showLabel;
      } else {
        status.append(h('span', { class: 'loading-dots', text: '준비 중' }));
        voicePanel = updateVoiceCheck;
      }
      S.voiceInit.then(function () {
        if (id !== screenId) return;
        T.refreshVoices();
        voicePanel(T.snapshot());
      });
    });
  }

  /* ── 2. 레벨 선택 (PRD 5.2) ─────────────────────────────────────── */
  function renderLevels() {
    go('levels', function () {
      var grid = h('div', { class: 'choice-grid' });
      LEVELS.forEach(function (L) {
        var words = (S.dataset.byLevel[L.n] || []).map(function (e) { return e.word; });
        var empty = words.length === 0;
        grid.append(h('button', {
          type: 'button', class: 'choice choice--l' + L.n, disabled: empty,
          onclick: function () { S.level = L.n; renderActivities(); }
        },
          empty ? h('span', { class: 'choice__badge', text: '준비 중' }) : null,
          h('span', { class: 'choice__title', text: L.name }),
          h('span', { class: 'choice__meta', text: L.meta }),
          en(words.slice(0, 6).join('  '), 'choice__examples')));
      });
      stage.append(h('section', { class: 'panel panel--plain' },
        h('h1', { class: 'screen-title on-meadow', text: '레벨을 골라요' }),
        h('p', { class: 'screen-sub on-meadow', text: '처음이면 레벨 1부터 해 봐요.' }),
        grid));
    });
  }

  /* ── 3. 활동 선택 (PRD 5.3) ─────────────────────────────────────── */
  function renderActivities() {
    go('activities', function () {
      var avail = D.availability(S.dataset, S.level);
      var grid = h('div', { class: 'choice-grid' });
      ACTIVITIES.forEach(function (A) {
        var ok = avail[A.key] && avail[A.key].ok;
        grid.append(h('button', {
          type: 'button', class: 'choice', disabled: !ok,
          onclick: function () { startActivity(A.key); }
        },
          ok ? null : h('span', { class: 'choice__badge', text: '준비 중' }),
          h('span', { class: 'choice__icon', svg: ICON[A.icon] }),
          h('span', { class: 'choice__title', text: A.name }),
          h('span', { class: 'choice__meta', text: A.desc })));
      });
      stage.append(h('section', { class: 'panel panel--plain' },
        h('h1', { class: 'screen-title on-meadow', text: '무엇을 할까요?' }),
        h('p', { class: 'screen-sub on-meadow', text: '레벨 ' + S.level + ' · 하고 싶은 활동을 골라요.' }),
        grid,
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn btn--secondary', text: '레벨 바꾸기', onclick: renderLevels }))));
    });
  }

  function startActivity(key) {
    if (key === 'flash') return runFlash();
    if (key === 'listen') return runListen();
    if (key === 'match') return runMatch();
    if (key === 'context') return runContext();
  }

  function activityName(key) {
    for (var i = 0; i < ACTIVITIES.length; i++) if (ACTIVITIES[i].key === key) return ACTIVITIES[i].name;
    return '';
  }
  function head(key, index, total, extra) {
    var pct = Math.round((index / total) * 100);
    return h('div', { class: 'activity-head' },
      h('h1', { class: 'activity-head__name', text: activityName(key) }),
      extra || null,
      h('div', { class: 'progress', 'aria-label': total + '개 중 ' + Math.min(index + 1, total) + '번째' },
        h('span', { text: Math.min(index + 1, total) + ' / ' + total }),
        h('span', { class: 'progress__track' }, h('span', { class: 'progress__bar', style: '--progress:' + pct + '%' }))));
  }
  function praiseNode() {
    var p = pick(PRAISE);
    return h('div', { class: 'praise pop', role: 'status' }, en(p[0]), h('span', { text: p[1] }));
  }

  /** 문장에서 대상 단어를 표시한 노드 (플래시카드 예문용) */
  function sentenceWithMark(sentence, word) {
    var b = D.blankSentence(sentence, word);
    if (!b) return [sentence];
    return [b.before, h('mark', { text: b.original }), b.after];
  }

  /* ── 6.1 플래시카드 ─────────────────────────────────────────────── */
  function runFlash() {
    var round = D.buildFlashRound(S.dataset, S.level);
    if (!round) return renderActivities();
    var i = 0;

    function show() {
      go('flash', function (id) {
        var e = round[i];
        var sentenceBox = h('div', { class: 'sentence-box', 'aria-live': 'polite' });
        var nextBtn = h('button', {
          type: 'button', class: 'btn btn--primary', disabled: true,
          text: i < round.length - 1 ? '다음' : '끝내기',
          onclick: function () {
            if (i < round.length - 1) { i++; show(); }
            else renderResult({ key: 'flash' });
          }
        });
        var revealed = false;
        function reveal() {
          if (revealed) return;
          revealed = true;
          sentenceBox.append(h('div', { class: 'fade-in' },
            h('p', { class: 'sentence en', lang: 'en' }, sentenceWithMark(e.sentence, e.word)),
            e.sentenceKo ? h('p', { class: 'translation', text: e.sentenceKo }) : null));
          nextBtn.disabled = false;
        }
        function speak() {
          afterPlayback(id, T.play([{ text: e.word, pause: 450 }, { text: e.sentence }]), reveal);
        }
        stage.append(h('section', { class: 'panel' },
          head('flash', i, round.length),
          h('div', { class: 'flashcard' }, en(e.word, 'flashcard__word')),
          listenButton(speak),
          sentenceBox,
          h('div', { class: 'btn-row' }, nextBtn)));
        speak();
      });
    }
    show();
  }

  /* ── 6.2 듣고 고르기 ─────────────────────────────────────────────── */
  function runListen() {
    var round = D.buildListenRound(S.dataset, S.level);
    if (!round) return renderActivities();
    var i = 0, firstTry = 0;

    function show() {
      go('listen', function (id) {
        var q = round[i];
        var missed = false, solved = false, ready = false;
        var praise = h('div', { class: 'praise' });
        var opts = h('div', { class: 'options' });
        var replay = listenButton(speak);
        function speak() {
          if (solved) return;
          afterPlayback(id, T.playWordTwice(q.answer.word), function () {
            if (ready) return;
            ready = true;
            opts.querySelectorAll('button').forEach(function (button) { button.disabled = false; });
          });
        }
        q.options.forEach(function (w) {
          var b = h('button', { type: 'button', class: 'option en', lang: 'en', text: w, disabled: true });
          b.addEventListener('click', function () {
            if (!ready || solved || b.classList.contains('is-wrong')) return;
            if (w === q.answer.word) {
              solved = true;
              replay.disabled = true;
              if (!missed) firstTry++;
              T.stop();
              chime();
              b.classList.add('is-correct');
              opts.classList.add('is-locked');
              praise.replaceWith(praise = praiseNode());
              after(1400, function () {
                if (i < round.length - 1) { i++; show(); }
                else renderResult({ key: 'listen', stars: D.starsA(firstTry), score: firstTry, total: round.length });
              });
            } else {
              missed = true;
              b.classList.add('is-wrong');
              b.setAttribute('aria-disabled', 'true');
            }
          });
          opts.append(b);
        });
        stage.append(h('section', { class: 'panel' },
          head('listen', i, round.length),
          h('p', { class: 'prompt-line', text: '잘 듣고 알맞은 단어를 골라요.' }),
          replay, opts, praise));
        speak();
      });
    }
    show();
  }

  /* ── 6.3 짝 맞추기 ───────────────────────────────────────────────── */
  function shuffle(arr) {
    var a = arr.slice();
    for (var k = a.length - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var t = a[k]; a[k] = a[j]; a[j] = t;
    }
    return a;
  }

  function runMatch() {
    var entries = D.buildMatchRound(S.dataset, S.level);
    if (!entries) return renderActivities();
    var cards = shuffle([].concat(
      entries.map(function (e) { return { type: 'sound', word: e.word }; }),
      entries.map(function (e) { return { type: 'word', word: e.word }; })));
    var mistakes = 0, pairs = 0, up = [], lock = false;

    go('match', function (id) {
      var mistakeLabel = h('span', { class: 'mistakes', text: '실수 0번' });
      var praise = h('div', { class: 'praise' });
      var grid = h('div', { class: 'match-grid' });
      var lastSound = null, playing = null, resultReady = false;
      var replay = listenButton(playLastSound);
      replay.disabled = true;

      function playLastSound() {
        if (!lastSound) return;
        var playback = T.playWordTwice(lastSound);
        playing = playback;
        playback.then(function () {
          if (playing !== playback || id !== screenId) return;
          playing = null;
          finishMatch();
        });
      }

      function finishMatch() {
        // 칭찬 표시 시간과 마지막 두 번의 낭독이 모두 끝나야 결과로 넘어간다.
        if (!resultReady || playing || id !== screenId) return;
        renderResult({ key: 'match', stars: D.starsB(mistakes), mistakes: mistakes });
      }

      cards.forEach(function (c, idx) {
        var front = c.type === 'sound'
          ? h('span', { class: 'mcard__face mcard__front' }, h('span', { class: 'mcard__icon', svg: ICON.speaker }))
          : h('span', { class: 'mcard__face mcard__front' }, en(c.word, 'mcard__word'));
        var back = c.type === 'sound'
          ? h('span', { class: 'mcard__face mcard__back mcard__back--sound' }, h('span', { class: 'mcard__icon', svg: ICON.speaker }),
              h('span', { class: 'mcard__back-label', text: '소리' }))
          : h('span', { class: 'mcard__face mcard__back mcard__back--word' }, h('span', { class: 'mcard__icon mcard__icon--abc', svg: ICON.abc }),
              h('span', { class: 'mcard__back-label', text: '단어' }));
        var btn = h('button', { type: 'button', class: 'mcard', 'aria-label': (c.type === 'sound' ? '소리 카드' : '단어 카드') + ' ' + (idx + 1) },
          h('span', { class: 'mcard__inner' }, back, front));
        c.el = btn;
        c.front = front;
        btn.addEventListener('click', function () { flip(idx); });
        grid.append(btn);
      });

      function setUp(c, isUp) {
        c.up = isUp;
        c.el.classList.toggle('is-up', isUp);
        c.el.setAttribute('aria-label', (c.type === 'sound' ? '소리 카드' : '단어 카드') +
          (isUp && c.type === 'word' ? ' ' + c.word : '') + (isUp ? ' (펼침)' : ''));
      }

      function flip(idx) {
        var c = cards[idx];
        if (lock || c.done) return;
        if (c.up) {                         // 펼친 소리 카드를 다시 누르면 다시 듣기
          if (c.type === 'sound') playLastSound();
          return;
        }
        if (!up.length) {
          praise.replaceChildren();
          praise.classList.remove('pop');
        }
        setUp(c, true);
        if (c.type === 'sound') {
          lastSound = c.word;
          replay.disabled = false;
          playLastSound();
        } else {
          T.stop();   // 다른 카드를 뒤집으면 이전 소리는 멈춤
        }
        up.push(idx);
        if (up.length < 2) return;

        var a = cards[up[0]], b = cards[up[1]];
        up = [];
        if (a.word === b.word && a.type !== b.type) {
          a.done = b.done = true;
          pairs++;
          chime();
          [a, b].forEach(function (x) {
            x.el.classList.add('is-done');
            x.el.setAttribute('aria-label', '짝 완성 ' + x.word);
            if (x.type === 'sound') x.front.append(en(x.word, 'mcard__small'));
          });
          praise.replaceWith(praise = praiseNode());
          if (pairs === entries.length) {
            after(1300, function () {
              resultReady = true;
              finishMatch();
            });
          }
        } else {
          mistakes++;
          mistakeLabel.textContent = '실수 ' + mistakes + '번';
          lock = true;
          a.el.classList.add('is-miss'); b.el.classList.add('is-miss');
          after(1100, function () {
            a.el.classList.remove('is-miss'); b.el.classList.remove('is-miss');
            setUp(a, false); setUp(b, false);
            lock = false;
          });
        }
      }

      stage.append(h('section', { class: 'panel' },
        h('div', { class: 'activity-head' },
          h('h1', { class: 'activity-head__name', text: activityName('match') }),
          replay, mistakeLabel),
        h('p', { class: 'prompt-line', text: '소리 카드를 눌러 듣고, 같은 단어 카드를 찾아요.' }),
        h('div', { class: 'match-legend' },
          h('span', null, h('i', { class: 'swatch swatch--sound' }), '소리 카드'),
          h('span', null, h('i', { class: 'swatch swatch--word' }), '단어 카드')),
        grid, praise));
    });
  }

  /* ── 6.4 문맥 학습 ───────────────────────────────────────────────── */
  function runContext() {
    var round = D.buildContextRound(S.dataset, S.level);
    if (!round) return renderActivities();
    var i = 0, firstTry = 0;

    function show() {
      go('context', function (id) {
        var q = round[i];
        var e = q.entry;
        var missed = false, solved = false;
        var blank = h('span', { class: 'blank', 'aria-label': '빈칸' }, ' ');
        var sentence = h('p', { class: 'context-sentence en', lang: 'en' }, q.blank.before, blank, q.blank.after);
        var after1 = h('div', { 'aria-live': 'polite' });
        var praise = h('div', { class: 'praise' });
        var opts = h('div', { class: 'options' });
        var nextRow = h('div', { class: 'btn-row', hidden: true });
        var repeatTimer;
        function speak() {
          // 정답 후 직접 다시 듣기를 누르면 예약된 낭독을 대신한다.
          clearTimeout(repeatTimer);
          var playback = T.play(e.sentence);
          if (solved) afterPlayback(id, playback, function () { nextRow.hidden = false; });
        }

        q.options.forEach(function (w) {
          var b = h('button', { type: 'button', class: 'option en', lang: 'en', text: w });
          b.addEventListener('click', function () {
            if (solved || b.classList.contains('is-wrong')) return;
            if (w === e.word) {
              solved = true;
              if (!missed) firstTry++;
              T.stop();
              chime();
              b.classList.add('is-correct');
              opts.classList.add('is-locked');
              // 정답 확인 단계에서만: 원래 표기로 채우고 강조 + 한글 해석 (PRD 6.4)
              blank.textContent = q.blank.original;
              blank.classList.add('is-filled');
              blank.removeAttribute('aria-label');
              if (e.sentenceKo) after1.append(h('p', { class: 'translation fade-in', text: e.sentenceKo }));
              praise.replaceWith(praise = praiseNode());
              repeatTimer = after(450, speak);
            } else {
              missed = true;
              b.classList.add('is-wrong');
              b.setAttribute('aria-disabled', 'true');
            }
          });
          opts.append(b);
        });
        nextRow.append(h('button', {
          type: 'button', class: 'btn btn--primary',
          text: i < round.length - 1 ? '다음' : '끝내기',
          onclick: function () {
            if (nextRow.hidden || id !== screenId) return;
            if (i < round.length - 1) { i++; show(); }
            else renderResult({ key: 'context', stars: D.starsA(firstTry), score: firstTry, total: round.length });
          }
        }));
        stage.append(h('section', { class: 'panel' },
          head('context', i, round.length),
          h('p', { class: 'prompt-line', text: '문장을 듣고 빈칸에 들어갈 단어를 골라요.' }),
          listenButton(speak),
          sentence, after1, opts, praise, nextRow));
        speak();
      });
    }
    show();
  }

  /* ── 6.6 결과 화면 ───────────────────────────────────────────────── */
  function renderResult(r) {
    go('result', function () {
      var body;
      if (r.key === 'flash') {
        body = [
          h('div', { class: 'done-badge', text: '완료!' }),
          h('p', { class: 'result-msg', text: '카드 10장을 모두 봤어요!' })];
      } else {
        var stars = h('div', { class: 'stars', role: 'img', 'aria-label': '별 ' + r.stars + '개' });
        for (var k = 1; k <= 3; k++) {
          var s = h('span', { svg: ICON.star });
          var svg = s.firstChild;
          svg.setAttribute('class', 'star ' + (k <= r.stars ? 'is-on' : 'is-off'));
          stars.append(svg);
        }
        var msg = r.stars === 3 ? '최고예요! 정말 잘했어요!' : r.stars === 2 ? '잘했어요! 조금만 더 해 봐요!' : '끝까지 해냈어요! 다시 도전해 봐요!';
        var detail = r.key === 'match'
          ? '실수 ' + r.mistakes + '번'
          : '처음에 맞힌 문제 ' + r.score + ' / ' + r.total;
        body = [stars, h('p', { class: 'result-msg', text: msg }), h('p', { class: 'result-detail', text: detail })];
      }
      stage.append(h('section', { class: 'panel' },
        h('h1', { class: 'screen-title', text: activityName(r.key) + ' 결과' }),
        body,
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn btn--primary', 'data-autofocus': true, text: '다시 하기', onclick: function () { startActivity(r.key); } }),
          h('button', { type: 'button', class: 'btn btn--sun', text: '다른 활동', onclick: renderActivities }),
          h('button', { type: 'button', class: 'btn btn--secondary', text: '처음으로', onclick: renderStart }))));
      chime('fanfare');
    });
  }

  /* ── 교사용 점검 화면 (PRD 5.5, 읽기 전용) ────────────────────────── */
  function renderCheck() {
    go('check', function (id) {
      var voiceSec = h('section', { class: 'panel check' });
      var dataSec = h('section', { class: 'panel check' });
      var skipSec = h('section', { class: 'panel check' });
      stage.append(
        h('p', { class: 'check-banner', text: '교사용 점검 화면입니다. 학생에게 이 주소(?check)를 공유하지 마세요. 읽기 전용이며, 단어 수정은 words.csv로만 해요.' }),
        voiceSec, dataSec, skipSec);

      // 음성
      voiceSec.append(h('h1', { text: '음성', style: 'margin:0 0 12px;font-size:24px;font-weight:800' }),
        h('p', { class: 'loading-dots', text: '음성 목록 확인 중' }));
      voicePanel = drawVoices;
      S.voiceInit.then(drawVoices);
      function drawVoices() {
        if (id !== screenId) return;
        T.refreshVoices();
        var snap = T.snapshot();
        updateFooter();
        voiceSec.replaceChildren(h('h2', { text: '음성' }));
        if (!snap.supported) {
          voiceSec.append(h('p', { class: 'bad', text: '이 브라우저는 음성 합성을 지원하지 않아요.' }));
          return;
        }
        voiceSec.append(h('p', null, '선택된 음성: ',
          snap.voice ? h('b', null, en(snap.label)) : h('b', { class: 'bad', text: '영어 음성 없음' }),
          snap.allFailed ? h('span', { class: 'bad', text: ' (모든 후보 재생 실패)' }) : null));
        var tbody = h('tbody');
        snap.candidates.forEach(function (v, k) {
          tbody.append(h('tr', { class: k === snap.index ? 'is-selected' : '' },
            h('td', { text: String(k + 1) }),
            h('td', null, en(v.name)),
            h('td', { text: T.normLang(v.lang) }),
            h('td', { text: T.isLocal(v) ? '기기 내' : '서버' })));
        });
        voiceSec.append(h('h3', { text: '감지된 영어 음성 ' + snap.candidates.length + '개 (위에서부터 사용 순서)' }));
        if (snap.candidates.length) {
          voiceSec.append(h('table', null,
            h('thead', null, h('tr', null, h('th', { text: '순서' }), h('th', { text: '이름' }), h('th', { text: '언어' }), h('th', { text: '구분' }))),
            tbody));
        } else {
          voiceSec.append(h('p', { class: 'bad', text: '영어 음성이 없어요. 기기 설정에서 영어 음성을 설치하거나 다른 브라우저로 점검해 주세요.' }));
        }
        voiceSec.append(h('p', { class: 'muted', text: '전체 음성 ' + snap.allVoices.length + '개 중 영어 ' + snap.candidates.length + '개. 같은 PC라도 브라우저마다 목록이 다를 수 있어요. 서버 음성은 학교망에서 막히면 소리가 안 날 수 있어요.' }));
        voiceSec.append(h('div', { class: 'btn-row', style: 'justify-content:flex-start' },
          listenButton(function () {
            T.play('Hello. The dog is big.').then(drawVoicesLater);
          }, '테스트 재생'),
          snap.allFailed ? h('button', { type: 'button', class: 'btn btn--secondary', text: '실패 기록 지우고 다시 시도',
            onclick: function () { T.resetFailures(); } }) : null));
      }
      function drawVoicesLater() { if (S.screen === 'check') drawVoices(); }

      // 데이터
      function drawData() {
        if (id !== screenId) return;
        dataSec.replaceChildren(h('h2', { text: '단어 데이터 (words.csv)' }));
        if (!S.dataset) {
          dataSec.append(h('p', { class: 'bad', text: '불러오기 실패: ' + (S.dataError ? S.dataError.message : '알 수 없음') }),
            dataProblemNotice(drawData));
          return;
        }
        var ds = S.dataset;
        dataSec.append(h('p', null, '불러온 곳: ' + S.dataSource + ' · ' + S.loadedAt.toLocaleTimeString('ko-KR')),
          h('p', null, '전체 ' + ds.stats.totalRows + '행 · 사용(active=Y) ' + ds.stats.activeRows +
            '행 · 사용 안 함(N) ' + ds.stats.inactiveRows + '행 · 무시 ' + ds.stats.ignoredRows +
            '행 · 중복 ' + ds.stats.duplicateRows + '행'));

        var tb = h('tbody');
        [1, 2, 3].forEach(function (n) {
          var av = D.availability(ds, n);
          var cell = function (k) {
            var a = av[k];
            return h('td', { class: a.ok ? 'ok' : 'bad', text: (a.ok ? '가능' : '준비 중') + ' (' + a.count + '/' + a.need + ')' });
          };
          tb.append(h('tr', null,
            h('td', { text: '레벨 ' + n + (n === 3 ? ' (1차 미사용)' : '') }),
            h('td', { text: String((ds.byLevel[n] || []).length) }),
            cell('flash'), cell('listen'), cell('match'), cell('context')));
        });
        dataSec.append(h('h3', { text: '레벨별 사용 단어 수와 활동 가능 여부 (사용 가능 단어 수/필요 수)' }),
          h('table', null,
            h('thead', null, h('tr', null, h('th', { text: '레벨' }), h('th', { text: '단어 수' }),
              h('th', { text: '플래시카드' }), h('th', { text: '듣고 고르기' }), h('th', { text: '짝 맞추기' }), h('th', { text: '문맥 학습' }))),
            tb));

        dataSec.append(h('h3', { text: '경고 ' + ds.warnings.length + '건' }));
        if (!ds.warnings.length) {
          dataSec.append(h('p', { class: 'ok', text: '문제가 없어요.' }));
        } else {
          var ul = h('ul', { class: 'warn-list' });
          ds.warnings.forEach(function (w) {
            ul.append(h('li', null,
              h('b', { text: (w.rowNumber ? w.rowNumber + '행' : '') + (w.word ? ' · ' : '') }),
              w.word ? en(w.word) : null,
              ' — ' + w.message + ' ', h('code', { text: w.code })));
          });
          dataSec.append(ul);
        }
        dataSec.append(h('div', { class: 'btn-row', style: 'justify-content:flex-start' },
          h('button', { type: 'button', class: 'btn btn--secondary', text: '다시 불러오기',
            onclick: function () {
              if (this.disabled) return;
              this.disabled = true;
              this.textContent = '불러오는 중…';
              loadData().then(drawData);
            } })));
      }
      dataSec.append(h('p', { class: 'loading-dots', text: '불러오는 중' }));
      S.dataPromise.then(drawData);

      // 우회
      skipSec.append(h('h2', { text: '음성 점검 우회' }),
        h('p', { text: '학생 화면의 음성 점검을 건너뛰고 레벨 선택으로 바로 갑니다. 이 탭을 닫을 때까지만 유지되고 저장하지 않아요.' }),
        h('div', { class: 'btn-row', style: 'justify-content:flex-start' },
          h('button', { type: 'button', class: 'btn btn--sun', text: '음성 점검 건너뛰고 시작',
            onclick: function () {
              setBypass(true);
              leaveCheck();
              goLevels();
            } })));
    });
  }

  /* ── 시작 ─────────────────────────────────────────────────────────── */
  document.getElementById('home-btn').addEventListener('click', function () {
    if (IS_CHECK) leaveCheck();
    renderStart();
  });

  loadData();
  S.voiceInit = T.init(3000).then(function (snap) { updateFooter(); return snap; });

  if (IS_CHECK) renderCheck();
  else if (S.bypass) goLevels();
  else renderStart();

  // 점검·디버그용 (학생 화면에는 영향 없음)
  window.SWApp = { state: S, go: { start: renderStart, levels: renderLevels, activities: renderActivities, check: renderCheck } };
})();
