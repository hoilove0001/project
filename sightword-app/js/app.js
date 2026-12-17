/* ==========================================================================
   app.js — 몽글 단어숲 v2 화면 흐름·활동 UI  (PRD 5·6장, docs/v2-spec.md)
   [시작: 소리 확인(솔밤이)] → [숲길 지도: 레벨] → [활동 숲길] → [활동(담당 친구)]
     → [결과(점솔) + 새 친구] → 다시 하기 / 다른 활동 / 처음으로
   [친구 도감(소나무)] 상단 막대에서 언제든   [교사 점검 ?check (송울)]
   의존: SWData(data.js) · SWTTS(tts.js) · SWChars(characters.js) · SWProgress(progress.js) · SWUI(ui.js)
   ========================================================================== */
(function () {
  'use strict';

  var D = window.SWData;
  var T = window.SWTTS;
  var C = window.SWChars;
  var P = window.SWProgress;
  var UI = window.SWUI;
  var h = UI.h, en = UI.en, icon = UI.icon;

  var stage = document.getElementById('stage');
  var footerVoice = document.getElementById('footer-voice');
  var homeBtn = document.getElementById('home-btn');
  var dexBtn = document.getElementById('dex-btn');
  var dexCount = document.getElementById('dex-count');
  var dexDot = document.getElementById('dex-dot');
  var soundBtn = document.getElementById('sound-btn');
  var soundIco = document.getElementById('sound-ico');

  var SKIP_KEY = 'sw-skip-voice';
  var IS_CHECK = /(^|[?&])check(=|&|$)/.test(location.search.slice(1));

  // 저장소가 막힌 기기(사생활 보호 모드 등)에서는 이 창에서만 기억한다.
  function safeStorage() {
    try { return window.localStorage || null; } catch (e) { return null; }
  }
  var store = P.create(safeStorage());

  var S = {
    dataset: null,
    dataError: null,
    dataSource: '',
    loadedAt: null,
    dataPromise: null,
    dataDone: false,
    voiceInit: null,       // T.init() Promise
    voiceOk: false,        // 학생이 [네]를 눌렀음
    bypass: readSkip(),    // 교사 우회(탭을 닫을 때까지만)
    level: null,
    lastActivity: null,
    failCount: 0,          // 학습 낭독 연속 실패 수
    helloFails: 0,         // 소리 확인 Hello 연속 실패 수(권한 거절 포함). 2번이면 교사 안내
    voiceLost: false,      // 활동 중 소리가 끊겨 소리 확인으로 돌아왔음
    userActed: false,      // 첫 터치·키 입력 이후에만 안내를 자동으로 읽는다
    screen: ''
  };

  var ACTIVITIES = [
    // en·gem: 홈(home.html) 두 번째 장의 보석 버튼과 같은 영어 이름·보석 색
    { key: 'flash', name: '플래시카드', desc: '단어와 문장 보기', en: 'flash cards', gem: 'orange' },
    { key: 'listen', name: '듣고 고르기', desc: '듣고 단어 찾기', en: 'listen & pick', gem: 'yellow' },
    { key: 'match', name: '짝 맞추기', desc: '소리와 단어 짝 찾기', en: 'match up', gem: 'mint' },
    { key: 'context', name: '문맥 학습', desc: '문장 빈칸 채우기', en: 'fill the gap', gem: 'pink' }
  ];
  var LEVELS = [
    { n: 1, name: '레벨 1', meta: '1~2글자 단어' },
    { n: 2, name: '레벨 2', meta: '3글자 단어' }
  ];
  var SOCIAL = [
    '오늘 만난 단어 하나를 옆 친구에게 읽어 주세요.',
    '다시 들어 볼 단어를 친구와 번갈아 읽어 봐요.',
    '가장 마음에 드는 단어를 선생님께 들려 드려요.'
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
  // [처음으로]는 홈 화면(home.html) 맨 첫 장으로 간다. 읽던 소리는 먼저 멈춘다(페이지를 떠나도 계속 읽는 브라우저가 있음).
  var HOME_URL = 'home.html';
  function goHomePage() {
    T.stop();
    location.href = HOME_URL;
  }
  function activityName(key) {
    for (var i = 0; i < ACTIVITIES.length; i++) if (ACTIVITIES[i].key === key) return ACTIVITIES[i].name;
    return '';
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var k = a.length - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var t = a[k]; a[k] = a[j]; a[j] = t;
    }
    return a;
  }
  function addOnce(list, word) { if (list.indexOf(word) < 0) list.push(word); }
  function starSvg() { return h('span', { class: 'star', 'aria-hidden': 'true', svg: UI.ICON.star }); }
  function canPlay() { return !!S.dataset && (S.bypass || S.voiceOk); }

  /* ── 설정·상단 막대 ───────────────────────────────────────────────── */
  function applySettings() {
    var st = store.get().settings;
    UI.setSound(st.sound);
    UI.setReduce(st.reduceMotion);
    soundBtn.setAttribute('aria-pressed', String(st.sound));
    soundBtn.title = st.sound ? '효과음 켜짐' : '효과음 꺼짐';
    soundIco.innerHTML = UI.ICON[st.sound ? 'note' : 'noteOff'];
    document.querySelectorAll('[data-setting]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(!!st[b.getAttribute('data-setting')]));
    });
  }
  function updateDex() {
    var st = store.get();
    dexCount.textContent = String(st.stars);
    dexDot.hidden = !st.fresh.length;
    // 이름은 보이는 글자(친구 도감 · 숫자)를 그대로 담는다(WCAG 2.5.3). 덧말은 화면 밖 글자로.
    var dexNew = document.getElementById('dex-new');
    if (dexNew) dexNew.textContent = st.fresh.length ? ', 새 친구가 기다려요' : '';
  }
  function toggleSetting(key) {
    var cur = !!store.get().settings[key];
    noteSave(store.setSetting(key, !cur));
    applySettings();
    if (key === 'sound' && !cur) UI.sfx('tap');
  }
  /** 도감·점검 화면에서 쓰는 설정 스위치 */
  function settingSwitch(key, label, hint) {
    var on = !!store.get().settings[key];
    return h('button', {
      type: 'button', class: 'switch', 'data-setting': key, 'aria-pressed': String(on),
      onclick: function () { toggleSetting(key); }
    },
      h('span', { class: 'switch__text' }, h('span', { class: 'switch__label', text: label }),
        hint ? h('span', { class: 'switch__hint', text: hint }) : null),
      h('span', { class: 'switch__track', 'aria-hidden': 'true' }, h('span', { class: 'switch__thumb' })));
  }

  /* ── 화면 바꾸기 ──────────────────────────────────────────────────── */
  var screenId = 0;
  var dex = null;          // 도감 겹 화면 { el, prev, opener, queue, refresh }
  var firstScreen = true;
  var voicePanel = null;   // 현재 화면에서만 음성 목록 변경을 받는다.
  var activeMap = null;

  /** 화면 바꾸기: 소리·예약 동작·효과를 모두 끊고 새로 그린다. opts.focus: 초점 받을 요소를 돌려주는 함수 */
  function go(name, render, opts) {
    if (dex) {
      // 도감을 보는 동안 생긴 자동 이동(다음 문제·결과·음성 끊김)은 도감을 닫은 뒤에 한다.
      var args = arguments, qid = screenId;
      dex.queue.push(function () { if (qid === screenId) go.apply(null, args); });
      return;
    }
    opts = opts || {};
    screenId++;
    voicePanel = null;
    S.resume = null;
    S.onStoreChange = null;
    S.onSaveChange = null;
    if (IS_CHECK && name !== 'check') leaveCheck();   // 교사 점검 예외는 점검 화면 안에서만
    T.stop();
    UI.clearFx();
    if (activeMap) { activeMap.destroy(); activeMap = null; }
    document.querySelectorAll('dialog.friend-dialog').forEach(function (d) { d.remove(); });
    S.screen = name;
    document.body.setAttribute('data-screen', name);
    UI.parallax(name === 'start' || name === 'levels' || name === 'activities' || name === 'collection');
    UI.fill(stage);
    window.scrollTo(0, 0);
    render(screenId);
    var screen = stage.firstElementChild;
    if (screen && !firstScreen) UI.enter(screen);   // 첫 화면은 전환 효과 없이 바로 그린다(LCP)
    firstScreen = false;
    var target = opts.focus ? opts.focus() : null;
    if (!target) target = stage.querySelector('h1');
    if (target) {
      if (!target.matches('button, a, input, select, textarea, [tabindex]')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  }
  /** 현재 화면이 그대로일 때만 실행되는 지연 동작 */
  function after(ms, fn) {
    var id = screenId;
    return setTimeout(function () {
      if (id !== screenId) return;
      if (dex) dex.queue.push(fn);   // 도감을 보는 동안에는 다음 문제·결과로 넘어가지 않고 기다린다.
      else fn();
    }, ms);
  }
  // 다시 듣기로 교체된 발화나 떠난 화면의 완료 신호로 다음 동작을 열지 않는다.
  // bd를 주면 학습 낭독: 학생 모드에서 소리가 나지 않으면 입력을 열지 않는다(PRD 5.1).
  function afterPlayback(id, playback, done, bd, onFail) {
    playback.then(function (result) {
      if (id !== screenId || result === 'cancelled') return;
      if (bd && result !== 'done' && !S.bypass) { if (onFail) onFail(); learnFailed(bd); return; }
      if (bd) S.failCount = 0;
      done(result);
    });
  }
  /** 학습 낭독 실패: 한 번은 다시 듣기를 권하고, 또 실패하거나 영어 음성이 없으면 소리 확인으로 돌아간다. */
  function learnFailed(bd) {
    S.failCount++;
    if (S.failCount >= 2 || !T.snapshot().hasEnglish) { voiceLost(); return; }
    bd.setState('surprised');
    bd.say('소리가 나지 않았어요. [다시 듣기]를 눌러 주세요.');
  }
  function voiceLost() {
    S.failCount = 0;
    S.voiceOk = false;
    S.voiceLost = true;
    // 활동에서 이미 두 번 소리가 나지 않았다. 소리 확인에서 한 번 더 실패하면 바로 교사 안내를 띄운다.
    S.helloFails = Math.max(S.helloFails, 1);
    renderStart();
  }
  /** 한 판의 기록은 완료가 확정되는 순간 한 번만 남긴다(화면 전환·도감 열기와 무관). */
  function commitRound(r) {
    if (r.rec) return r;
    r.rec = noteSave(store.recordRound({ level: S.level, activity: r.key, stars: r.key === 'flash' ? 1 : r.stars, completed: true }));
    updateDex();
    return r;
  }
  /** 읽는 동안 버튼에 물결 표시 */
  function speaking(el, playback) {
    el._pb = playback;
    el.classList.add('is-speaking');
    playback.then(function () { if (el._pb === playback) el.classList.remove('is-speaking'); });
    return playback;
  }

  function listenButton(onClick, label) {
    return h('button', { type: 'button', class: 'btn btn--listen', onclick: onClick },
      icon('speaker'), h('span', { text: label || '다시 듣기' }));
  }
  function screenTitle(title, sub) {
    return h('div', { class: 'screen-head' },
      h('h1', { class: 'screen-title', text: title }),
      sub ? h('p', { class: 'screen-sub', text: sub }) : null);
  }

  /** 활동 화면 틀: 머리(제목·진행) / 가장자리 친구 / 가운데 카드 */
  function playLayout(name, head, bd, main) {
    return h('div', { class: 'screen screen--play screen--' + name },
      head,
      h('div', { class: 'play__main' }, main),
      h('div', { class: 'play__aside' }, bd.el));
  }
  function playHead(key, trail, extra) {
    return h('div', { class: 'play__head' },
      h('div', { class: 'play__title' },
        h('h1', { class: 'play__name', text: activityName(key) }),
        h('span', { class: 'chip chip--level', text: '레벨 ' + S.level })),
      h('div', { class: 'play__meta' }, trail.el, extra || null));
  }

  /* ── 데이터 불러오기 (PRD 4.6: 저장본 쓰지 않기) ─────────────────── */
  var dataVersion = 0;

  // 웹 요청과 직접 고른 파일 중 가장 최근에 시작한 읽기만 데이터에 반영한다.
  function readCSV(source, read, abort) {
    var version = ++dataVersion;
    var timeout;
    S.dataDone = false;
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
    }).finally(function () {
      clearTimeout(timeout);
      if (version === dataVersion) S.dataDone = true;
    });
    return S.dataPromise;
  }

  function loadData() {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var options = { cache: 'no-store' };
    if (controller) options.signal = controller.signal;
    var read;
    // 파일로 직접 열면 브라우저가 fetch를 막고 콘솔 오류를 남긴다. 시도하지 않고 바로 파일 고르기로 안내한다.
    if (location.protocol === 'file:') {
      return readCSV('words.csv', Promise.reject(new Error('파일로 직접 열어서 words.csv를 자동으로 읽을 수 없어요. 아래에서 직접 골라 주세요.')), function () {});
    }
    try {
      read = fetch('words.csv?t=' + Date.now(), options).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      });
    } catch (e) {
      read = Promise.reject(e);
    }
    return readCSV('words.csv (웹에서 불러옴)', read, function () {
      if (controller) controller.abort();
    });
  }

  /** 웹 주소 없이 파일로 열었을 때: 교사가 words.csv를 직접 고른다 */
  function filePicker(onLoaded) {
    var input = h('input', { type: 'file', accept: '.csv,text/csv', class: 'file-pick__input' });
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
    return h('label', { class: 'file-pick' }, h('span', { class: 'file-pick__label', text: 'words.csv 파일 고르기' }), input);
  }
  function dataProblemNotice(onLoaded) {
    var local = location.protocol === 'file:';
    return h('div', { class: 'notice', role: 'alert' },
      h('p', { class: 'notice__title', text: '단어 파일(words.csv)을 불러오지 못했어요. 선생님께 알려 주세요.' }),
      h('p', { class: 'notice__body',
        text: local
          ? '선생님: 컴퓨터에서 index.html을 바로 열면 브라우저가 파일 읽기를 막아요. 폴더의 「로컬에서-열기.cmd」로 열거나, 아래에서 words.csv를 직접 골라 주세요.'
          : '선생님: words.csv가 index.html과 같은 폴더에 있는지 확인해 주세요. 아래에서 직접 고를 수도 있어요.' }),
      filePicker(onLoaded));
  }

  function updateFooter() {
    var snap = T.snapshot();
    UI.fill(footerVoice);
    if (snap.label) footerVoice.append('음성: ', en(snap.label), snap.allFailed ? ' (재생 실패)' : '');
    else if (snap.ready) footerVoice.append('음성: 영어 음성 없음');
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
    function decide() {
      if (!S.bypass && (!S.voiceOk || !T.snapshot().hasEnglish)) {
        S.voiceOk = false;
        renderStart();
        return;
      }
      if (S.dataset) renderLevels();
      else renderStart();
    }
    if (S.dataDone) { decide(); return; }
    go('loading', function (id) {
      var bd = UI.buddy('levels');
      stage.append(h('div', { class: 'screen screen--loading' },
        h('h1', { class: 'sr-only', text: '불러오는 중' }),
        bd.el,
        h('p', { class: 'voice-status', role: 'status', text: '단어를 불러오고 있어요.' })));
      bd.line('loading');
      S.dataPromise.then(function () { if (id === screenId) decide(); });
    });
  }

  /* ── 1. 시작 화면 (음성 점검, PRD 5.1) ─────────────────────────────── */
  function renderStart() {
    go('start', function (id) {
      var ready = S.voiceOk || S.bypass;
      var bd = UI.buddy(ready ? 'home' : 'start', { size: 'lg' });
      var status = h('p', { class: 'voice-status', role: 'status' });
      var actions = h('div', { class: 'btn-row' });
      var question = h('div', { class: 'voice-question', hidden: true });
      var alertBox = h('div', { hidden: true });
      var label = h('p', { class: 'voice-label' });
      var dataBox = h('div');
      var canCheck = null;
      var helloRequest = 0;

      stage.append(h('div', { class: 'screen screen--start' },
        h('div', { class: 'start__hero' },
          h('p', { class: 'kicker' }, en('Sight Words')),
          h('h1', { class: 'start__title', text: '몽글 단어숲' }),
          h('p', { class: 'start__lead', text: '숲 친구들과 영어 단어를 듣고, 고르고, 짝 지어 봐요.' })),
        h('div', { class: 'start__body' },
          h('div', { class: 'start__buddy' }, bd.el),
          h('section', { class: 'card card--stitch start__card', 'aria-labelledby': 'start-card-title' },
            h('h2', { class: 'card__title', id: 'start-card-title', text: ready ? '숲으로 출발' : '소리 확인' }),
            status, question, actions, alertBox, dataBox, label))));

      function showLabel(snap) {
        UI.fill(label);
        if (snap.label) label.append('음성: ', en(snap.label), snap.allFailed ? ' (재생 실패)' : '');
        updateFooter();
      }

      var dataWarned = false;
      function checkData() {
        if (id !== screenId) return;
        UI.fill(dataBox);
        if (!S.dataset && S.dataError) {
          dataBox.append(dataProblemNotice(checkData));
          bd.line('missing');
          dataWarned = true;
        } else if (dataWarned) {
          // 파일을 골라 복구했으면 지금 단계의 안내로 돌아간다.
          dataWarned = false;
          bd.line(ready || canCheck ? 'enter' : 'waiting');
        }
      }
      S.dataPromise.then(checkData);

      /**
       * 교사 안내(PRD 5.1). why: 'novoice'(영어 음성 없음·모두 실패) | 'blocked'(브라우저가 재생을 막음) | 'silent'(계속 소리 없음)
       * 권한·소리 설정이 돌아오면 [소리 다시 확인]으로 처음부터 다시 확인할 수 있다.
       */
      function showNoVoice(why) {
        S.voiceOk = false;
        helloRequest++;
        S.resume = null;
        status.textContent = '';
        UI.fill(actions);
        var a = document.activeElement;
        var lost = !a || a === document.body || !a.isConnected || question.contains(a) || actions.contains(a);
        question.hidden = true;
        alertBox.hidden = false;
        bd.line('novoice');
        var hear = listenButton(function () { T.playAnyVoice('Please tell your teacher.'); }, '안내 듣기');
        var again = h('button', { type: 'button', class: 'btn btn--ghost', onclick: recheck }, icon('again'), h('span', { text: '소리 다시 확인' }));
        var tip = why === 'blocked'
          ? '선생님: 브라우저가 소리 재생을 막고 있어요. 주소창의 사이트 설정에서 소리를 허용한 뒤 [소리 다시 확인]을 눌러 주세요.'
          : why === 'silent'
            ? '선생님: 영어 소리를 끝까지 재생하지 못했어요. 기기 소리와 음성 설정을 확인한 뒤 [소리 다시 확인]을 눌러 주세요.'
            : '선생님: 이 기기에서 쓸 영어 음성을 찾지 못했어요. 주소 끝에 ?check를 붙여 음성을 점검해 주세요.';
        UI.fill(alertBox, h('div', { class: 'teacher-alert', role: 'alert' },
          en('Please tell your teacher.', 'teacher-alert__en'),
          h('span', { class: 'teacher-alert__ko', text: '(선생님께 알려 주세요)' })),
          h('p', { class: 'teacher-alert__tip', text: tip }),
          h('div', { class: 'btn-row' }, hear, again));
        if (lost) hear.focus();
        // PRD 5.1·7.4: 학생이 한 번이라도 누른 뒤라면 남은 기기 음성으로 안내를 한 번 읽는다.
        if (S.userActed) speaking(hear, T.playAnyVoice('Please tell your teacher.'));
      }

      function recheck() {
        setBypass(false);
        S.voiceOk = false;
        S.helloFails = 0;
        T.resetFailures();
        renderStart();
      }

      function askToListen() {
        var yes = h('button', {
          type: 'button', class: 'btn btn--primary', disabled: true,
          onclick: function () {
            if (yes.disabled || id !== screenId || !T.snapshot().hasEnglish) return;
            S.voiceOk = true;
            bd.line('correct');
            UI.sfx('correct');
            after(UI.reduced() ? 0 : 380, goLevels);
          }
        }, icon('check'), h('span', { text: '네' }));
        var again = h('button', { type: 'button', class: 'btn btn--ghost', onclick: sayHello }, icon('again'), h('span', { text: '다시 듣기' }));
        var helloState = 'idle';   // 'playing' | 'done' | 'failed' | 'cancelled'
        function sayHello() {
          var request = ++helloRequest;
          yes.disabled = true;
          helloState = 'playing';
          status.textContent = '“Hello”가 들리는지 확인해요.';
          bd.line('listening');
          speaking(again, T.play('Hello')).then(function (res) {
            if (id !== screenId || request !== helloRequest) return;
            if (res === 'cancelled') {
              // 도감 열기 등으로 멈춤: 들은 것이 아니므로 분명한 다시 듣기 상태로 둔다. 돌아오면 한 번 다시 읽는다.
              helloState = 'cancelled';
              status.textContent = '인사 소리가 멈췄어요. [다시 듣기]를 눌러 주세요.';
              bd.line('wrong');
              bd.setState('default');
              return;
            }
            var snap = T.snapshot();
            updateVoiceCheck(snap);
            if (!snap.hasEnglish) return;
            if (res !== 'done') {
              // H1: 권한 거절(not-allowed)도 실패로 센다. 다시 들어도 실패하면 교사 안내.
              helloState = 'failed';
              S.helloFails++;
              if (S.helloFails >= 2) { showNoVoice(snap.blocked ? 'blocked' : 'silent'); return; }
              status.textContent = '소리가 나지 않았어요. 다시 듣기를 눌러 주세요.';
              bd.line('wrong');
              return;
            }
            helloState = 'done';
            S.helloFails = 0;
            yes.disabled = false;
            status.textContent = '';
            bd.line('idle');
            // 키보드 사용자는 [다시 듣기]에서 바로 [네]로 이어진다(사용자가 옮긴 초점은 그대로).
            var a = document.activeElement;
            if (a === again || a === document.body || !a) yes.focus();
          });
        }
        // M2: 도감에 다녀오면 끝나지 않은 Hello만 한 번 다시 읽는다([돌아가기]를 누른 동작 안에서 재생).
        S.resume = function () { if (helloState === 'cancelled' || helloState === 'playing') sayHello(); };

        UI.fill(actions);
        question.hidden = false;
        UI.fill(question, 
          h('p', { class: 'voice-question__q', text: '소리가 잘 들리나요?' }),
          h('div', { class: 'btn-row' }, yes, again));
        sayHello();   // 첫 speak()는 클릭 처리 안에서 동기 호출한다.
        again.focus();   // 누른 [소리 확인]이 사라졌으니 초점을 이어 준다
      }

      function updateVoiceCheck(snap) {
        if (id !== screenId || !snap.ready) return;
        showLabel(snap);
        if (canCheck === snap.hasEnglish) return;
        canCheck = snap.hasEnglish;
        helloRequest++;
        if (!canCheck) { showNoVoice(); return; }
        alertBox.hidden = true;
        status.textContent = S.voiceLost
          ? '활동 중에 소리가 나지 않아 멈췄어요. 소리 확인을 다시 해 주세요.'
          : '이어폰을 끼고 버튼을 눌러 보세요.';
        S.voiceLost = false;
        bd.line('enter');
        UI.fill(actions, h('button', { type: 'button', class: 'btn btn--primary btn--big', onclick: askToListen },
          icon('speaker'), h('span', { text: '소리 확인' })));
      }

      if (ready) {
        status.textContent = S.bypass ? '선생님이 음성 점검을 건너뛰었어요.' : '소리 확인을 마쳤어요.';
        bd.line('enter');
        actions.append(
          h('button', { type: 'button', class: 'btn btn--primary btn--big', onclick: goLevels }, icon('map'), h('span', { text: '시작하기' })),
          h('button', { type: 'button', class: 'btn btn--ghost', onclick: recheck }, icon('again'), h('span', { text: '소리 다시 확인' })));
        voicePanel = showLabel;
      } else {
        status.append(h('span', { class: 'loading-dots', text: '준비 중' }));
        bd.line('waiting');
        voicePanel = updateVoiceCheck;
      }
      S.voiceInit.then(function () {
        if (id !== screenId) return;
        T.refreshVoices();
        voicePanel(T.snapshot());
      });
    });
  }

  /* ── 2·3. 숲길 지도 (레벨 PRD 5.2 / 활동 PRD 5.3, I2) ──────────────── */
  /**
   * 정거장이 놓인 숲길. stops: [{ el(카드 버튼), key }]. 고르면 솔밤이가 걸어간 뒤 onPick.
   */
  function forestMap(scene, kind, items, startKey, onPick) {
    var sign = h('p', { class: 'signpost' });
    var bd = UI.buddy(scene, { bubble: sign, size: 'walker' });
    bd.el.classList.add('walker');
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'map__trail');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    ['trail-base', 'trail-edge', 'trail-stitch'].forEach(function (c) {
      var p = document.createElementNS(svgNS, 'path');
      p.setAttribute('class', c);
      svg.appendChild(p);
    });
    var startSpot = h('span', { class: 'spot spot--start', 'aria-hidden': 'true' }, h('span', { class: 'spot__flag', text: '출발' }));
    var list = h('ol', { class: 'stops' });
    var spots = [];
    var busy = false;
    var startAt = startSpot;
    items.forEach(function (it, k) {
      var spot = h('span', { class: 'spot', 'aria-hidden': 'true', text: String(k + 1) });
      spots.push(spot);
      if (it.key === startKey) startAt = spot;
      it.el.addEventListener('click', function () {
        if (busy || it.el.disabled) return;
        busy = true;
        list.querySelectorAll('.stop').forEach(function (s) { s.classList.remove('is-chosen'); });
        it.el.parentNode.classList.add('is-chosen');
        bd.line('correct');
        UI.sfx('tap');
        var id = screenId;
        map.moveTo(spot).then(function () {
          if (id !== screenId) return;
          setTimeout(function () { if (id === screenId) onPick(it.key); }, UI.reduced() ? 0 : 140);
        });
      });
      list.append(h('li', { class: 'stop' }, spot, it.el));
    });
    var field = h('div', { class: 'map__field' }, svg, h('div', { class: 'map__start' }, startSpot), list, bd.el);
    var el = h('section', { class: 'map map--' + kind, 'aria-label': kind === 'levels' ? '레벨 숲길' : '활동 숲길' }, sign, field);
    var map = UI.trailMap({
      field: field, svg: svg, walker: bd.el, start: startAt,
      spots: function () { return [startSpot].concat(spots); }
    });
    activeMap = map;
    bd.line('enter');
    return { el: el, buddy: bd };
  }

  function renderLevels() {
    go('levels', function () {
      var items = LEVELS.map(function (L) {
        var words = (S.dataset.byLevel[L.n] || []).map(function (e) { return e.word; });
        var empty = words.length === 0;
        var el = h('button', { type: 'button', class: 'stop__card stop__card--level gem gem--' + (L.n === 1 ? 'mint' : 'yellow'), disabled: empty },
          h('span', { class: 'stop__title', text: L.name }),
          h('span', { class: 'stop__meta', text: L.meta }),
          empty ? h('span', { class: 'chip chip--soon', text: '준비 중' })
            : h('span', { class: 'stop__words' }, words.slice(0, 6).map(function (w) { return en(w, 'word-pill'); })));
        return { key: L.n, el: el };
      });
      var m = forestMap('levels', 'levels', items, S.level, function (n) {
        S.level = n;
        renderActivities();
      });
      stage.append(h('div', { class: 'screen screen--map' },
        screenTitle('숲길 지도', '처음이면 레벨 1부터 걸어 봐요.'),
        m.el));
    });
  }

  function renderActivities() {
    if (!S.dataset || !S.level) { renderLevels(); return; }
    go('activities', function () {
      var avail = D.availability(S.dataset, S.level);
      var best = store.get().best;
      var items = ACTIVITIES.map(function (A) {
        var ok = avail[A.key] && avail[A.key].ok;
        var id = C.CAST[A.key];
        var b = best['L' + S.level + ':' + A.key] || 0;
        var record;
        if (!ok) record = h('span', { class: 'chip chip--soon', text: '준비 중' });
        else if (A.key === 'flash') record = h('span', { class: 'stop__best' + (b ? ' is-done' : '') }, b ? icon('check') : null, b ? '완료했어요' : '아직 안 했어요');
        else if (!b) record = h('span', { class: 'stop__best', text: '아직 안 했어요' });
        else {
          var row = h('span', { class: 'stop__best stars-mini' }, h('span', { class: 'sr-only', text: '최고 기록 별 ' + b + '개' }));
          for (var k = 1; k <= 3; k++) { var s = starSvg(); if (k <= b) s.classList.add('is-on'); row.append(s); }
          record = row;
        }
        var el = h('button', { type: 'button', class: 'stop__card stop__card--act gem gem--' + A.gem + ' mg-' + id, disabled: !ok },
          h('span', { class: 'stop__thumb' }, UI.friendImg(id, 'default', { alt: '', cls: 'stop__img' })),
          h('span', { class: 'stop__text' },
            en(A.en, 'stop__en'),
            h('span', { class: 'stop__title', text: A.name }),
            h('span', { class: 'stop__meta', text: A.desc + ' · ' + C.get(id).name }),
            record));
        return { key: A.key, el: el };
      });
      var m = forestMap('activities', 'acts', items, S.lastActivity, function (key) { startActivity(key); });
      stage.append(h('div', { class: 'screen screen--map' },
        screenTitle('레벨 ' + S.level + ' 숲길', '정거장을 눌러 하고 싶은 활동을 골라요.'),
        m.el,
        h('div', { class: 'btn-row btn-row--start' },
          h('button', { type: 'button', class: 'btn btn--ghost', onclick: renderLevels }, icon('back'), h('span', { text: '레벨 바꾸기' })))));
    });
  }

  function startActivity(key) {
    S.lastActivity = key;
    if (key === 'flash') return runFlash();
    if (key === 'listen') return runListen();
    if (key === 'match') return runMatch();
    if (key === 'context') return runContext();
  }

  /** 문장에서 대상 단어를 표시한 노드 (플래시카드 예문용) */
  function sentenceWithMark(sentence, word) {
    var b = D.blankSentence(sentence, word);
    if (!b) return [sentence];
    return [b.before, h('mark', { text: b.original }), b.after];
  }

  /* ── 6.1 플래시카드 (달퐁, I7) ───────────────────────────────────── */
  function runFlash() {
    var round = D.buildFlashRound(S.dataset, S.level);
    if (!round) return renderActivities();
    var i = 0;

    function show() {
      var replay;
      go('flash', function (id) {
        var e = round[i];
        var last = i === round.length - 1;
        var bd = UI.buddy('flash');
        var trail = UI.footprints(round.length, '카드 진행');
        trail.set(i, i, round.length + '장 중 ' + (i + 1) + '번째 카드', (i + 1) + ' / ' + round.length);
        var sentenceBox = h('div', { class: 'flash__sentence', 'aria-live': 'polite' });
        var nextBtn = h('button', {
          type: 'button', class: 'btn btn--primary btn--next', disabled: true,
          onclick: function () {
            if (nextBtn.disabled) return;
            if (!last) { i++; show(); }
            else renderResult({ key: 'flash', words: round.map(function (x) { return x.word; }) });
          }
        }, h('span', { text: last ? '끝내기' : '다음 카드' }), icon(last ? 'check' : 'back', last ? '' : 'ico--flip'));
        var card = h('div', { class: 'flash-card flip is-down' },
          h('div', { class: 'flip__inner' },
            h('div', { class: 'flip__face flip__front' }, en(e.word, 'flash-card__word')),
            h('div', { class: 'flip__face flip__back', 'aria-hidden': 'true' },
              h('span', { class: 'flash-card__cover' }, en('Sight Words'), h('span', { text: '달퐁의 단어 수첩' })))));
        var revealed = false;
        function reveal() {
          if (revealed) return;
          revealed = true;
          sentenceBox.append(h('div', { class: 'reveal' },
            h('p', { class: 'sentence en', lang: 'en' }, sentenceWithMark(e.sentence, e.word)),
            e.sentenceKo ? h('p', { class: 'translation', text: e.sentenceKo }) : null));
          nextBtn.disabled = false;
        }
        // 예문 공개는 한 번만, 친구 표정 복귀는 낭독이 끝날 때마다
        var latest = null;
        function settle() { if (revealed) bd.line(last ? 'complete' : 'idle'); else bd.setState('default'); }
        function speak() {
          bd.line('listening');
          var pb = T.play([{ text: e.word, pause: 450 }, { text: e.sentence }]);
          latest = pb;
          speaking(replay, pb);
          afterPlayback(id, pb, function () {
            reveal();
            bd.line(last ? 'complete' : 'idle');
          }, bd);
          // L2: 도감 열기 등으로 취소되면 듣기 표정을 거두고 기다림·완료 표정으로 돌린다.
          pb.then(function (res) { if (res === 'cancelled' && latest === pb && id === screenId) settle(); });
        }
        replay = listenButton(speak);
        // M2: 아직 다 듣지 못한 첫 낭독만 다시 읽는다(펼친 카드의 다시 듣기는 선택 재생).
        S.resume = function () { if (!revealed) speak(); };
        stage.append(playLayout('flash', playHead('flash', trail), bd,
          h('section', { class: 'card card--main', 'aria-label': '단어 카드' },
            card,
            h('div', { class: 'btn-row' }, replay),
            sentenceBox,
            h('div', { class: 'btn-row btn-row--end' }, nextBtn))));
        // I7: 새 카드는 뒷면(수첩 표지)에서 앞면으로 뒤집혀 나온다. 줄임 모드면 바로 앞면.
        if (UI.reduced()) card.classList.remove('is-down');
        else {
          void card.offsetWidth;
          card.classList.remove('is-down');
          UI.sfx('flip');
        }
        speak();
      }, { focus: function () { return replay; } });
    }
    show();
  }

  /* ── 6.2 듣고 고르기 (보롱) ───────────────────────────────────────── */
  function runListen() {
    var round = D.buildListenRound(S.dataset, S.level);
    if (!round) return renderActivities();
    var i = 0, firstTry = 0, review = [];
    var streak = P.streak();

    function show() {
      var orb;
      go('listen', function (id) {
        var q = round[i];
        var bd = UI.buddy('listen');
        var missed = false, solved = false, ready = false;
        var trail = UI.footprints(round.length, '문제 진행');
        trail.set(i, i, round.length + '문제 중 ' + (i + 1) + '번째', (i + 1) + ' / ' + round.length);
        var badge = h('p', { class: 'streak', hidden: true });
        var opts = h('div', { class: 'options', role: 'group', 'aria-label': '보기' });
        var latest = null;
        function speak() {
          if (solved) return;   // 정답 뒤에는 orb가 aria-disabled로 '듣기 끝'을 알린다
          bd.line('listening');
          var pb = T.playWordTwice(q.answer.word);
          latest = pb;
          speaking(orb, pb);
          afterPlayback(id, pb, function () {
            if (!solved) bd.line('idle');
            if (ready) return;
            ready = true;
            opts.querySelectorAll('button').forEach(function (button) { button.disabled = false; });
          }, bd);
          // L2: 다시 듣기가 취소되면(도감 열기 등) 기다림 표정으로 돌린다. 정답 처리 중의 취소는 건드리지 않는다.
          pb.then(function (res) { if (res === 'cancelled' && latest === pb && id === screenId && !solved) bd.line(ready ? 'idle' : 'enter'); });
        }
        // M2: 처음 두 번 읽기를 끝내지 못했을 때만 다시 읽는다. 이미 들은 뒤의 다시 듣기는 선택 재생이다.
        S.resume = function () { if (!solved && !ready) speak(); };
        orb = h('button', { type: 'button', class: 'orb mg-borong', onclick: speak },
          h('span', { class: 'orb__rings', 'aria-hidden': 'true' }),
          icon('speaker', 'orb__ico'),
          h('span', { class: 'orb__label', text: '다시 듣기' }));
        q.options.forEach(function (w) {
          var b = h('button', { type: 'button', class: 'option', disabled: true }, en(w, 'option__word'), h('span', { class: 'option__mark', 'aria-hidden': 'true' }));
          b.addEventListener('click', function () {
            if (!ready || solved || b.getAttribute('aria-disabled') === 'true') return;
            if (w === q.answer.word) {
              solved = true;
              if (!missed) firstTry++;
              T.stop();
              UI.sfx('correct');
              b.classList.add('is-correct');
              b.querySelector('.option__mark').innerHTML = UI.ICON.check;
              opts.classList.add('is-locked');
              opts.querySelectorAll('.option').forEach(function (o) { if (o !== b) o.setAttribute('aria-disabled', 'true'); });
              orb.classList.add('is-done');
              orb.setAttribute('aria-disabled', 'true');
              var last = i === round.length - 1;
              var done = last ? commitRound({ key: 'listen', stars: D.starsA(firstTry), score: firstTry, total: round.length, review: review }) : null;
              UI.burst(b);
              trail.set(i + 1, i, round.length + '문제 중 ' + (i + 1) + '번째 정답', (i + 1) + ' / ' + round.length);
              var st = streak.hit(!missed);
              if (st.milestone) {
                badge.hidden = false;
                UI.fill(badge, icon('leaf'), h('span', { text: '연속 ' + st.milestone + '번!' }));
                UI.pop(badge, 320);
                bd.line('streak', { count: st.milestone });
              } else bd.line('correct');
              after(1400, function () {
                if (!last) { i++; show(); }
                else renderResult(done);
              });
            } else {
              missed = true;
              addOnce(review, q.answer.word);
              b.classList.add('is-wrong');
              b.setAttribute('aria-disabled', 'true');
              UI.sfx('retry');
              bd.line('wrong');
            }
          });
          opts.append(b);
        });
        stage.append(playLayout('listen', playHead('listen', trail), bd,
          h('section', { class: 'card card--main', 'aria-label': '문제' },
            badge,
            h('p', { class: 'prompt-line', text: '잘 듣고 알맞은 단어를 골라요.' }),
            orb, opts)));
        speak();
      }, { focus: function () { return orb; } });
    }
    show();
  }

  /* ── 6.3 짝 맞추기 (물빛, I7) ─────────────────────────────────────── */
  function runMatch() {
    var entries = D.buildMatchRound(S.dataset, S.level);
    if (!entries) return renderActivities();
    var cards = shuffle([].concat(
      entries.map(function (e) { return { type: 'sound', word: e.word }; }),
      entries.map(function (e) { return { type: 'word', word: e.word }; })));
    var mistakes = 0, pairs = 0, up = [], lock = false, review = [];

    go('match', function (id) {
      var bd = UI.buddy('match');
      var trail = UI.footprints(entries.length, '찾은 짝');
      var mistakeLabel = h('span', { class: 'chip chip--soft', text: '실수 0번' });
      var grid = h('div', { class: 'match-grid' });
      var lastSound = null;   // 마지막으로 연 소리 카드: [다시 듣기]가 읽는 카드
      var playing = null;     // 지금 읽는 { card, pb }
      var resultReady = false;
      var done = null;        // 마지막 짝을 찾은 순간 확정한 기록
      // [다시 듣기]는 아직 끝까지 못 들은 펼친 소리 카드를 먼저, 없으면 마지막 소리 카드를 읽는다.
      var replay = listenButton(function () { var c = unheardUp() || lastSound; if (c) playSound(c); });
      replay.disabled = true;

      function setTrail() {
        trail.set(pairs, pairs, entries.length + '쌍 중 ' + pairs + '쌍 찾음', '짝 ' + pairs + ' / ' + entries.length);
      }
      setTrail();

      /**
       * 펼친 카드 중 아직 소리가 나지 않은 소리 카드. 소리가 실제로 나기 시작해야(heard) 그 카드로 짝을 판정한다.
       * 재생이 실패한 카드(권한 거절 등)는 펼친 채로 남고 채점하지 않는다(M3).
       */
      function unheardUp() {
        for (var k = 0; k < up.length; k++) {
          var c = cards[up[k]];
          if (c.type === 'sound' && !c.heard) return c;
        }
        return null;
      }
      /** 첫 두 번 읽기를 끝까지 마치지 못한 펼친 소리 카드(도감에서 돌아오면 한 번 다시 읽는다) */
      function unfinishedUp() {
        for (var k = 0; k < up.length; k++) {
          var c = cards[up[k]];
          if (c.type === 'sound' && !c.finished) return c;
        }
        return null;
      }

      /** 지금 상태에 맞는 안내와 표정(소리가 끝났거나 취소된 뒤) */
      function settle() {
        if (done || playing || id !== screenId) return;
        var wait = up.length === 2 ? unheardUp() : null;
        if (wait) {
          lastSound = wait;
          bd.setState('default');
          bd.say('소리 카드의 소리를 들어야 짝을 확인해요. [다시 듣기]를 눌러요.');
        } else if (up.length === 1) {
          // 첫 소리 카드를 다 들었으면 짝이 될 단어 카드를 고르게 한다(L2).
          bd.line(cards[up[0]].type === 'sound' ? 'idle' : 'missing');
        } else if (!up.length && !lock) bd.line('enter');
      }

      function playSound(c) {
        if (!done) bd.line('listening');
        lastSound = c;
        replay.disabled = false;
        var mine = { card: c };
        var pb = T.playWordTwice(c.word, {
          onstart: function () {
            // 소리가 나기 시작하면 이 카드로 짝을 판정할 수 있다(다른 카드를 열어 소리를 멈춰도 됨).
            if (playing !== mine || id !== screenId || !c.up || c.heard) return;
            c.heard = true;
            evaluate();
          }
        });
        mine.pb = pb;
        playing = mine;
        speaking(replay, pb);
        pb.then(function (res) {
          if (playing !== mine || id !== screenId) return;
          playing = null;
          if (res === 'cancelled') { settle(); return; }   // 도감 열기 등: 돌아오면 S.resume이 끝나지 않은 카드만 다시 읽는다
          if (done) { finishMatch(); return; }             // H3: 끝난 판의 선택 재생은 성공·실패와 상관없이 결과로 간다
          if (res !== 'done' && !S.bypass && !c.heard) {
            // M3: 소리가 나지 않은 카드는 펼친 채로 두고 채점하지 않는다. [다시 듣기]로 같은 소리를 다시 들을 수 있다.
            learnFailed(bd);
            return;
          }
          if (res === 'done') S.failCount = 0;
          if (c.up) { c.heard = true; c.finished = true; }
          evaluate();
        });
      }
      // M2: 도감에서 돌아오면 첫 읽기를 끝내지 못한 펼친 소리 카드만 한 번 다시 읽고, 끝난 판이면 결과로 간다.
      S.resume = function () {
        var c = done ? null : unfinishedUp();
        if (c && !playing) playSound(c);
        else { settle(); finishMatch(); }
      };

      function finishMatch() {
        // 칭찬 표시 시간과 마지막 두 번의 낭독이 모두 끝나야 결과로 넘어간다.
        if (!resultReady || playing || id !== screenId) return;
        renderResult(done);
      }

      function cardLabel(c) {
        if (c.done) return '짝 완성 ' + c.word;
        return (c.type === 'sound' ? '소리 카드' : '단어 카드') + (c.up && c.type === 'word' ? ' ' + c.word : '') + (c.up ? ' (펼침)' : '');
      }

      cards.forEach(function (c, idx) {
        var front = c.type === 'sound'
          ? h('span', { class: 'flip__face flip__front mcard__front mcard__front--sound' }, icon('speaker', 'mcard__icon'))
          : h('span', { class: 'flip__face flip__front mcard__front' }, en(c.word, 'mcard__word'));
        var back = c.type === 'sound'
          ? h('span', { class: 'flip__face flip__back mcard__back mcard__back--sound' }, icon('speaker', 'mcard__icon'), h('span', { class: 'mcard__label', text: '소리' }))
          : h('span', { class: 'flip__face flip__back mcard__back mcard__back--word' }, icon('abc', 'mcard__icon mcard__icon--abc'), h('span', { class: 'mcard__label', text: '단어' }));
        var btn = h('button', { type: 'button', class: 'mcard flip' }, h('span', { class: 'flip__inner' }, back, front));
        c.el = btn;
        c.front = front;
        btn.setAttribute('aria-label', cardLabel(c));
        btn.addEventListener('click', function () { flip(idx); });
        grid.append(btn);
      });
      UI.gridKeys(grid, '.mcard');

      function setUp(c, isUp) {
        c.up = isUp;
        if (!isUp) c.heard = c.finished = false;   // 다시 열면 그 소리를 새로 들어야 한다
        c.el.classList.toggle('is-up', isUp);
        c.el.setAttribute('aria-label', cardLabel(c));
      }

      /**
       * M3: 카드 전환과 채점 허용을 나눈다. 낭독 중에도 다른 카드를 열 수 있고(이전 소리는 멈춤, PRD 6.3),
       * 짝 판정은 펼친 소리 카드의 소리가 실제로 난 뒤에만 한다.
       */
      function flip(idx) {
        var c = cards[idx];
        if (lock || c.done) return;
        if (c.up) {                         // 펼친 소리 카드를 다시 누르면 다시 듣기
          if (c.type === 'sound') playSound(c);
          return;
        }
        if (up.length >= 2) return;         // 두 장을 확인하는 중
        if (playing) { playing = null; T.stop(); }
        setUp(c, true);
        UI.sfx('flip');
        up.push(idx);
        if (c.type === 'sound') playSound(c);
        else evaluate();
      }

      function evaluate() {
        if (up.length < 2 || unheardUp()) { settle(); return; }
        var a = cards[up[0]], b = cards[up[1]];
        up = [];
        if (a.word === b.word && a.type !== b.type) {
          a.done = b.done = true;
          pairs++;
          UI.sfx('pair');
          [a, b].forEach(function (x) {
            x.el.classList.add('is-done');
            x.el.setAttribute('aria-label', cardLabel(x));
            if (x.type === 'sound') x.front.append(en(x.word, 'mcard__small'));
            UI.burst(x.el, { count: 12, spread: 50 });
          });
          setTrail();
          if (pairs === entries.length) {
            done = commitRound({ key: 'match', stars: D.starsB(mistakes), mistakes: mistakes, review: review });
            bd.line('complete');
            after(1300, function () {
              resultReady = true;
              finishMatch();
            });
          } else bd.line('correct');
        } else {
          mistakes++;
          addOnce(review, a.word);
          addOnce(review, b.word);
          mistakeLabel.textContent = '실수 ' + mistakes + '번';
          lock = true;
          UI.sfx('retry');
          bd.line('wrong');
          a.el.classList.add('is-miss'); b.el.classList.add('is-miss');
          after(1100, function () {
            a.el.classList.remove('is-miss'); b.el.classList.remove('is-miss');
            setUp(a, false); setUp(b, false);
            lock = false;
          });
        }
      }

      stage.append(playLayout('match', playHead('match', trail, mistakeLabel), bd,
        h('section', { class: 'card card--main', 'aria-label': '카드 판' },
          h('p', { class: 'prompt-line', text: '소리 카드를 눌러 듣고, 같은 단어 카드를 찾아요.' }),
          h('div', { class: 'match-tools' },
            h('div', { class: 'match-legend' },
              h('span', null, h('i', { class: 'swatch swatch--sound', 'aria-hidden': 'true' }), '소리 카드'),
              h('span', null, h('i', { class: 'swatch swatch--word', 'aria-hidden': 'true' }), '단어 카드')),
            replay),
          grid)));
      bd.line('enter');
    });
  }

  /* ── 6.4 문맥 학습 (노아리, I6 끌어다 놓기) ────────────────────────── */
  function runContext() {
    var round = D.buildContextRound(S.dataset, S.level);
    if (!round) return renderActivities();
    var i = 0, firstTry = 0, review = [];
    var streak = P.streak();

    function show() {
      var replay;
      go('context', function (id) {
        var q = round[i];
        var e = q.entry;
        var last = i === round.length - 1;
        var bd = UI.buddy('context');
        var missed = false, solved = false, heard = false, done = null;
        var trail = UI.footprints(round.length, '문제 진행');
        trail.set(i, i, round.length + '문제 중 ' + (i + 1) + '번째', (i + 1) + ' / ' + round.length);
        var badge = h('p', { class: 'streak', hidden: true });
        var blank = h('span', { class: 'blank' }, h('span', { class: 'sr-only', lang: 'ko', text: '빈칸' }));
        var sentence = h('p', { class: 'letter__sentence en', lang: 'en' }, q.blank.before, blank, q.blank.after);
        var ko = h('div', { class: 'letter__ko', 'aria-live': 'polite' });
        var chips = h('div', { class: 'chips', role: 'group', 'aria-label': '보기' });
        var nextBtn = h('button', {
          type: 'button', class: 'btn btn--primary btn--next',
          onclick: function () {
            if (nextRow.hidden || id !== screenId) return;
            if (!last) { i++; show(); }
            else renderResult(done || commitRound({ key: 'context', stars: D.starsA(firstTry), score: firstTry, total: round.length, review: review }));
          }
        }, h('span', { text: last ? '끝내기' : '다음 편지' }), icon(last ? 'check' : 'back', last ? '' : 'ico--flip'));
        var nextRow = h('div', { class: 'btn-row btn-row--end', hidden: true }, nextBtn);
        var repeatTimer, guard = 0, latest = null;
        var confirmStarted = false;   // 정답 확인 낭독을 시작했음(예약 낭독이 한 번 더 겹치지 않게)
        var confirmed = false;        // 정답 확인 낭독이 끝났거나 감시 시간이 지났음 → [다음 편지]

        function showNext() {
          if (!nextRow.hidden) return;
          nextRow.hidden = false;
          var a = document.activeElement;
          if (!a || a === document.body || chips.contains(a)) nextBtn.focus();
        }
        function finishConfirm() {
          if (confirmed) return;
          confirmed = true;
          clearTimeout(guard);
          showNext();
        }
        // 낭독이 멈추거나 소리가 없어도 다음으로 갈 수 있게 한다(종료 감시). 도감을 보는 동안에는 기다렸다가
        // 돌아올 때 낭독과 함께 다시 건다.
        function armGuard() {
          clearTimeout(guard);
          guard = setTimeout(function () {
            if (id !== screenId || confirmed || dex) return;
            finishConfirm();
          }, 12000);
        }
        function speak() {
          // 정답 후 직접 다시 듣기를 누르면 예약된 낭독을 대신한다.
          clearTimeout(repeatTimer);
          if (solved) { confirmStarted = true; if (!confirmed) armGuard(); }
          else bd.line('listening');
          var playback = speaking(replay, T.play(e.sentence));
          latest = playback;
          var learning = !solved;
          afterPlayback(id, playback, function () {
            if (solved) { finishConfirm(); return; }
            bd.line('idle');
            if (heard) return;
            // PRD 6.4: 첫 문장을 다 들은 뒤에만 고를 수 있다(누르기·Enter·끌기 공통).
            heard = true;
            chips.querySelectorAll('.chip-word').forEach(function (c) { c.disabled = false; });
          }, learning ? bd : null);
          // L2: 고르기 전 다시 듣기가 도감 열기 등으로 취소되면 기다림 표정으로 돌린다.
          playback.then(function (res) {
            if (res === 'cancelled' && latest === playback && id === screenId && heard && !solved) bd.line('idle');
          });
        }
        // M2: 돌아오면 끝나지 않은 필수 낭독(첫 문장·정답 확인)만 한 번 다시 읽고, 끝난 뒤에 다음 단계를 연다.
        S.resume = function () {
          if (!heard) speak();
          else if (solved && !confirmed) speak();
        };

        /** 고르기(누르기·Enter·끌어 놓기 공통). 맞으면 true */
        function choose(w, chip) {
          if (!heard || solved || chip.disabled || chip.getAttribute('aria-disabled') === 'true') return false;
          if (w === e.word) {
            solved = true;
            if (!missed) firstTry++;
            if (last) done = commitRound({ key: 'context', stars: D.starsA(firstTry), score: firstTry, total: round.length, review: review });
            T.stop();
            UI.sfx('correct');
            chip.classList.add('is-correct');
            chips.classList.add('is-locked');
            chips.querySelectorAll('.chip-word').forEach(function (o) { if (o !== chip) o.setAttribute('aria-disabled', 'true'); });
            // 정답 확인 단계에서만: 원래 표기로 채우고 강조 + 한글 해석 (PRD 6.4)
            UI.fill(blank, q.blank.original);
            blank.classList.add('is-filled');
            UI.burst(blank);
            if (e.sentenceKo) ko.append(h('p', { class: 'translation reveal', text: e.sentenceKo }));
            trail.set(i + 1, i, round.length + '문제 중 ' + (i + 1) + '번째 정답', (i + 1) + ' / ' + round.length);
            var st = streak.hit(!missed);
            if (st.milestone) {
              badge.hidden = false;
              UI.fill(badge, icon('leaf'), h('span', { text: '연속 ' + st.milestone + '번!' }));
              UI.pop(badge, 320);
              bd.line('streak', { count: st.milestone });
            } else bd.line('correct');
            // 도감을 보는 중에 예약이 돌아도 S.resume이 먼저 읽었으면 다시 읽지 않는다.
            repeatTimer = after(450, function () { if (!confirmStarted) speak(); });
            armGuard();
            return true;
          }
          missed = true;
          addOnce(review, e.word);
          chip.classList.add('is-wrong');
          chip.setAttribute('aria-disabled', 'true');
          UI.sfx('retry');
          bd.line('wrong');
          return false;
        }

        q.options.forEach(function (w) {
          var chip = h('button', { type: 'button', class: 'chip-word', disabled: true }, en(w));
          UI.draggable(chip, {
            target: blank,
            onDrop: function () { return choose(w, chip); },
            enabled: function () { return heard && !solved && !chip.disabled && chip.getAttribute('aria-disabled') !== 'true'; }
          });
          chip.addEventListener('click', function (ev) {
            // 방금 끌어 놓은 그 칩의 뒤따르는 클릭만 거른다. 키보드(Enter·Space, detail 0)는 언제나 받는다.
            if (ev.detail !== 0 && UI.justDragged(chip)) return;
            choose(w, chip);
          });
          chips.append(chip);
        });

        replay = listenButton(speak);
        stage.append(playLayout('context', playHead('context', trail), bd,
          h('section', { class: 'card card--main', 'aria-label': '편지 문제' },
            badge,
            h('p', { class: 'prompt-line', text: '문장을 듣고 빈칸에 들어갈 단어를 골라요.' }),
            h('div', { class: 'letter mg-noari' },
              h('span', { class: 'letter__stamp', 'aria-hidden': 'true' }, icon('leaf')),
              sentence, ko),
            h('div', { class: 'btn-row' }, replay),
            chips,
            // L6: 포인터 이벤트가 있는 기기에서만 끌기를 안내한다(끌기는 그때만 동작).
            h('p', { class: 'hint', text: '단어를 누르면 빈칸에 들어가요.' + (window.PointerEvent ? ' 빈칸으로 끌어다 놓아도 돼요.' : '') }),
            nextRow)));
        speak();
      }, { focus: function () { return replay; } });
    }
    show();
  }

  /* ── 6.6 결과 화면 (점솔, I12) ─────────────────────────────────────── */
  function praiseFor(r) {
    var lead = r.key === 'flash' ? '카드 ' + r.words.length + '장을 다 봤어요!' : r.stars === 3 ? '최고예요!' : r.stars === 2 ? '잘했어요!' : '끝까지 해냈어요!';
    var detail;
    if (r.key === 'flash') detail = '단어를 보고, 문장 속에서 다시 찾아 들었어요.';
    else if (r.key === 'match') detail = r.mistakes === 0 ? '실수 없이 짝 4쌍을 모두 찾았어요.' : '짝 4쌍을 모두 찾았어요. 카드 자리를 잘 기억했어요.';
    else if (r.key === 'listen') detail = r.score > 0 ? '처음 듣고 ' + r.score + '문제를 바로 골랐어요.' : '열 문제를 끝까지 귀 기울여 들었어요.';
    else detail = '편지 ' + r.total + '통의 빈칸을 모두 채웠어요. 처음에 ' + r.score + '개를 맞혔어요.';
    return { lead: lead, detail: detail };
  }

  /** 저장값 한 벌(st)만으로 다음 해금까지의 남은 별과 진행 막대를 계산한다(M6). */
  function nextUnlockInfo(st) {
    var order = P.unlockOrder();
    var k = 0;
    while (k < order.length && st.unlocked.indexOf(order[k]) >= 0) k++;
    if (k >= order.length) return null;
    var prev = k > 0 ? P.thresholdFor(order[k - 1]) : 0;
    var goal = P.thresholdFor(order[k]);
    var pct = goal > prev ? Math.max(0, Math.min(1, (st.stars - prev) / (goal - prev))) : 1;
    return { need: Math.max(0, goal - st.stars), pct: pct };
  }

  function wordChips(words, bd) {
    var list = h('ul', { class: 'review__list' });
    var latest = null;
    words.forEach(function (w) {
      var b = h('button', { type: 'button', class: 'review__chip', 'aria-label': w + ' 듣기' }, icon('speaker'), en(w));
      b.addEventListener('click', function () {
        var pb = speaking(b, T.play(w));
        latest = pb;
        if (!bd) return;
        bd.setState('thinking');   // 읽는 동안 점솔이 귀 기울이고, 끝나거나 멈추면(도감 열기 등) 기쁜 얼굴로 돌아온다
        pb.then(function () { if (latest === pb) bd.setState('happy'); });
      });
      list.append(h('li', null, b));
    });
    return list;
  }

  function renderResult(r) {
    // 다시 그려도 별을 두 번 더하지 않는다.
    commitRound(r);
    go('result', function (id) {
      var bd = UI.buddy('result');
      var p = praiseFor(r);
      var top;
      var stars = [];
      if (r.key === 'flash') {
        top = h('div', { class: 'result__done' }, h('span', { class: 'ribbon' }, icon('check'), '완료'));
      } else {
        var row = h('div', { class: 'result__stars', role: 'img', 'aria-label': '별 3개 중 ' + r.stars + '개' });
        for (var k = 0; k < 3; k++) { var s = starSvg(); stars.push(s); row.append(s); }
        top = row;
      }
      var countText = h('p', { class: 'result__count', 'aria-hidden': 'true' });

      // 다시 볼 단어 (오답 복습)
      var reviewSec;
      if (r.key === 'flash') {
        reviewSec = h('section', { class: 'review', 'aria-labelledby': 'review-title' },
          h('h2', { class: 'review__title', id: 'review-title', text: '오늘 본 단어' }),
          h('p', { class: 'review__hint', text: '단어를 누르면 다시 들려줘요.' }),
          wordChips(r.words, bd));
      } else {
        var words = r.review || [];
        reviewSec = h('section', { class: 'review', 'aria-labelledby': 'review-title' },
          h('h2', { class: 'review__title', id: 'review-title', text: '다시 들어 볼 단어' }),
          words.length
            ? [h('p', { class: 'review__hint', text: '처음에 헷갈렸던 단어예요. 눌러서 다시 들어 봐요.' }), wordChips(words, bd)]
            : h('p', { class: 'review__empty' }, icon('check'), h('span', { text: '모두 첫 번에 맞혔어요! 헷갈린 단어가 없어요.' })));
      }

      // 도감 진행 (별은 늘기만 한다). M6: 이번 판의 획득량은 그대로 두고, 합계·남은 수·막대는
      // 한 번에 읽은 저장값으로 함께 계산한다. 다른 탭이 바꾸면 같은 방식으로 다시 그린다.
      var dexSec = h('section', { class: 'dex-progress', 'aria-labelledby': 'dex-progress-title' });
      function drawDexProgress() {
        var st = store.get();
        var info = nextUnlockInfo(st);
        UI.fill(dexSec,
          h('h2', { class: 'dex-progress__title', id: 'dex-progress-title' }, icon('star', 'ico--star'),
            h('span', { text: '도감 별 +' + r.rec.gained + (r.key === 'flash' ? ' (카드 완료)' : '') + ' · 모은 별 ' + st.stars + '개' })),
          info ? [h('p', { class: 'dex-progress__text', text: '별 ' + info.need + '개 더 모으면 숨은 친구를 만나요.' }),
            h('span', { class: 'meter', 'aria-hidden': 'true' }, h('span', { class: 'meter__bar', style: 'width:' + Math.round(info.pct * 100) + '%' }))]
            : h('p', { class: 'dex-progress__text', text: '숲 친구 16명을 모두 만났어요!' }),
          S.saveFailed ? h('p', { class: 'dex-progress__text bad', role: 'status', text: '이 기기에서는 기록이 저장되지 않고 있어요. 창을 닫거나 새로 고치면 오늘 모은 별이 사라질 수 있어요.' }) : null);
        updateDex();
      }
      drawDexProgress();
      S.onStoreChange = drawDexProgress;
      S.onSaveChange = drawDexProgress;

      // 새 친구 등장 카드 (I5: 뒤집기). 그림 폭: 641px 이상 8.5rem(가로 카드), 그보다 좁으면 9.375rem.
      var fresh = (r.rec.newlyUnlocked || []).map(function (fid) {
        var f = C.get(fid);
        var card = h('div', { class: 'newfriend flip is-down mg-' + fid },
          h('div', { class: 'flip__inner' },
            h('div', { class: 'flip__face flip__front newfriend__front' },
              UI.friendImg(fid, 'happy', { sizes: UI.remSizes(8.5, '(max-width: 640px) 150px'), cls: 'newfriend__img' }),
              h('p', { class: 'newfriend__kicker', text: '새 친구를 만났어요!' }),
              h('p', { class: 'newfriend__name', text: f.name }),
              h('p', { class: 'newfriend__meta', text: f.species + ' · ' + f.role })),
            h('div', { class: 'flip__face flip__back newfriend__back', 'aria-hidden': 'true' },
              icon('acorn', 'newfriend__acorn'), h('span', { text: '누굴까요?' }))));
        return { id: fid, name: f.name, el: card };
      });
      var freshSec = fresh.length ? h('section', { class: 'newfriends', 'aria-label': '새로 만난 친구' },
        fresh.map(function (x) { return x.el; }),
        h('button', { type: 'button', class: 'btn btn--sun', onclick: renderCollection }, icon('star'), h('span', { text: '도감에서 보기' }))) : null;

      var social = h('p', { class: 'social' }, icon('people'), h('span', { text: SOCIAL[(r.rec.total + r.key.length) % SOCIAL.length] }));

      // M8: 다시 하기·다른 활동·처음으로를 긴 복습 목록 앞에 두어 첫 화면 안에서 누를 수 있게 한다.
      stage.append(h('div', { class: 'screen screen--play screen--result' },
        h('div', { class: 'play__head' }, h('div', { class: 'play__title' },
          h('h1', { class: 'play__name', text: activityName(r.key) + ' 결과' }),
          h('span', { class: 'chip chip--level', text: '레벨 ' + S.level }))),
        h('div', { class: 'play__main' },
          h('section', { class: 'card card--main result', 'aria-label': '결과' },
            h('div', { class: 'result__summary' },
            top, countText,
            h('p', { class: 'result__lead', text: p.lead }),
            h('p', { class: 'result__detail', text: p.detail }),
            r.key === 'listen' || r.key === 'context'
              ? h('p', { class: 'result__score', text: '처음에 맞힌 문제 ' + r.score + ' / ' + r.total })
              : r.key === 'match' ? h('p', { class: 'result__score', text: '실수 ' + r.mistakes + '번' }) : null,
            freshSec),
            h('div', { class: 'result__more' },
            h('div', { class: 'btn-row result__actions' },
              h('button', { type: 'button', class: 'btn btn--primary', onclick: function () { startActivity(r.key); } }, icon('again'), h('span', { text: '다시 하기' })),
              h('button', { type: 'button', class: 'btn btn--sun', onclick: renderActivities }, icon('map'), h('span', { text: '다른 활동' })),
              h('button', { type: 'button', class: 'btn btn--ghost', onclick: goHomePage }, icon('home'), h('span', { text: '처음으로' }))),
            reviewSec,
            social,
            dexSec))),
        h('div', { class: 'play__aside' }, bd.el)));

      function revealFriends() {
        if (id !== screenId) return;
        if (fresh.length) {
          fresh.forEach(function (x) { x.el.classList.remove('is-down'); });
          UI.sfx('unlock');
          bd.line('unlock', { name: fresh[0].name });
        } else {
          UI.sfx('done');
          bd.line('complete');
        }
      }
      // I12: 점솔이 별을 하나씩 센다. 줄임 모드면 한 번에.
      if (r.key === 'flash') { after(UI.reduced() ? 0 : 200, revealFriends); return; }
      bd.line('waiting');
      UI.countStars(stars, r.stars, function (n) { countText.textContent = '별 ' + n + '개'; }).then(function () {
        after(UI.reduced() ? 0 : 160, revealFriends);
      });
    });
  }

  /* ── 친구 도감 (소나무, I5) ────────────────────────────────────────── */
  function openFriend(fid, opener) {
    var f = C.get(fid);
    // 상세 그림 폭: mongle.css .friend-dialog__img 15rem, 640px 이하 10.625rem(170px)
    var big = UI.friendImg(fid, 'default', { sizes: UI.remSizes(15, '(max-width: 640px) 170px'), cls: 'friend-dialog__img' });
    var poseText = h('p', { class: 'friend-dialog__pose', 'aria-live': 'polite', text: f.states['default'].label + ' · ' + f.states['default'].action });
    var poses = h('div', { class: 'pose-row', role: 'group', 'aria-label': '표정 보기' });
    ['default', 'happy', 'thinking', 'surprised'].forEach(function (st) {
      var b = h('button', { type: 'button', class: 'pose-btn', 'aria-pressed': String(st === 'default') },
        UI.friendImg(fid, st, { lazy: true, alt: '', cls: 'pose-btn__img' }),
        h('span', { text: f.states[st].label }));
      b.addEventListener('click', function () {
        UI.setPose(big, fid, st);   // 256·512 후보와 대체 글을 함께 바꾼다
        poseText.textContent = f.states[st].label + ' · ' + f.states[st].action;
        poses.querySelectorAll('.pose-btn').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        UI.animate(big, [{ transform: 'scale(.94)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });
      });
      poses.append(b);
    });
    var dlg = h('dialog', { class: 'friend-dialog mg-' + fid, 'aria-labelledby': 'friend-dialog-name' });
    function close() {
      if (typeof dlg.close === 'function' && dlg.open) dlg.close();
      else cleanup();
    }
    // showModal이 없는 브라우저(Safari 15.4 미만)에서는 같은 모달 동작을 직접 만든다.
    var modal = typeof dlg.showModal === 'function';
    var shade = null, hiddenBg = [];
    function buttons() { return Array.prototype.slice.call(dlg.querySelectorAll('button')); }
    function onKey(ev) {
      if (ev.key === 'Escape' || ev.key === 'Esc') { ev.preventDefault(); close(); return; }
      if (ev.key !== 'Tab') return;
      var list = buttons(), first = list[0], last = list[list.length - 1];
      if (!dlg.contains(document.activeElement)) { ev.preventDefault(); first.focus(); }
      else if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
    function onFocusIn(ev) { if (!dlg.contains(ev.target)) buttons()[0].focus(); }
    function cleanup() {
      if (!dlg.isConnected) return;
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocusIn, true);
      hiddenBg.forEach(function (el) { el.removeAttribute('aria-hidden'); });
      if (shade) shade.remove();
      dlg.remove();
      // 도감 목록이 다른 탭 변경으로 다시 그려졌으면 같은 친구 카드로 돌아간다.
      var back = opener && opener.isConnected ? opener : document.querySelector('.dex-card[data-id="' + fid + '"]');
      if (back) back.focus();
    }
    dlg.append(
      h('div', { class: 'friend-dialog__art' }, big),
      h('div', { class: 'friend-dialog__body' },
        h('h2', { class: 'friend-dialog__name', id: 'friend-dialog-name', text: f.name }),
        en(f.english, 'friend-dialog__en'),
        h('p', { class: 'friend-dialog__meta', text: f.species + ' · ' + f.role }),
        h('p', { class: 'friend-dialog__desc', text: f.description }),
        poses, poseText,
        h('div', { class: 'btn-row btn-row--end' },
          h('button', { type: 'button', class: 'btn btn--ghost', onclick: close }, icon('close'), h('span', { text: '닫기' })))));
    dlg.addEventListener('close', cleanup);
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) close(); });   // 바깥(배경) 누르면 닫기
    if (modal) {
      document.body.appendChild(dlg);
      dlg.showModal();
    } else {
      shade = h('div', { class: 'dialog-shade', 'aria-hidden': 'true', onclick: close });
      dlg.classList.add('is-fallback');
      dlg.setAttribute('role', 'dialog');
      dlg.setAttribute('aria-modal', 'true');
      document.querySelectorAll('body > header, body > main, body > footer').forEach(function (el) {
        if (!el.hasAttribute('aria-hidden')) { el.setAttribute('aria-hidden', 'true'); hiddenBg.push(el); }
      });
      document.body.appendChild(shade);
      document.body.appendChild(dlg);
      dlg.setAttribute('open', '');
      document.addEventListener('keydown', onKey, true);
      document.addEventListener('focusin', onFocusIn, true);
      buttons()[0].focus();
    }
    UI.sfx('tap');
  }

  /** 도감은 지금 화면 위에 겹쳐 연다. 진행 중인 문제·결과는 그대로 두고, [돌아가기]로 그 자리에 돌아간다. */
  function renderCollection() {
    if (dex) { focusTitle(dex.el); return; }   // 도감에서 다시 눌러도 새로 그리지 않는다
    var active = document.activeElement;
    var opener = active && active !== document.body && stage.contains(active) ? active : dexBtn;
    var prev = stage.firstElementChild;
    T.stop();
    UI.clearFx();
    if (prev) prev.hidden = true;
    dex = { el: null, prev: prev, prevName: S.screen, opener: opener, queue: [], refresh: null };

    var bd = UI.buddy('collection');
    var summary = h('p', { class: 'dex-summary' });
    var nextLine = h('p', { class: 'dex-next' });
    var grid = h('ul', { class: 'dex-grid' });
    var saveNote = h('p', { class: 'settings__note', 'aria-live': 'polite' });
    // 썸네일 폭: 도감 칸(최소 8.75rem)의 90%. 좁은 화면은 두 칸이라 화면 폭의 약 1/3.
    var thumbSizes = UI.remSizes(8, '(max-width: 640px) 32vw');

    /** L1: 저장 안내는 저장 결과가 바뀌는 즉시 바뀐다(noteSave → dex.note). */
    function drawNote() {
      saveNote.textContent = S.saveFailed
        ? '이 기기에서는 기록이 저장되지 않고 있어요. 창을 닫거나 새로 고치면 별과 설정이 사라질 수 있어요.'
        : '별과 설정은 이 기기 브라우저에만 저장돼요. 이름은 저장하지 않아요.';
      saveNote.className = 'settings__note' + (S.saveFailed ? ' bad' : '');
    }
    dex.note = drawNote;

    // 다른 탭에서 별·설정이 바뀌어도 화면 전체가 아니라 목록만 바꾼다(열린 상세 창과 초점 유지).
    function draw() {
      var st = store.get();
      var next = store.nextUnlock();
      var focusedId = document.activeElement && grid.contains(document.activeElement) ? document.activeElement.getAttribute('data-id') : null;
      UI.fill(summary,
        h('span', { text: '만난 친구 ' + st.met.length + ' / ' + C.ids.length }),
        h('span', { class: 'dex-summary__stars' }, icon('star', 'ico--star'), '모은 별 ' + st.stars + '개'));
      nextLine.textContent = next ? '별 ' + next.need + '개 더 모으면 숨은 친구를 만나요. 활동을 끝까지 하면 별이 늘어요.' : '숲 친구를 모두 만났어요!';
      UI.fill(grid);
      C.ids.forEach(function (fid) {
        var f = C.get(fid);
        var isFresh = st.fresh.indexOf(fid) >= 0;
        var item;
        if (st.met.indexOf(fid) >= 0) {
          item = h('button', { type: 'button', class: 'dex-card mg-' + fid + (isFresh ? ' is-fresh' : ''), 'data-id': fid },
            isFresh ? h('span', { class: 'dex-card__new', text: '새 친구!' }) : null,
            h('span', { class: 'dex-card__art' }, UI.friendImg(fid, 'default', { lazy: true, alt: f.name, sizes: thumbSizes, cls: 'dex-card__img' })),
            h('span', { class: 'dex-card__name', 'aria-hidden': 'true', text: f.name }),
            h('span', { class: 'dex-card__meta', text: f.species }));
          item.addEventListener('click', function () { openFriend(fid, item); });
        } else {
          var need = Math.max(0, (P.thresholdFor(fid) || 0) - st.stars);
          item = h('div', { class: 'dex-card is-hidden' },
            h('span', { class: 'dex-card__art' }, UI.friendImg(fid, 'default', { lazy: true, alt: '', cls: 'dex-card__img' })),
            h('span', { class: 'dex-card__name', text: '숨은 친구' }),
            h('span', { class: 'dex-card__meta', text: '별 ' + need + '개 더 모으면 만나요' }));
        }
        grid.append(h('li', null, item));
      });
      if (focusedId) {
        var again = grid.querySelector('[data-id="' + focusedId + '"]');
        if (again) again.focus({ preventScroll: true });
      }
      drawNote();
    }
    dex.refresh = draw;

    var back = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { closeDex(); } },
      icon('back'), h('span', { text: '돌아가기' }));
    dex.el = h('div', { class: 'screen screen--play screen--collection' },
      h('div', { class: 'play__head' },
        h('div', { class: 'play__title' }, h('h1', { class: 'play__name', text: '친구 도감' })),
        summary),
      h('div', { class: 'play__main' },
        h('section', { class: 'card card--main', 'aria-label': '숲 친구 목록' }, nextLine, grid),
        h('section', { class: 'card settings', 'aria-labelledby': 'settings-title' },
          h('h2', { class: 'settings__title', id: 'settings-title', text: '설정' }),
          settingSwitch('sound', '효과음', '정답·카드 소리. 영어 읽기 소리는 그대로예요.'),
          settingSwitch('reduceMotion', '움직임 줄이기', '튀기·뒤집기·반짝이 효과를 끄고 결과만 보여 줘요.'),
          saveNote),
        h('div', { class: 'btn-row btn-row--start' }, back)),
      h('div', { class: 'play__aside' }, bd.el));
    stage.append(dex.el);
    document.body.setAttribute('data-screen', 'collection');
    UI.parallax(true);
    window.scrollTo(0, 0);
    UI.enter(dex.el);
    var fresh = store.get().fresh;
    draw();
    bd.line(fresh.length ? 'correct' : 'enter');
    // 새 친구 표시는 이번 방문에만 보이고 저장소에서는 확인한 것으로 표시
    fresh.forEach(function (fid) { noteSave(store.markSeen(fid)); });
    updateDex();
    focusTitle(dex.el);
  }

  /** 도감 닫기. silent면 아래 화면을 다시 보이기만 하고 기다리던 동작은 버린다([처음으로] 등). */
  function closeDex(silent) {
    if (!dex) return;
    var d = dex;
    dex = null;
    document.querySelectorAll('dialog.friend-dialog, .dialog-shade').forEach(function (el) { el.remove(); });
    document.querySelectorAll('body > [aria-hidden="true"]:not(.forest)').forEach(function (el) { el.removeAttribute('aria-hidden'); });
    d.el.remove();
    if (d.prev) d.prev.hidden = false;
    document.body.setAttribute('data-screen', d.prevName);
    UI.parallax(['start', 'levels', 'activities'].indexOf(d.prevName) >= 0);
    if (silent) return;
    if (activeMap) activeMap.draw();
    var target = d.opener && d.opener.isConnected && d.opener.offsetParent !== null ? d.opener : null;
    if (target) target.focus({ preventScroll: true });
    else focusTitle(stage);
    if (S.resume) S.resume();
    d.queue.forEach(function (fn) { fn(); });
  }

  function focusTitle(root) {
    var t = root.querySelector('h1');
    if (!t) return;
    t.setAttribute('tabindex', '-1');
    t.focus({ preventScroll: true });
  }

  /**
   * 저장 결과를 안내에 반영한다(학습은 막지 않음). 실패하면 바로 경고하고,
   * 뒤에 저장이 성공하면(그때 메모리의 진행 전체를 쓴다) 경고를 거둔다. 열린 도감·결과의 안내도 곧바로 바꾼다.
   */
  function noteSave(res) {
    if (!res || typeof res.saved !== 'boolean') return res;
    var failed = res.saved === false;
    if (failed !== !!S.saveFailed) {
      S.saveFailed = failed;
      if (dex && dex.note) dex.note();
      if (S.onSaveChange) S.onSaveChange();
    }
    return res;
  }

  /* ── 교사용 점검 화면 (PRD 5.5, 송울) ──────────────────────────────── */
  function renderCheck() {
    go('check', function (id) {
      var bd = UI.buddy('check', { size: 'sm' });
      var voiceSec = h('section', { class: 'card check', 'aria-labelledby': 'check-voice' });
      var dataSec = h('section', { class: 'card check', 'aria-labelledby': 'check-data' });
      var skipSec = h('section', { class: 'card check', 'aria-labelledby': 'check-skip' });
      var recSec = h('section', { class: 'card check', 'aria-labelledby': 'check-rec' });
      stage.append(h('div', { class: 'screen screen--check' },
        h('div', { class: 'check-head' },
          bd.el,
          h('div', null,
            h('h1', { class: 'screen-title', text: '교사용 점검' }),
            h('p', { class: 'check-banner', text: '학생에게 이 주소(?check)를 공유하지 마세요. 단어 수정은 words.csv로만 해요.' }))),
        voiceSec, dataSec, skipSec, recSec));
      bd.line('enter');

      // 음성
      voiceSec.append(h('h2', { id: 'check-voice', text: '음성' }), h('p', { class: 'loading-dots', text: '음성 목록 확인 중' }));
      // M4: 음성 목록이 바뀌어 다시 그릴 때는 시험 결과를 넣지 않는다(새로 시험하기 전까지 중립 상태).
      var testNote = '';
      voicePanel = function () { drawVoices(null); };
      S.voiceInit.then(function () { drawVoices(null); });
      /** testResult: 방금 끝난 [테스트 재생]의 결과('done'·'failed')만. 목록 갱신이면 null. */
      function drawVoices(testResult) {
        if (id !== screenId) return null;
        // 다시 그려도 초점이 있던 버튼으로 돌아간다(없어진 버튼이면 [테스트 재생]으로).
        var a = document.activeElement;
        var had = a && voiceSec.contains(a) ? (a.getAttribute('data-k') || 'test') : null;
        T.refreshVoices();
        var snap = T.snapshot();
        updateFooter();
        UI.fill(voiceSec, h('h2', { id: 'check-voice', text: '음성' }));
        if (!snap.supported) {
          voiceSec.append(h('p', { class: 'bad', text: '이 브라우저는 음성 합성을 지원하지 않아요.' }));
          bd.line('novoice');
          return null;
        }
        voiceSec.append(h('p', null, '선택된 음성: ',
          snap.voice ? h('b', null, en(snap.label)) : h('b', { class: 'bad', text: '영어 음성 없음' }),
          snap.allFailed ? h('span', { class: 'bad', text: ' (모든 후보 재생 실패)' }) : null,
          snap.blocked ? h('span', { class: 'bad', text: ' (브라우저가 소리 재생을 막음)' }) : null));
        var tbody = h('tbody');
        snap.candidates.forEach(function (v, k) {
          tbody.append(h('tr', { class: k === snap.index ? 'is-selected' : null },
            h('td', { text: String(k + 1) }),
            h('td', null, en(v.name)),
            h('td', { text: T.normLang(v.lang) }),
            h('td', { text: T.isLocal(v) ? '기기 내' : '서버' })));
        });
        voiceSec.append(h('h3', { text: '감지된 영어 음성 ' + snap.candidates.length + '개 (위에서부터 사용 순서)' }));
        if (snap.candidates.length) {
          voiceSec.append(h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'data-k': 'voices', 'aria-label': '영어 음성 목록 (좌우로 밀어 볼 수 있어요)' }, h('table', null,
            h('thead', null, h('tr', null, h('th', { scope: 'col', text: '순서' }), h('th', { scope: 'col', text: '이름' }), h('th', { scope: 'col', text: '언어' }), h('th', { scope: 'col', text: '구분' }))),
            tbody)));
        } else {
          voiceSec.append(h('p', { class: 'bad', text: '영어 음성이 없어요. 기기 설정에서 영어 음성을 설치하거나 다른 브라우저로 점검해 주세요.' }));
          bd.line('novoice');
        }
        voiceSec.append(h('p', { class: 'muted', text: '전체 음성 ' + snap.allVoices.length + '개 중 영어 ' + snap.candidates.length + '개. 같은 PC라도 브라우저마다 목록이 다를 수 있어요. 서버 음성은 학교망에서 막히면 소리가 안 날 수 있어요.' }));
        // 영어 후보가 있을 때만 영어 테스트를 하고, 실제로 영어 음성이 끝까지 읽었을 때만 성공이라고 알린다.
        var test = listenButton(function () {
          if (!T.snapshot().hasEnglish) return;
          bd.line('listening');
          testNote = '';
          testMsg.textContent = '';
          speaking(test, T.play('Hello. The dog is big.')).then(function (res) {
            if (id !== screenId || res === 'cancelled') return;
            drawVoices(res);
          });
        }, '테스트 재생');
        test.setAttribute('data-k', 'test');
        if (!snap.hasEnglish) {
          test.disabled = true;
          test.setAttribute('aria-describedby', 'check-test-msg');
        }
        var testMsg = h('p', { id: 'check-test-msg', role: 'status', class: testResult === 'done' ? 'ok' : (testResult || !snap.hasEnglish) ? 'bad' : 'muted' });
        if (testResult === 'done') { testMsg.textContent = '영어 음성(' + snap.label + ')으로 끝까지 읽었어요.'; bd.line('correct'); }
        else if (testResult) {
          testMsg.textContent = snap.blocked
            ? '브라우저가 소리 재생을 막았어요. 주소창의 사이트 설정에서 소리를 허용한 뒤 다시 시험해 주세요.'
            : '영어로 읽지 못했어요. 영어 음성 설치·소리 설정을 확인해 주세요.';
          bd.line('novoice');
        }
        else if (!snap.hasEnglish) testMsg.textContent = '영어 음성이 없어서 테스트할 수 없어요.';
        else testMsg.textContent = testNote;
        var retry = snap.allFailed || snap.blocked ? h('button', { type: 'button', class: 'btn btn--ghost', 'data-k': 'retry', text: '실패 기록 지우고 다시 시도',
          onclick: function () {
            testNote = '실패 기록을 지웠어요. [테스트 재생]으로 다시 확인해 주세요.';
            T.resetFailures();   // 목록 갱신 알림으로 다시 그려진다(중립 상태)
            if (voiceSec.contains(retry)) drawVoices(null);
          } }) : null;
        voiceSec.append(h('div', { class: 'btn-row btn-row--start' }, test, retry), testMsg);
        if (had) {
          var back = voiceSec.querySelector('[data-k="' + had + '"]') || (test.disabled ? voiceSec.querySelector('[data-k="voices"]') : test);
          if (back && !back.disabled) back.focus({ preventScroll: true });
        }
        return test;
      }

      // 데이터
      function drawData() {
        if (id !== screenId) return;
        UI.fill(dataSec, h('h2', { id: 'check-data', text: '단어 데이터 (words.csv)' }));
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
            // L3: 한 판에 실제로 넣을 수 있는 수(혼동쌍을 한 단어만 남긴 뒤)를 필요 수와 비교한다.
            // 원본 수는 따로 적는다. 수는 넉넉한데 못 내는 경우는 혼동쌍을 한 판에 같이 낼 수 없어서다.
            var usable = typeof a.usable === 'number' ? a.usable : a.count;
            var why = !a.ok && a.count >= a.need ? ' · 혼동쌍 제외 후 부족' : '';
            return h('td', { class: a.ok ? 'ok' : 'bad' },
              h('span', { text: (a.ok ? '가능' : '준비 중') + ' (' + usable + '/' + a.need + ')' }),
              h('span', { class: 'cell-raw', text: '원본 ' + a.count + '개' + why }));
          };
          tb.append(h('tr', null,
            h('th', { scope: 'row', text: '레벨 ' + n + (n === 3 ? ' (1차 미사용)' : '') }),
            h('td', { text: String((ds.byLevel[n] || []).length) }),
            cell('flash'), cell('listen'), cell('match'), cell('context')));
        });
        dataSec.append(h('h3', { text: '레벨별 사용 단어 수와 활동 가능 여부 (한 판에 쓸 수 있는 수/필요 수, 원본은 혼동쌍을 빼기 전 수)' }),
          h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': '레벨별 활동 가능 표 (좌우로 밀어 볼 수 있어요)' }, h('table', null,
            h('thead', null, h('tr', null, h('th', { scope: 'col', text: '레벨' }), h('th', { scope: 'col', text: '단어 수' }),
              h('th', { scope: 'col', text: '플래시카드' }), h('th', { scope: 'col', text: '듣고 고르기' }), h('th', { scope: 'col', text: '짝 맞추기' }), h('th', { scope: 'col', text: '문맥 학습' }))),
            tb)));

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
          bd.line('wrong');
        }
        var reload = h('button', {
          type: 'button', class: 'btn btn--ghost',
          onclick: function () {
            if (reload.disabled) return;
            reload.disabled = true;
            reload.lastChild.textContent = '불러오는 중…';
            loadData().then(drawData);
          }
        }, icon('again'), h('span', { text: '다시 불러오기' }));
        dataSec.append(h('div', { class: 'btn-row btn-row--start' }, reload));
      }
      dataSec.append(h('h2', { id: 'check-data', text: '단어 데이터 (words.csv)' }), h('p', { class: 'loading-dots', text: '불러오는 중' }));
      S.dataPromise.then(drawData);

      // 우회
      skipSec.append(h('h2', { id: 'check-skip', text: '음성 점검 우회' }),
        h('p', { text: '학생 화면의 음성 점검을 건너뛰고 숲길 지도로 바로 갑니다. 이 탭을 닫을 때까지만 유지되고 저장하지 않아요.' }),
        h('div', { class: 'btn-row btn-row--start' },
          h('button', {
            type: 'button', class: 'btn btn--sun',
            onclick: function () {
              setBypass(true);
              leaveCheck();
              goLevels();
            }
          }, icon('map'), h('span', { text: '음성 점검 건너뛰고 시작' }))));

      // 기록과 설정
      var resetBox = h('div', { class: 'reset' });
      var resetStep = 'idle', asked = null;
      function latest() { if (typeof store.reload === 'function') store.reload(); return store.get(); }
      // 다른 탭에서 기록이 바뀌면 열린 확인을 최신 숫자로 다시 묻는다.
      S.onStoreChange = function () { drawReset(resetStep === 'ask' ? 'changed' : 'idle', false); };
      function drawReset(step, focusAfter) {
        // 다시 그려 버튼이 바뀌어도 이 상자 안에 있던 초점은 [취소]·[기록 지우기]로 이어 준다.
        var hadFocus = resetBox.contains(document.activeElement);
        UI.fill(resetBox);
        var st = step === 'ask' || step === 'changed' ? latest() : store.get();
        resetStep = step === 'changed' ? 'ask' : step;
        if (step === 'ask' || step === 'changed') {
          // M1: 교사가 이 확인에서 본 저장값 전체(get() 한 벌)를 그대로 초기화 함수에 넘긴다.
          asked = st;
          if (step === 'changed') resetBox.append(h('p', { class: 'bad', role: 'status', text: '다른 창에서 기록이 바뀌었어요. 아래 최신 기록으로 다시 확인해 주세요.' }));
          var cancel = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { drawReset('idle', true); } }, h('span', { text: '취소' }));
          resetBox.append(
            h('p', { class: 'reset__warn', role: 'alert', text: '정말 지울까요? 모은 별 ' + st.stars + '개, 한 판 ' + st.rounds + '번, 만난 친구 ' + st.met.length + '명, 최고 기록, 설정이 처음 상태로 돌아가요. 되돌릴 수 없어요.' }),
            h('div', { class: 'btn-row btn-row--start' },
              h('button', {
                type: 'button', class: 'btn btn--danger',
                onclick: function () {
                  // 이 화면에서 먼저 비교하고(옛 reset이 인자를 무시해도 보호), 같은 쓰기 구간 안의 비교는 reset(asked)이 한다.
                  if (!asked || JSON.stringify(latest()) !== JSON.stringify(asked)) {
                    drawReset('changed', false);
                    return;
                  }
                  var res = store.reset(asked);
                  if (res && res.conflict === true) {
                    // 확인과 삭제 사이에 다른 창이 저장했다: 지우지 않고 최신 숫자로 다시 묻는다.
                    updateDex();
                    drawReset('changed', false);
                    return;
                  }
                  if (res && res.saved === false && res.state && JSON.stringify(res.state) === JSON.stringify(asked) &&
                      (asked.stars || asked.rounds || asked.unlocked.length)) {
                    // 저장소를 읽지 못해 확인 자체를 못 했다: 아무것도 지우지 않았다고 그대로 알린다.
                    drawReset('kept', true);
                    return;
                  }
                  applySettings();
                  updateDex();
                  drawReset(res && res.saved === false ? 'unsaved' : 'done', true);
                }
              }, h('span', { text: '네, 기록을 지울게요' })),
              cancel));
          if (step === 'ask' || hadFocus) cancel.focus();
          return;
        }
        if (step === 'done') resetBox.append(h('p', { class: 'ok', role: 'status', text: '기록을 지웠어요. 별 0개에서 다시 시작해요.' }));
        if (step === 'kept') {
          resetBox.append(h('p', { class: 'bad', role: 'alert',
            text: '이 기기 저장소를 읽지 못해서 기록을 지우지 않았어요. 잠시 뒤 다시 시도하거나 브라우저의 저장 공간 설정을 확인해 주세요.' }));
        }
        if (step === 'unsaved') {
          resetBox.append(h('p', { class: 'bad', role: 'alert',
            text: '이 화면의 기록은 지웠지만, 이 기기 저장소에서는 지우지 못했어요. 브라우저의 사생활 보호 설정이나 저장 공간을 확인해 주세요.' }));
        }
        var startBtn = h('button', { type: 'button', class: 'btn btn--ghost', onclick: function () { drawReset('ask'); } }, icon('close'), h('span', { text: '기록 지우기' }));
        resetBox.append(
          h('p', null, '이 기기에 저장된 기록: 모은 별 ' + st.stars + '개, 한 판 ' + st.rounds + '번, 만난 친구 ' + st.met.length + '명'),
          h('div', { class: 'btn-row btn-row--start' }, startBtn));
        if (focusAfter || hadFocus) startBtn.focus();
      }
      recSec.append(h('h2', { id: 'check-rec', text: '기록과 설정' }),
        settingSwitch('sound', '효과음', '정답·카드 효과음. 영어 읽기 소리와는 따로예요.'),
        settingSwitch('reduceMotion', '움직임 줄이기', '튀기·뒤집기·반짝이 효과를 끄고 결과만 보여 줘요.'),
        resetBox);
      drawReset('idle');
    });
  }

  /* ── 시작 ─────────────────────────────────────────────────────────── */
  homeBtn.addEventListener('click', function () {
    if (IS_CHECK) {   // 교사 점검 화면은 예전처럼 앱 첫 화면(소리 확인)으로
      closeDex(true);
      leaveCheck();
      renderStart();
      return;
    }
    goHomePage();
  });
  // 안내 문장 자동 낭독은 사용자가 한 번이라도 누른 뒤에만(브라우저 자동 재생 제한)
  function markActed() { S.userActed = true; }
  document.addEventListener('pointerdown', markActed, true);
  document.addEventListener('keydown', markActed, true);
  dexBtn.addEventListener('click', renderCollection);
  soundBtn.addEventListener('click', function () { toggleSetting('sound'); });
  UI.onMotion(function () {
    // 운영체제 설정이 바뀌면 숲길 위 걷는 친구 자리만 다시 맞춘다.
    if (activeMap) activeMap.draw();
  });
  // 같은 기기의 다른 탭이 별·도감을 바꾸면 이 탭도 다시 읽어 덮어쓰지 않게 한다.
  var STORE_KEY = P.KEY || 'mongle-wordforest-v1';
  window.addEventListener('storage', function (e) {
    if (e.key !== STORE_KEY && e.key !== null) return;
    if (typeof store.reload === 'function') store.reload();
    else store = P.create(safeStorage());
    applySettings();
    updateDex();
    if (dex) dex.refresh();
    if (S.onStoreChange) S.onStoreChange();
  });

  applySettings();
  updateDex();
  loadData();
  S.voiceInit = T.init(3000).then(function (snap) { updateFooter(); return snap; });

  if (IS_CHECK) renderCheck();
  else if (S.bypass) goLevels();
  else renderStart();

  // 점검·디버그용 (학생 화면에는 영향 없음)
  window.SWApp = {
    state: S, store: store,
    go: { start: renderStart, levels: renderLevels, activities: renderActivities, collection: renderCollection, check: renderCheck }
  };
})();
