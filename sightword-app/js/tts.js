/* ==========================================================================
   tts.js — 브라우저 내장 음성(Web Speech API) 래퍼  (PRD 7장, 5.1)
   - 영어 음성 우선순위: 미국·기기 내 → 다른 영어·기기 내 → 미국·서버 → 다른 영어·서버
   - 음성 목록 대기: voiceschanged 신호 + 0.25초 재확인, 최대 3초
   - 시작·종료 신호가 누락되거나 재생이 실패하면 다음 음성으로 전환
   - 새 재생 전에 이전 재생을 항상 취소 (겹침·쌓임 방지)
   전역: window.SWTTS
   ========================================================================== */
(function (root) {
  'use strict';

  var synth = root.speechSynthesis || null;
  var RATE = 0.8;
  // 이 시간 안에 소리가 시작되지 않으면 실패로 보고 다음 후보로.
  // 너무 짧으면 첫 재생이 느린 태블릿에서 멀쩡한 음성을 건너뛰므로 넉넉히 둔다.
  var START_TIMEOUT_MS = 6000;
  var END_TIMEOUT_MS = 10000;    // 짧은 단어·예문을 읽은 뒤 종료 신호가 빠진 경우
  var PLAY_TIMEOUT_MS = 30000;   // 후보가 많은 기기에서도 한 번의 재생 요청은 유한하게

  var state = {
    supported: !!(synth && root.SpeechSynthesisUtterance),
    ready: false,
    allVoices: [],
    candidates: [],      // 우선순위대로 정렬된 영어 음성
    index: 0,            // 지금 쓰는 후보 번호
    allFailed: false,
    unlocked: false,     // 이 탭에서 음성 재생이 한 번이라도 시작됐는지
    blocked: false       // 마지막 재생을 브라우저가 권한 문제(not-allowed)로 막았는지
  };

  var active = null;      // 현재 요청만 발화 객체와 타이머를 소유한다.
  var failedVoices = new Set();
  var initPromise = null;

  var listeners = { change: [], allfailed: [] };

  function emit(name, payload) {
    (listeners[name] || []).forEach(function (fn) { try { fn(payload); } catch (e) { /* noop */ } });
  }

  function normLang(lang) {
    return String(lang || '').replace(/_/g, '-').toLowerCase();
  }
  function isEnglish(v) { return normLang(v.lang).indexOf('en') === 0; }
  function isUS(v) { return normLang(v.lang) === 'en-us'; }
  function isLocal(v) { return v.localService !== false; }   // 값이 없으면 기기 내로 본다

  function rank(v) {
    var us = isUS(v), local = isLocal(v);
    if (local && us) return 1;
    if (local) return 2;
    if (us) return 3;
    return 4;
  }

  function buildCandidates(list) {
    return list
      .filter(isEnglish)
      .map(function (v, i) { return { v: v, r: rank(v), i: i }; })
      .sort(function (a, b) {
        if (a.r !== b.r) return a.r - b.r;
        if (a.v['default'] !== b.v['default']) return a.v['default'] ? -1 : 1;
        return a.i - b.i;
      })
      .map(function (x) { return x.v; });
  }

  function voiceKey(v) {
    return [v.voiceURI || v.name, normLang(v.lang), isLocal(v)].join('|');
  }

  // 실제로 소리가 난 음성. 학생이 [소리 확인]으로 들은 음성과 이후 활동 음성이 같도록,
  // 목록에 더 높은 순위 음성이 늦게 들어와도 이 음성이 실패하기 전까지는 바꾸지 않는다.
  var heardKey = null;

  function selectCandidate() {
    if (heardKey && !failedVoices.has(heardKey)) {
      var kept = state.candidates.findIndex(function (v) { return voiceKey(v) === heardKey; });
      if (kept >= 0) { state.allFailed = false; state.index = kept; return; }
    }
    var next = state.candidates.findIndex(function (v) { return !failedVoices.has(voiceKey(v)); });
    state.allFailed = next < 0 && state.candidates.length > 0;
    // 전부 실패했을 때도 점검 화면에는 마지막 후보와 실패 여부를 표시한다.
    state.index = next < 0 ? Math.max(0, state.candidates.length - 1) : next;
  }

  function refreshVoices() {
    if (!state.supported) return [];
    var list;
    try { list = synth.getVoices() || []; } catch (e) { list = state.allVoices; }
    state.allVoices = list.slice();
    state.candidates = buildCandidates(list);
    selectCandidate();
    return state.candidates;
  }

  /** 처음에는 최대 3초 대기하고 그 후에도 늦게 추가된 기기 음성을 반영한다. */
  function init(maxMs) {
    if (initPromise) return initPromise.then(snapshot);
    initPromise = new Promise(function (resolve) {
      if (!state.supported) { state.ready = true; resolve(snapshot()); return; }
      var poll, limit;
      function finish() {
        clearInterval(poll);
        clearTimeout(limit);
        state.ready = true;
        emit('change', snapshot());
        resolve(snapshot());
      }
      function check() {
        refreshVoices();
        if (state.ready) emit('change', snapshot());
        else if (state.candidates.length) finish();
      }
      if (synth.addEventListener) synth.addEventListener('voiceschanged', check);
      else synth.onvoiceschanged = check;
      poll = setInterval(check, 250);
      limit = setTimeout(function () {
        refreshVoices();
        finish();
      }, maxMs == null ? 3000 : maxMs);
      check();
    });
    return initPromise;
  }

  function currentVoice() {
    return state.candidates[state.index] || null;
  }

  function hasEnglish() { return state.candidates.length > 0 && !state.allFailed; }

  function voiceLabel(v) {
    v = v || currentVoice();
    if (!v) return '';
    return v.name + ' · ' + String(v.lang || '').replace(/_/g, '-');
  }

  // 영어 음성이 없는 기기에서도 안내 문장을 읽을 수 있게 실제 설치된 음성을 고른다.
  function deviceVoice() {
    var available = state.allVoices.filter(function (v) { return !failedVoices.has(voiceKey(v)); });
    return available.find(function (v) { return isLocal(v) && v['default']; }) ||
      available.find(isLocal) || available.find(function (v) { return v['default']; }) || available[0];
  }

  var lastBusyStop = -Infinity;

  function cancelSpeech() {
    if (!state.supported) return;
    if (synth.speaking || synth.pending) lastBusyStop = Date.now();
    try { synth.cancel(); } catch (e) { /* noop */ }
  }

  /** cancel()이 동기적으로 오류를 보내거나 아무 이벤트도 보내지 않아도 요청을 끝낸다. */
  function stop() {
    if (active) active.finish('cancelled');
    cancelSpeech();
  }

  /** 순서대로 읽기. 각 요청은 재생·재시도·간격 중 언제든 취소될 수 있다.
   *  opts: { anyVoice, lang, rate, onstart }  Promise → 'done' | 'cancelled' | 'failed'
   */
  function play(parts, opts) {
    stop();
    if (!state.supported) return Promise.resolve('failed');
    opts = opts || {};
    if (!Array.isArray(parts)) parts = [parts];
    if (!parts.length) return Promise.resolve('done');
    parts = parts.map(function (p) { return typeof p === 'string' ? { text: p } : p; });
    // voiceschanged 알림이 빠져도 매 재생 전에 목록을 다시 보고, 영어 여부가 바뀌었으면 화면에 알린다.
    var hadEnglish = hasEnglish();
    refreshVoices();
    if (hadEnglish !== hasEnglish()) {
      emit('change', snapshot());
      if (!hasEnglish()) emit('allfailed', snapshot());
    }
    // 학습 낭독은 영어 음성으로만 한다. 영어 후보가 없으면 한국어 등 다른 음성으로 읽지 않고 실패로 돌려준다.
    if (!opts.anyVoice && !hasEnglish()) return Promise.resolve('failed');

    return new Promise(function (resolve) {
      var index = 0;
      var timer, deadline;
      var request = { utterance: null, finish: finish };
      active = request;

      function clearStep() {
        clearTimeout(timer);
        var u = request.utterance;
        if (u) u.onstart = u.onend = u.onerror = null;
        request.utterance = null;
      }

      function finish(result) {
        if (active !== request) return;
        clearStep();
        clearTimeout(deadline);
        active = null;
        resolve(result);
      }

      function schedule(fn, ms) {
        clearTimeout(timer);
        timer = setTimeout(function () { if (active === request) fn(); }, ms);
      }

      function attempt() {
        var part = parts[index];
        var fallback = !!opts.anyVoice;   // 영어가 없으면 위에서 이미 실패로 돌려줬다
        var voice = fallback ? deviceVoice() : currentVoice();
        var u;

        function current() {
          return active === request && request.utterance === u;
        }

        function complete() {
          if (!current()) return;
          state.unlocked = true;
          state.blocked = false;
          clearStep();
          index++;
          if (index === parts.length) finish('done');
          else schedule(attempt, part.pause || 0);
        }

        function fail(code) {
          if (!current()) return;
          clearStep();
          cancelSpeech();
          // 앱이 취소한 발화는 이미 분리했다. 활성 발화의 canceled도 엔진 오류일 수 있다.
          // 권한 거절은 음성 탓이 아니므로 후보를 지우지 않는다. 연속 실패 횟수는 화면(app.js)이 세어
          // 다시 시도한 뒤에도 실패하면 교사 안내를 띄운다(PRD 5.1).
          if (code === 'not-allowed') state.blocked = true;
          if (code === 'not-allowed' || fallback || !voice) { finish('failed'); return; }
          failedVoices.add(voiceKey(voice));
          selectCandidate();
          if (hasEnglish()) {
            schedule(attempt, 80);
            emit('change', snapshot());
          } else {
            finish('failed');
            emit('change', snapshot());
            emit('allfailed', snapshot());
          }
        }

        try {
          u = new root.SpeechSynthesisUtterance(part.text);
          request.utterance = u;
          if (voice) { u.voice = voice; u.lang = voice.lang; }
          else if (opts.lang) u.lang = opts.lang;
          u.rate = opts.rate || RATE;
          u.onstart = function () {
            if (!current()) return;
            state.unlocked = true;
            state.blocked = false;
            if (voice && !fallback) heardKey = voiceKey(voice);
            // 이 요청에서 실제로 소리가 처음 나기 시작한 순간을 한 번 알린다(짝 맞추기 채점 허용 등).
            if (!request.started) {
              request.started = true;
              if (typeof opts.onstart === 'function') { try { opts.onstart(); } catch (e) { /* 화면 쪽 오류가 재생을 막지 않게 */ } }
            }
            schedule(function () {
              // 엔진이 이미 멈춘 경우에는 종료 이벤트만 빠진 것으로 본다.
              if (synth.speaking === false && !synth.pending) complete();
              else fail();
            }, END_TIMEOUT_MS);
          };
          u.onend = complete;
          u.onerror = function (ev) { fail(ev && ev.error); };
          schedule(fail, START_TIMEOUT_MS);
          synth.speak(u);
        } catch (e) {
          if (u) fail();
          else finish('failed');
        }
      }

      deadline = setTimeout(function () {
        if (active !== request) return;
        finish('failed');
        cancelSpeech();
      }, PLAY_TIMEOUT_MS);

      // 첫 재생은 터치 안에서 바로 실행한다. 재생 도중 취소한 경우만 잠시 기다린다.
      if (state.unlocked && Date.now() - lastBusyStop < 150) schedule(attempt, 60);
      else attempt();
    });
  }

  /** 단어만 2번 (사이 0.5초) — 듣고 고르기·짝 맞추기. opts.onstart: 소리가 처음 나기 시작할 때 */
  function playWordTwice(word, opts) {
    return play([{ text: word, pause: 500 }, { text: word }], opts);
  }

  /** 기기에 있는 아무 음성으로 읽기 — "Please tell your teacher." 안내용 */
  function playAnyVoice(text) {
    return play([{ text: text }], { anyVoice: true });
  }

  /** 다음 후보부터 다시 시도할 수 있게 실패 상태를 되돌린다(교사 점검 화면용). */
  function resetFailures() {
    failedVoices.clear();
    state.blocked = false;
    refreshVoices();
    emit('change', snapshot());
  }

  function snapshot() {
    return {
      supported: state.supported,
      ready: state.ready,
      hasEnglish: hasEnglish(),
      allFailed: state.allFailed,
      blocked: state.blocked,
      voice: currentVoice(),
      label: voiceLabel(),
      candidates: state.candidates.slice(),
      allVoices: state.allVoices.slice(),
      index: state.index
    };
  }

  function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); }

  root.SWTTS = {
    init: init,
    play: play,
    playWordTwice: playWordTwice,
    playAnyVoice: playAnyVoice,
    stop: stop,
    snapshot: snapshot,
    voiceLabel: voiceLabel,
    isLocal: isLocal,
    normLang: normLang,
    resetFailures: resetFailures,
    refreshVoices: refreshVoices,
    on: on
  };
})(typeof self !== 'undefined' ? self : this);
