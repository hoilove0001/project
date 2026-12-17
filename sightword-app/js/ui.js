/* ==========================================================================
   ui.js — 몽글 단어숲 화면 도우미 (전역 window.SWUI)
   DOM 만들기, 몽글 친구(캐릭터)와 말풍선, 입자, 효과음(WebAudio, 파일 없음),
   화면 전환, 포인터 시차, 숲길 지도, 발자국 진행 막대, 별 세기, 끌어다 놓기,
   움직임 줄이기 판정.
   - 모든 대기(애니메이션·타이머)는 끝나지 않을 때를 대비해 시간 제한으로 끝낸다.
   - 움직임 줄이기(운영체제 설정 또는 앱 설정)이면 장식 움직임은 하지 않고 결과만 보여 준다.
   의존: SWChars(js/characters.js) — 캐릭터 이미지 경로·대체 텍스트·문구
   ========================================================================== */
(function (root) {
  'use strict';

  var doc = root.document;

  /* ── DOM ─────────────────────────────────────────────────────────── */
  /** 요소 만들기. CSV 내용은 항상 text로만 넣는다(HTML로 해석하지 않음). */
  function h(tag, attrs) {
    var el = doc.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'svg') el.innerHTML = v;            // 이 파일 안의 고정 SVG 문자열만
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    el.appendChild(typeof child === 'string' ? doc.createTextNode(child) : child);
  }
  /** 안을 비우고 새로 채운다 (replaceChildren가 없는 옛 사파리 12·13 대비) */
  function fill(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
    for (var i = 1; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  /** 영어 글자: Andika 글꼴 + lang="en" */
  function en(text, cls) { return h('span', { class: 'en' + (cls ? ' ' + cls : ''), lang: 'en', text: text }); }

  /* ── 아이콘 (자체 제작 SVG, 장식이므로 aria-hidden) ─────────────────── */
  var S = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">';
  var ICON = {
    home: S + '<path d="M3.5 11.2 12 4l8.5 7.2"/><path d="M5.8 9.6V20h4.4v-5.2h3.6V20h4.4V9.6"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.6l2.75 5.9 6.45.75-4.78 4.4 1.27 6.37L12 16.8l-5.69 3.22 1.27-6.37L2.8 9.25l6.45-.75z"/></svg>',
    note: S + '<path d="M9 18V5.5l10-2v12"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor"/><circle cx="16.5" cy="15.5" r="2.6" fill="currentColor"/></svg>',
    noteOff: S + '<path d="M9 18V9m0-3.5 10-2v9"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor"/><path d="M3.5 3.5l17 17"/></svg>',
    speaker: S + '<path d="M4 9.2v5.6h3.8L13 19V5L7.8 9.2H4z" fill="currentColor"/><path d="M16.3 8.7a4.7 4.7 0 0 1 0 6.6"/><path d="M18.8 6.2a8.2 8.2 0 0 1 0 11.6"/></svg>',
    wave: S + '<path d="M3 9c3-3 6 3 9 0s6-3 9 0"/><path d="M3 15c3-3 6 3 9 0s6-3 9 0"/></svg>',
    check: S + '<path d="M5 12.5l4.3 4.3L19 7.2" stroke-width="3"/></svg>',
    close: S + '<path d="M6 6l12 12M18 6 6 18" stroke-width="2.6"/></svg>',
    back: S + '<path d="M10 5 3 12l7 7"/><path d="M3.5 12H21"/></svg>',
    again: S + '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 3.8v3.6h3.6"/></svg>',
    map: S + '<path d="M3.5 6.2 9 4l6 2.2L20.5 4v13.8L15 20l-6-2.2-5.5 2.2z"/><path d="M9 4v13.8M15 6.2V20"/></svg>',
    people: S + '<circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M3 19c.6-3.6 3-5.5 5.5-5.5S13.4 15.4 14 19"/><path d="M14.8 13.8c2.6-.6 5.2.9 5.7 4.2"/></svg>',
    leaf: '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path fill="#7bbf7a" d="M27 4C14 4 5 10 5 20c0 3 1 5 2.3 6.5C9 18 15 13 21 11 15.5 14.5 11 19.5 9.2 27.8 11 28.6 13 29 15 29c9 0 12-11 12-25z"/><path fill="none" stroke="#2e6a4c" stroke-width="1.6" stroke-dasharray="2 2.4" stroke-linecap="round" d="M9 27.6C11 19.5 15.5 14.5 21 11"/></svg>',
    paw: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><ellipse cx="12" cy="15.6" rx="5" ry="4.2"/><ellipse cx="5.6" cy="10.2" rx="2" ry="2.5"/><ellipse cx="9.6" cy="6.6" rx="2" ry="2.6"/><ellipse cx="14.4" cy="6.6" rx="2" ry="2.6"/><ellipse cx="18.4" cy="10.2" rx="2" ry="2.5"/></svg>',
    acorn: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M5 10c0-3 3.1-5 7-5s7 2 7 5H5z"/><path fill="currentColor" opacity=".55" d="M6.3 11h11.4c0 5-2.6 9-5.7 9s-5.7-4-5.7-9z"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 5V2.8"/></svg>',
    abc: '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"><circle cx="10.5" cy="28" r="5"/><path d="M15.5 23v10"/><path d="M21 15v18"/><circle cx="26" cy="28" r="5"/><path d="M40.7 24.2A5 5 0 1 0 40.7 31.8"/></g></svg>'
  };
  function icon(name, cls) {
    return h('span', { class: 'ico' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true', svg: ICON[name] || '' });
  }

  /* ── 움직임 줄이기 ────────────────────────────────────────────────── */
  var mqReduce = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var userReduce = false;
  var motionListeners = [];
  function reduced() { return userReduce || !!(mqReduce && mqReduce.matches); }
  function applyMotion() {
    doc.documentElement.classList.toggle('is-reduced', reduced());
    motionListeners.forEach(function (fn) { try { fn(reduced()); } catch (e) { /* 다른 구독자는 계속 */ } });
  }
  function setReduce(v) { userReduce = !!v; applyMotion(); }
  function onMotion(fn) { motionListeners.push(fn); }
  if (mqReduce) {
    if (mqReduce.addEventListener) mqReduce.addEventListener('change', applyMotion);
    else if (mqReduce.addListener) mqReduce.addListener(applyMotion);
  }

  /* ── 시간 제한이 있는 기다림 ──────────────────────────────────────── */
  function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  /** Web Animations. 끝·취소·시간 초과 중 먼저 오는 것으로 끝난다. 줄임 모드면 바로 끝. */
  function animate(el, frames, opts) {
    opts = opts || {};
    if (!el || reduced() || typeof el.animate !== 'function') return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false;
      var limit = setTimeout(end, (opts.duration || 300) + (opts.delay || 0) + 250);
      function end() { if (done) return; done = true; clearTimeout(limit); resolve(); }
      try {
        var a = el.animate(frames, opts);
        a.onfinish = end;
        a.oncancel = end;
      } catch (e) { end(); }
    });
  }

  /* ── 효과음 (WebAudio로 즉석 합성, 외부 파일 없음) ───────────────── */
  var actx = null;
  var soundOn = true;
  function audioCtx() {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    if (!actx) { try { actx = new AC(); } catch (e) { return null; } }
    if (actx.state === 'suspended') { try { actx.resume(); } catch (e) { /* 다음 터치에서 다시 시도 */ } }
    return actx;
  }
  // 아이패드: 첫 터치·키 입력 때 오디오를 깨워 둔다(소리를 켜 둔 경우만)
  function wake() {
    if (soundOn) audioCtx();
    doc.removeEventListener('pointerdown', wake, true);
    doc.removeEventListener('keydown', wake, true);
  }
  doc.addEventListener('pointerdown', wake, true);
  doc.addEventListener('keydown', wake, true);

  function note(c, freq, at, dur, vol, type) {
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(at);
    o.stop(at + dur + 0.05);
  }
  // [주파수, 시작(초), 길이(초), 크기, 파형]
  var SFX = {
    correct: [[784, 0, 0.2, 0.12], [1175, 0.09, 0.3, 0.1]],
    pair: [[659, 0, 0.16, 0.1], [880, 0.08, 0.18, 0.1], [1319, 0.16, 0.3, 0.08]],
    retry: [[523, 0, 0.12, 0.05, 'sine'], [440, 0.09, 0.18, 0.045, 'sine']],   // 다시 해 보기: 낮고 부드럽게
    tap: [[988, 0, 0.08, 0.05, 'sine'], [1319, 0.05, 0.09, 0.035, 'sine']],
    flip: [[620, 0, 0.06, 0.035, 'sine'], [820, 0.04, 0.07, 0.03, 'sine']],
    unlock: [[523, 0, 0.18, 0.09], [659, 0.1, 0.18, 0.09], [784, 0.2, 0.18, 0.09], [1047, 0.3, 0.42, 0.09]],
    done: [[523, 0, 0.22, 0.09], [784, 0.12, 0.22, 0.09], [1047, 0.24, 0.36, 0.08]]
  };
  var STAR_NOTES = [784, 988, 1175];
  function sfx(kind, step) {
    if (!soundOn) return;
    var c = audioCtx();
    if (!c) return;
    try {
      var t = c.currentTime + 0.01;
      if (kind === 'star') {
        var f = STAR_NOTES[(step || 0) % STAR_NOTES.length];
        note(c, f, t, 0.26, 0.1);
        note(c, f * 2, t + 0.03, 0.18, 0.025, 'sine');
        return;
      }
      (SFX[kind] || []).forEach(function (n) { note(c, n[0], t + n[1], n[2], n[3], n[4]); });
    } catch (e) { /* 효과음이 실패해도 학습 흐름은 계속 */ }
  }
  function setSound(on) {
    soundOn = !!on;
    if (soundOn && actx && actx.state === 'suspended') { try { actx.resume(); } catch (e) { /* noop */ } }
  }

  /* ── 몽글 친구(캐릭터) + 말풍선 ───────────────────────────────────── */
  /**
   * 'r rem' 너비로 보이는 그림의 sizes. sizes 안의 rem은 문서의 뿌리 글자 크기를 따르지 않으므로,
   * app.css의 뿌리 크기 clamp(16px, min(1.17vw, 2.06vh), 24px)를 폭 기준 px·vw로 옮겨 적는다
   * (높이 때문에 더 작아지는 화면에서는 조금 크게 잡혀 더 선명한 쪽을 고른다).
   * narrow: 좁은 화면에서 따로 쓰는 크기(예: '(max-width: 880px) 84px')
   */
  function remSizes(r, narrow) {
    return (narrow ? narrow + ', ' : '') +
      '(max-width: 1367px) ' + Math.ceil(16 * r) + 'px, (min-width: 2052px) ' + Math.ceil(24 * r) + 'px, ' +
      (1.17 * r).toFixed(2) + 'vw';
  }
  // 친구 크기별 표시 폭: mongle.css의 --buddy-size와 좁은 화면 규칙을 따른다.
  var BUDDY_SIZES = {
    lg: remSizes(10.75, '(max-width: 880px) 84px'),
    md: remSizes(8.25, '(max-width: 880px) 84px'),
    sm: remSizes(5.75, '(max-width: 640px) 72px'),
    walker: remSizes(4.625, '(max-width: 640px) 64px')
  };
  /** 그림 한 장의 표정을 바꾼다. 256·512 후보와 대체 글에 쓰는 표정 이름을 함께 바꾼다. */
  function setPose(img, id, st, alt) {
    var C = root.SWChars;
    img.setAttribute('data-state', st);
    if (img.hasAttribute('srcset')) img.srcset = C.srcset(id, st);
    img.src = C.src(id, st, 'sm');
    if (alt !== false) img.alt = C.alt(id, st);
    if (img.classList.contains('is-broken')) brokenImg(img);
  }
  var preloaded = {};
  function preloadPoses(id, sizes) {
    if (preloaded[id]) return;
    preloaded[id] = true;
    var C = root.SWChars;
    setTimeout(function () {
      ['happy', 'thinking', 'surprised'].forEach(function (st) {
        var im = new Image();
        im.decoding = 'async';
        // 화면의 그림과 같은 후보(256 또는 512)를 미리 받는다.
        if (sizes) { im.sizes = sizes; im.srcset = C.srcset(id, st); }
        im.src = C.src(id, st, 'sm');
      });
    }, 900);
  }

  /**
   * 화면 담당 친구 하나.
   * scene: SWChars.CAST의 키. opts: { size:'sm'|'md'|'lg', bubble: 외부 말풍선 요소(없으면 붙어 있는 말풍선) }
   * 반환: { el, btn, img, id, line(event, o), say(text), setState(state) }
   */
  function buddy(scene, opts) {
    opts = opts || {};
    var C = root.SWChars;
    var id = C.CAST[scene] || C.CAST.start;
    var info = C.get(id);
    var state = 'default';
    var sizes = opts.sizes || BUDDY_SIZES[opts.size || 'md'] || BUDDY_SIZES.md;
    var img = h('img', {
      class: 'buddy__img', sizes: sizes, srcset: C.srcset(id, 'default'), src: C.src(id, 'default', 'sm'),
      width: 256, height: 256, alt: C.alt(id, 'default'), decoding: 'async', draggable: 'false',
      'data-friend': id, 'data-state': 'default'
    });
    keepAlt(img);
    var btn = h('button', { type: 'button', class: 'buddy__btn', 'aria-label': info.name + '에게 말 걸기' }, img);
    var text = h('span', { class: 'bubble__text' });
    var bubble = opts.bubble || h('p', { class: 'bubble' });
    bubble.classList.add('mg-' + id);
    bubble.setAttribute('aria-live', 'polite');
    bubble.append(h('span', { class: 'bubble__name', text: info.name }), text);
    var el = h('div', { class: 'buddy mg-' + id + ' buddy--' + (opts.size || 'md'), 'data-state': state },
      opts.bubble ? null : bubble, btn);

    function setState(st) {
      if (!st || st === state) return;
      state = st;
      setPose(img, id, st);
      el.setAttribute('data-state', st);
      if (st === 'happy') animate(img, [{ transform: 'translateY(0)' }, { transform: 'translateY(-9px)' }, { transform: 'translateY(0)' }], { duration: 320, easing: 'cubic-bezier(.3,1.4,.6,1)' });
      else if (st === 'surprised') animate(img, [{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(3deg)' }, { transform: 'rotate(0)' }], { duration: 300, easing: 'ease-out' });
    }
    function say(t) {
      if (!t || text.textContent === t) return;
      text.textContent = t;
      animate(bubble, [{ transform: 'scale(.96)', opacity: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
    function line(event, o) {
      var l = C.line(scene, event, o || {});
      if (!l) return null;
      setState(l.state);
      say(l.text);
      return l;
    }
    // I1: 누르면 다음 포즈 + 짧은 소개·응원. 줄임 모드에서는 튀어 오르지 않는다.
    btn.addEventListener('click', function () {
      var next = C.nextPose(state);
      var l = C.line(scene, 'tap');
      state = next;
      setPose(img, id, next);
      el.setAttribute('data-state', next);
      if (l) say(l.text);
      sfx('tap');
      animate(btn, [
        { transform: 'translateY(0) scale(1)' },
        { transform: 'translateY(-12px) scale(1.05)', offset: 0.45 },
        { transform: 'translateY(0) scale(1)' }
      ], { duration: 340, easing: 'cubic-bezier(.3,1.3,.6,1)' });
    });
    preloadPoses(id, sizes);
    return {
      el: el, btn: btn, img: img, id: id, info: info,
      line: line, say: say, setState: setState,
      get state() { return state; }
    };
  }

  /**
   * 친구 그림만(도감·정거장·새 친구·상세). o.sizes(또는 big)가 있으면 256·512 후보(srcset)를 준다.
   * o.sizes는 실제 표시 폭에 맞춘 값(remSizes)으로 넘긴다.
   */
  function friendImg(id, state, o) {
    o = o || {};
    var C = root.SWChars;
    var st = state || 'default';
    var attrs = { class: o.cls || 'friend-img' };
    if (o.lazy) attrs.loading = 'lazy';
    if (o.sizes || o.big) { attrs.sizes = o.sizes || remSizes(15); attrs.srcset = C.srcset(id, st); }
    attrs.src = C.src(id, st, 'sm');
    attrs.width = 256;
    attrs.height = 256;
    attrs.alt = o.alt != null ? o.alt : C.alt(id, st);
    attrs.decoding = 'async';
    attrs.draggable = 'false';
    attrs['data-friend'] = id;
    attrs['data-state'] = st;
    return keepAlt(h('img', attrs));
  }
  /**
   * 그림을 못 그리는 기기(WebP 미지원 등): 그림 칸에는 짧은 이름·표정을 보이고,
   * 칸이 넉넉할 때만 행동 설명을 줄바꿈해 덧붙인다. 전체 설명은 img의 alt로 보조기기에 남는다.
   */
  function keepAlt(img) {
    img.addEventListener('error', function () { brokenImg(img); });
    img.addEventListener('load', function () {
      img.classList.remove('is-broken');
      if (img._fb) { img._fb.remove(); img._fb = null; }
    });
    return img;
  }
  function brokenImg(img, tries) {
    img.classList.add('is-broken');
    if (!img.parentNode) {
      // 그림을 화면에 붙이기 전에 실패 신호가 오면 잠시 뒤 다시 붙인다.
      tries = tries || 0;
      if (tries < 5) setTimeout(function () { if (img.classList.contains('is-broken')) brokenImg(img, tries + 1); }, 60);
      return;
    }
    var fb = img._fb;
    if (!fb || fb.parentNode !== img.parentNode) {
      if (fb) fb.remove();
      fb = h('span', { 'aria-hidden': 'true' });
      img._fb = fb;
      img.parentNode.insertBefore(fb, img.nextSibling);
    }
    // 같은 크기 규칙을 받도록 그림의 class를 이어받는다.
    fb.className = 'img-fallback ' + img.className.replace(/\bis-broken\b/g, '').trim();
    fill(fb);
    var C = root.SWChars;
    var f = C && C.get(img.getAttribute('data-friend'));
    if (!f || !img.alt) return;   // 장식·숨은 친구 그림은 빈 칸만 둔다
    var st = f.states[img.getAttribute('data-state')] || f.states['default'];
    // 글자는 CSS(attr)로 그린다: 버튼 안에 있어도 보이는 글자가 버튼 이름(aria-label)과 어긋나지 않게(WCAG 2.5.3).
    fb.append(h('span', { class: 'img-fallback__name', 'data-t': f.name }), h('span', { class: 'img-fallback__state', 'data-t': st.label }));
    if (fb.getBoundingClientRect().width >= 120) fb.append(h('span', { class: 'img-fallback__act', 'data-t': st.action }));
  }

  /* ── 입자 (I3) ───────────────────────────────────────────────────── */
  var fxLayer = null;
  function layer() {
    if (!fxLayer || !fxLayer.isConnected) {
      fxLayer = h('div', { class: 'fx-layer', 'aria-hidden': 'true' });
      doc.body.appendChild(fxLayer);
    }
    return fxLayer;
  }
  function clearFx() { if (fxLayer) fill(fxLayer); }

  var SPARK_COLORS = ['#7bbf7a', '#a6d49b', '#fc7359', '#ffd36e', '#84d4cf', '#c6afe8', '#f2b11c'];
  /** 잎·별 입자 14개가 0.56초 동안 퍼진다. 줄임 모드에서는 아무것도 하지 않는다. */
  function burst(target, o) {
    o = o || {};
    if (reduced() || !target || !target.getBoundingClientRect) return;
    var r = target.getBoundingClientRect();
    var cx = r.left + r.width / 2;
    var cy = r.top + r.height / 2;
    var n = o.count || 14;
    var box = layer();
    for (var i = 0; i < n; i++) {
      var star = i % 3 === 0;
      var p = h('span', { class: 'spark ' + (star ? 'spark--star' : 'spark--leaf') });
      p.style.left = cx + 'px';
      p.style.top = cy + 'px';
      if (!star) p.style.background = SPARK_COLORS[i % SPARK_COLORS.length];
      box.appendChild(p);
      var ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.6;
      var dist = (o.spread || 70) + Math.random() * 50;
      var dx = Math.cos(ang) * dist;
      var dy = Math.sin(ang) * dist - 18;
      var rot = Math.random() * 260 - 130;
      (function (el) {
        var gone = setTimeout(function () { el.remove(); }, 900);
        animate(el, [
          { transform: 'translate(-50%,-50%) scale(.3) rotate(0deg)', opacity: 1 },
          { transform: 'translate(calc(-50% + ' + (dx * 0.8).toFixed(1) + 'px), calc(-50% + ' + (dy * 0.8).toFixed(1) + 'px)) scale(1) rotate(' + (rot * 0.7).toFixed(0) + 'deg)', opacity: 1, offset: 0.6 },
          { transform: 'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' + (dy + 26).toFixed(1) + 'px)) scale(.7) rotate(' + rot.toFixed(0) + 'deg)', opacity: 0 }
        ], { duration: 560, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).then(function () {
          clearTimeout(gone);
          el.remove();
        });
      })(p);
    }
  }

  /** 짧은 튀어 오름(배지·별 등). 줄임 모드면 그대로 둔다. */
  function pop(el, ms) {
    return animate(el, [
      { transform: 'scale(.6)', opacity: 0 },
      { transform: 'scale(1.12)', opacity: 1, offset: 0.6 },
      { transform: 'scale(1)', opacity: 1 }
    ], { duration: ms || 300, easing: 'cubic-bezier(.3,1.4,.6,1)' });
  }

  /* ── 화면 전환 (I9) ──────────────────────────────────────────────── */
  function enter(el) {
    if (!el || reduced()) return;
    el.classList.add('is-entering');
    var limit = setTimeout(done, 450);
    function done() {
      clearTimeout(limit);
      el.classList.remove('is-entering');
      el.removeEventListener('animationend', onEnd);
    }
    function onEnd(e) { if (e.target === el) done(); }
    el.addEventListener('animationend', onEnd);
  }

  /* ── 포인터 시차 (I10) — 마우스 기기에서 숲 배경층이 몇 px 따라 움직임 ── */
  var mqFine = root.matchMedia ? root.matchMedia('(hover: hover) and (pointer: fine)') : null;
  var px = { want: false, on: false, raf: 0, x: 0, y: 0, layers: [] };
  function pxMove(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    px.x = e.clientX / root.innerWidth - 0.5;
    px.y = e.clientY / root.innerHeight - 0.5;
    if (!px.raf) px.raf = root.requestAnimationFrame(pxApply);
  }
  function pxApply() {
    px.raf = 0;
    if (!px.on) return;   // 줄임 모드로 바뀐 뒤 남은 프레임은 아무것도 옮기지 않는다
    px.layers.forEach(function (l) {
      var d = Number(l.getAttribute('data-depth')) || 0;
      l.style.transform = 'translate3d(' + (-px.x * d).toFixed(1) + 'px,' + (-px.y * d * 0.35).toFixed(1) + 'px,0)';
    });
  }
  function pxSync() {
    var on = px.want && !reduced() && !!(mqFine && mqFine.matches);
    px.layers = [].slice.call(doc.querySelectorAll('[data-depth]'));
    if (on === px.on) return;
    px.on = on;
    if (on) root.addEventListener('pointermove', pxMove, { passive: true });
    else {
      root.removeEventListener('pointermove', pxMove);
      if (px.raf) { root.cancelAnimationFrame(px.raf); px.raf = 0; }
      px.layers.forEach(function (l) { l.style.transform = ''; });
    }
  }
  function parallax(want) { px.want = !!want; pxSync(); }
  onMotion(pxSync);

  /* ── 숲길 지도 (I2) ─────────────────────────────────────────────── */
  function smoothPath(p) {
    if (!p.length) return '';
    var f = function (n) { return n.toFixed(1); };
    var d = 'M' + f(p[0].x) + ' ' + f(p[0].y);
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      d += ' C' + [p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6,
        p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y].map(f).join(' ');
    }
    return d;
  }

  /**
   * 정거장 점들을 잇는 숲길을 그리고, 걷는 친구(walker)를 정거장 위에 세운다.
   * opts: { field, svg, walker, spots: () => 요소 배열(길 순서), start: 처음 서 있을 점 }
   */
  function trailMap(opts) {
    var field = opts.field, svg = opts.svg, walker = opts.walker;
    var at = opts.start;
    var moving = false;
    var paths = [].slice.call(svg.querySelectorAll('path'));
    function center(el) {
      var m = field.getBoundingClientRect(), r = el.getBoundingClientRect();
      return { x: r.left - m.left + r.width / 2, y: r.top - m.top + r.height / 2 };
    }
    // 걷는 친구는 정거장 점 바로 위에 선다(점의 번호·글자를 가리지 않게).
    function spotFoot(el) {
      var c = center(el);
      var top = c.y - el.getBoundingClientRect().height / 2;
      return { x: c.x - walker.offsetWidth / 2, y: top - walker.offsetHeight + 8 };
    }
    function place(el) {
      if (!el) return;
      var p = spotFoot(el);
      walker.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
      walker.style.visibility = 'visible';
    }
    function draw() {
      if (!field.isConnected) return;
      var w = field.clientWidth, hh = field.clientHeight;
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + hh);
      svg.setAttribute('width', w);
      svg.setAttribute('height', hh);
      var d = smoothPath(opts.spots().map(center));
      paths.forEach(function (p) { p.setAttribute('d', d); });
      if (!moving) place(at);
    }
    /** 정거장으로 걸어감. 줄임 모드면 바로 서 있는 자리만 바꾼다. 최대 0.7초 뒤엔 반드시 끝. */
    function moveTo(el) {
      at = el;
      if (reduced()) { place(el); return Promise.resolve(); }
      moving = true;
      walker.classList.add('is-walking');
      place(el);
      var img = walker.querySelector('img');
      animate(img, [
        { transform: 'translateY(0)' }, { transform: 'translateY(-8px)', offset: 0.25 },
        { transform: 'translateY(0)', offset: 0.5 }, { transform: 'translateY(-8px)', offset: 0.75 },
        { transform: 'translateY(0)' }
      ], { duration: 440, easing: 'ease-in-out' });
      return new Promise(function (resolve) {
        var limit = setTimeout(end, 700);
        function end() {
          clearTimeout(limit);
          walker.removeEventListener('transitionend', onEnd);
          walker.classList.remove('is-walking');
          moving = false;
          resolve();
        }
        function onEnd(e) { if (e.target === walker && e.propertyName === 'transform') end(); }
        walker.addEventListener('transitionend', onEnd);
      });
    }
    var ro = null;
    if (root.ResizeObserver) { ro = new root.ResizeObserver(function () { draw(); }); ro.observe(field); }
    else root.addEventListener('resize', draw);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(draw);
    root.requestAnimationFrame(draw);
    return {
      draw: draw, moveTo: moveTo,
      destroy: function () { if (ro) ro.disconnect(); else root.removeEventListener('resize', draw); }
    };
  }

  /* ── 발자국 진행 막대 (I11) ──────────────────────────────────────── */
  /**
   * total개의 발자국. set(done, current, text): done개를 채우고 current 번째를 표시.
   * 화면 읽기 프로그램에는 progressbar로 알린다.
   */
  function footprints(total, label) {
    var steps = [];
    for (var i = 0; i < total; i++) steps.push(h('span', { class: 'trail__step', svg: ICON.paw }));
    var count = h('span', { class: 'trail__count', 'aria-hidden': 'true' });
    var el = h('div', {
      class: 'trail', role: 'progressbar', 'aria-label': label || '진행',
      'aria-valuemin': 0, 'aria-valuemax': total
    }, h('span', { class: 'trail__steps' }, steps), count);
    var filled = -1;   // 처음 그릴 때는 튀지 않고, 그 뒤 새로 채운 발자국만 튀어 오른다
    function set(done, current, text, countText) {
      steps.forEach(function (s, k) {
        s.classList.toggle('is-done', k < done);
        s.classList.toggle('is-current', k === current && k >= done);
      });
      if (filled >= 0 && done > filled && steps[done - 1]) pop(steps[done - 1], 260);
      filled = done;
      el.setAttribute('aria-valuenow', Math.min(total, done));   // 실제로 끝낸 수(보이는 글자는 countText)
      if (text) el.setAttribute('aria-valuetext', text);
      count.textContent = countText || '';
    }
    return { el: el, set: set };
  }

  /* ── 별 세기 (I12) ───────────────────────────────────────────────── */
  /** stars: 별 요소 배열. 앞에서부터 n개를 하나씩 켠다. 줄임 모드면 한 번에. */
  function countStars(stars, n, onStep) {
    if (reduced()) {
      stars.forEach(function (s, k) { s.classList.toggle('is-on', k < n); });
      if (onStep) onStep(n);
      return Promise.resolve();
    }
    return new Promise(function (resolve) {
      var k = 0;
      function next() {
        if (k >= n || !stars[k] || !stars[k].isConnected) { resolve(); return; }
        var s = stars[k];
        s.classList.add('is-on');
        sfx('star', k);
        pop(s, 320);
        k++;
        if (onStep) onStep(k);
        setTimeout(next, 380);
      }
      setTimeout(next, 260);
    });
  }

  /* ── 끌어다 놓기 (I6) — 누르기가 기본, 끌기는 추가 방법 ───────────── */
  // 끌기나 칩 밖에서 놓기가 끝난 그 포인터의 뒤따르는 합성 클릭 하나만 거른다.
  // 같은 칩을 새로 누르면(pointerdown) 바로 풀리고, 키보드(클릭 detail 0)는 app.js에서 언제나 받는다.
  var swallowEl = null, swallowTimer = 0;
  function swallowClick(el) {
    swallowEl = el;
    clearTimeout(swallowTimer);
    // 브라우저가 합성 클릭을 보내지 않는 경우를 대비해 잠시 뒤 스스로 풀린다.
    swallowTimer = setTimeout(function () { if (swallowEl === el) swallowEl = null; }, 600);
  }
  function releaseSwallow(el) {
    if (swallowEl !== el) return;
    swallowEl = null;
    clearTimeout(swallowTimer);
  }
  /** 이 클릭이 방금 끝난 끌기(또는 바깥에서 놓기)의 합성 클릭이면 true. 한 번 거르면 풀린다. */
  function justDragged(el) {
    if (swallowEl !== el) return false;
    releaseSwallow(el);
    return true;
  }
  function within(r, x, y) { return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }

  /**
   * chip을 target으로 끌어 놓으면 opts.onDrop()을 부른다. onDrop이 true면 맞게 놓인 것.
   * opts: { target, onDrop, enabled: () => bool }
   */
  function draggable(chip, opts) {
    var start = null, ghost = null, over = false, origin = null;
    function hit(x, y) {
      var r = opts.target.getBoundingClientRect();
      var pad = 24;
      return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    }
    function begin() {
      origin = chip.getBoundingClientRect();
      ghost = chip.cloneNode(true);
      ghost.removeAttribute('id');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.setAttribute('tabindex', '-1');
      ghost.classList.add('chip--ghost');
      ghost.style.left = origin.left + 'px';
      ghost.style.top = origin.top + 'px';
      ghost.style.width = origin.width + 'px';
      ghost.style.height = origin.height + 'px';
      layer().appendChild(ghost);
      chip.classList.add('is-lifted');
    }
    function cleanup() {
      chip.classList.remove('is-lifted');
      opts.target.classList.remove('is-over');
      start = null;
      over = false;
    }
    function dropGhost(back) {
      var g = ghost;
      ghost = null;
      if (!g) return;
      if (!back || reduced()) { g.remove(); return; }
      // 유령 카드는 원래 자리(left/top)에 있고 transform으로만 옮겨졌으므로 0으로 되돌리면 제자리.
      var gone = setTimeout(function () { g.remove(); }, 500);
      animate(g, [
        { transform: g.style.transform || 'none' },
        { transform: 'translate(0px,0px) rotate(0deg)' }
      ], { duration: 220, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'forwards' }).then(function () {
        clearTimeout(gone);
        g.remove();
      });
    }
    chip.addEventListener('pointerdown', function (e) {
      releaseSwallow(chip);   // 새 누르기는 앞선 끌기와 상관없이 바로 받는다
      if ((e.pointerType === 'mouse' && e.button !== 0) || (opts.enabled && !opts.enabled())) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      // 누르는 순간부터 포인터를 잡아, 칩 밖에서 놓아도 놓은 사실을 받는다.
      try { chip.setPointerCapture(e.pointerId); } catch (err) { /* 잡지 못해도 칩 위 이벤트로 동작 */ }
    });
    chip.addEventListener('pointermove', function (e) {
      if (!start || e.pointerId !== start.id) return;
      // 버튼을 이미 놓았는데 놓기 신호를 놓친 경우: 정리만 하고 채점하지 않는다.
      if (e.pointerType === 'mouse' && e.buttons === 0) { finish(e, true); return; }
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!ghost) {
        if (Math.abs(dx) + Math.abs(dy) < 10) return;
        begin();
      }
      e.preventDefault();
      ghost.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(-3deg)';
      over = hit(e.clientX, e.clientY);
      opts.target.classList.toggle('is-over', over);
    });
    function finish(e, canceled) {
      if (!start || (e && e.pointerId !== start.id)) return;
      var dragging = !!ghost;
      // 실제로 놓은 좌표로만 판정한다(취소·잡기 상실은 정리만).
      var released = !canceled && e && e.type === 'pointerup';
      var dropOk = released && hit(e.clientX, e.clientY);
      var inside = released && within(chip.getBoundingClientRect(), e.clientX, e.clientY);
      cleanup();
      if (!dragging) {
        // 조금 움직여 칩과 빈칸 밖에서 놓았으면 누르기를 그만둔 것: 포인터 잡기로 칩에 오는 클릭을 버린다.
        if (released && !inside && !dropOk) swallowClick(chip);
        return;
      }
      swallowClick(chip);
      var ok = dropOk ? opts.onDrop() === true : false;
      dropGhost(!ok);
    }
    chip.addEventListener('pointerup', function (e) { finish(e, false); });
    chip.addEventListener('pointercancel', function (e) { finish(e, true); });
    chip.addEventListener('lostpointercapture', function (e) { finish(e, true); });
  }

  /* ── 격자 안 화살표 키 이동 (짝 맞추기) ─────────────────────────── */
  function gridKeys(container, selector) {
    container.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k !== 'ArrowRight' && k !== 'ArrowLeft' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
      var items = [].slice.call(container.querySelectorAll(selector));
      var i = items.indexOf(doc.activeElement);
      if (i < 0) return;
      var cols = root.getComputedStyle(container).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
      var step = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : k === 'ArrowDown' ? cols : -cols;
      var j = i + step;
      if (j < 0 || j >= items.length) return;
      e.preventDefault();
      items[j].focus();
    });
  }

  root.SWUI = {
    h: h, fill: fill, en: en, icon: icon, ICON: ICON,
    reduced: reduced, setReduce: setReduce, onMotion: onMotion,
    wait: wait, animate: animate, pop: pop,
    sfx: sfx, setSound: setSound,
    buddy: buddy, friendImg: friendImg, remSizes: remSizes, setPose: setPose,
    burst: burst, clearFx: clearFx,
    enter: enter, parallax: parallax,
    trailMap: trailMap, footprints: footprints, countStars: countStars,
    draggable: draggable, justDragged: justDragged, gridKeys: gridKeys
  };
  applyMotion();
})(typeof self !== 'undefined' ? self : this);
