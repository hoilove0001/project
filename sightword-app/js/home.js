/* ==========================================================================
   home.js — 홈 화면(home.html) 계산: 오늘의 단어, 단어 벽 거르기, 예문 강조.
   화면 조작은 home-page.js가 맡는다. 전역: window.SWHome
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SWHome = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY_MS = 86400000;
  const TILE_COLORS = ['green', 'pink', 'blue', 'purple', 'red', 'orange'];

  function usable(entries) {
    return (Array.isArray(entries) ? entries : []).filter(e => e && typeof e.word === 'string' && e.word.trim());
  }

  /** 기기 날짜(현지 자정 기준)마다 1씩 오르는 번호. 잘못된 날짜는 0 */
  function dayNumber(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return 0;
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
  }

  /** 오늘의 단어: 예문이 있는 단어 중에서 날짜마다 순서대로 하나. 없으면 null */
  function wordOfDay(entries, date) {
    const all = usable(entries);
    const withSentence = all.filter(e => e.sentence);
    const pool = withSentence.length ? withSentence : all;
    if (!pool.length) return null;
    return pool[dayNumber(date) % pool.length];
  }

  /** 단어 벽 거르기. 찾는 말로 시작하는 단어를 먼저, 가운데에 든 단어를 뒤에. level: 'all' 또는 1·2·3 */
  function filterWords(entries, query, level) {
    const q = String(query == null ? '' : query).trim().toLowerCase();
    const lv = level === 'all' || level == null || level === '' ? null : Number(level);
    const inLevel = usable(entries).filter(e => lv === null || e.level === lv);
    if (!q) return inLevel;
    const starts = [];
    const contains = [];
    for (const e of inLevel) {
      const w = e.word.toLowerCase();
      if (w.indexOf(q) === 0) starts.push(e);
      else if (w.indexOf(q) > 0) contains.push(e);
    }
    return starts.concat(contains);
  }

  /** 지금 번호(current)를 빼고 고르는 다음 번호. 고를 게 없으면 -1 */
  function nextIndex(length, current, rng) {
    if (!(length > 0)) return -1;
    if (length === 1) return 0;
    const random = typeof rng === 'function' ? rng : Math.random;
    const roll = Math.min(Math.max(Number(random()) || 0, 0), 0.999999);
    if (!(current >= 0 && current < length)) return Math.floor(roll * length);
    let i = Math.floor(roll * (length - 1));
    if (i >= current) i += 1;
    return i;
  }

  /** 예문을 [보통 글자, 단어] 조각으로 나눈다. matches: SWData.findWord 결과 */
  function splitSentence(sentence, matches) {
    const text = String(sentence == null ? '' : sentence);
    const parts = [];
    let at = 0;
    for (const m of Array.isArray(matches) ? matches : []) {
      if (!m || m.start < at || m.end > text.length || m.end <= m.start) continue;
      if (m.start > at) parts.push({ text: text.slice(at, m.start), hit: false });
      parts.push({ text: text.slice(m.start, m.end), hit: true });
      at = m.end;
    }
    if (at < text.length) parts.push({ text: text.slice(at), hit: false });
    return parts;
  }

  function tileColor(index) {
    const n = TILE_COLORS.length;
    const i = Number.isInteger(index) ? index : 0;
    return TILE_COLORS[((i % n) + n) % n];
  }

  function countLabel(shown, total) {
    return shown === total ? '단어 ' + total + '개' : '단어 ' + total + '개 중 ' + shown + '개';
  }

  return { TILE_COLORS, dayNumber, wordOfDay, filterWords, nextIndex, splitSentence, tileColor, countLabel };
});
