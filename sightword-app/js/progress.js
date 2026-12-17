(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SWProgress = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KEY = 'mongle-wordforest-v1';
  const VERSION = 1;
  const STARTING_FRIENDS = [
    'solbami', 'dalpong', 'borong', 'mulbit', 'noari', 'jeomsol', 'songul', 'sonamu'
  ];
  const UNLOCKS = new Map([
    ['saebyeok', 3], ['doram', 6], ['podong', 10], ['huchu', 15],
    ['dusil', 21], ['dubak', 28], ['padorong', 36], ['badami', 45]
  ]);
  const HIDDEN_FRIENDS = Array.from(UNLOCKS.keys());
  const ACTIVITIES = ['flash', 'listen', 'match', 'context'];
  const LEVELS = [1, 2];
  const SETTINGS = ['sound', 'reduceMotion'];
  const MAX_SAVE_ATTEMPTS = 3;
  const PAGE_WRITERS = 32;
  const PAGE_ACTIONS = 256;
  const WRITER = /^[\u4000-\ubfff]{4}$/;

  // 저장 원칙
  // · 공개 진행은 v1 그대로다. storage 알림을 받는 환경에서만 같은 키에 sync를 덧붙인다.
  // · 같은 세대에서는 탭별 누계의 최댓값을 합산한다. 별을 다시 더하는 방식은 쓰지 않는다.
  // · 초기화에는 교사가 본 순번을 남긴다. 바로 전 세대의 그 뒤 동작만 한 번 옮긴다.

  // 같은 객체를 공유하는 store끼리 저장소 호출이 겹친 동안만 쓰기 순서를 추적한다.
  // 독립적인 브라우저 탭은 이 메모리를 공유하지 않으므로 update에서 저장값을 재확인한다.
  const activeCalls = new WeakMap();

  // 다른 문서의 쓰기는 마지막 읽기와 setItem 사이에도 끼어든다.
  // 한 번 받은 알림도 뒤늦은 덮어쓰기의 증거가 될 수 있어 구독을 유지한다.
  const watchTabs = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  const subscribers = new WeakMap();
  if (watchTabs) {
    window.addEventListener('storage', event => {
      if (event.key !== KEY && event.key !== null) return;
      const receive = subscribers.get(event.storageArea);
      if (receive) receive(event);
    });
  }

  function unlockOrder() {
    return HIDDEN_FRIENDS.slice();
  }

  function thresholdFor(id) {
    if (STARTING_FRIENDS.includes(id)) return 0;
    return UNLOCKS.has(id) ? UNLOCKS.get(id) : null;
  }

  function defaultState() {
    return {
      version: VERSION, stars: 0, rounds: 0, best: {},
      met: STARTING_FRIENDS.slice(), unlocked: [], fresh: [],
      settings: { sound: true, reduceMotion: false }
    };
  }

  function isCount(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function isScore(value) {
    return Number.isInteger(value) && value >= 1 && value <= 3;
  }

  function bestKey(level, activity) {
    return 'L' + level + ':' + activity;
  }

  function eligibleFriends(stars) {
    return HIDDEN_FRIENDS.filter(id => thresholdFor(id) <= stars);
  }

  // 탭마다 임시 번호 60비트를 뽑아 JSON에서 이스케이프할 필요 없는 네 글자로 둔다.
  // 기기나 사람을 식별하지 않으며 점수와 친구 순서에도 쓰지 않는다.
  function writerId() {
    const words = new Uint16Array(4);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(words);
    } else {
      for (let i = 0; i < words.length; i++) words[i] = Math.random() * 65536;
    }
    return Array.from(words, n => String.fromCharCode(0x4000 + (n & 0x7fff))).join('');
  }

  // 복제 탭에는 원본의 sessionStorage도 복사된다. 종료하는 문서만 새로고침에
  // 번호를 넘기고, 살아 있거나 뒤로 가기 캐시에 남은 문서의 번호는 받지 않는다.
  function claimWriter(storage) {
    try {
      const session = window.sessionStorage;
      if (!session || session === storage) return undefined;
      const saved = session.getItem(KEY);
      const timing = window.performance;
      const entry = timing && timing.getEntriesByType && timing.getEntriesByType('navigation')[0];
      const reload = entry ? entry.type === 'reload' : timing && timing.navigation && timing.navigation.type === 1;
      const id = reload && saved && saved[0] === '+' && WRITER.test(saved.slice(1)) ? saved.slice(1) : writerId();
      session.setItem(KEY, id);
      window.addEventListener('pagehide', event => {
        try {
          if (!event.persisted && session.getItem(KEY) === id) session.setItem(KEY, '+' + id);
        } catch (error) {
          // 다음 문서에서 새 번호를 쓴다.
        }
      });
      return id;
    } catch (error) {
      return writerId();
    }
  }

  function newSync(generation) {
    return { generation, page: 0, counts: {}, previous: {}, seen: 0, changes: { sound: 0, reduceMotion: 0 } };
  }

  // 예전 합계는 어느 탭에서 열어도 같은 한 항목이다.
  function legacySync(state) {
    const sync = newSync(0);
    if (state.rounds || state.stars) sync.counts.base = [state.rounds, state.stars, 0];
    return sync;
  }

  // v1 공개 필드와 별도로 탭당 [판, 별, 동작 수]만 저장한다. 하루 여러 번 새로
  // 열어도 작게 유지하도록 보통은 각 수를 한 자리로, 큰 값은 JSON 배열로 적는다.
  function pack(counts) {
    let packed = '';
    for (const id of Object.keys(counts)) {
      const values = counts[id];
      packed += id + (values.every(n => n < 36) ? values.map(n => n.toString(36)).join('') : JSON.stringify(values));
    }
    return packed;
  }

  function ordered(values) {
    const result = {};
    for (const key of Object.keys(values).sort()) result[key] = values[key];
    return result;
  }

  function encode(state, stamp, action) {
    if (!state.sync) return JSON.stringify(state);
    const data = state.sync;
    const sync = { generation: data.generation, page: data.page, counts: pack(data.counts), changes: data.changes };
    if (data.page) sync.previous = pack(data.previous);
    if (data.closed) sync.closed = data.closed;
    if (data.seen) sync.seen = data.seen;
    if (data.reset) sync.reset = data.reset;
    if (data.prior) sync.prior = data.prior;
    if (data.late) sync.late = { best: ordered(data.late.best), entries: ordered(data.late.entries) };
    // 같은 내용의 복구 쓰기도 다른 저장이다. 연결할 때는 값 대신 저장 번호를 쓴다.
    if (stamp) sync.stamp = stamp;
    if (action) sync.action = action;
    const best = data.late ? ordered(state.best) : state.best;
    return JSON.stringify(Object.assign({}, state, { best, sync }));
  }

  function unpack(packed, counts) {
    if (typeof packed !== 'string') return false;
    const entry = /(base|[\u4000-\ubfff]{4})([0-9a-z]{3}|\[\d+,\d+,\d+\])/y;
    while (entry.lastIndex < packed.length) {
      const match = entry.exec(packed);
      if (!match || counts[match[1]]) return false;
      const values = match[2][0] === '[' ?
        match[2].slice(1, -1).split(',').map(Number) : Array.from(match[2], c => parseInt(c, 36));
      if (!values.every(isCount)) return false;
      counts[match[1]] = values;
    }
    return true;
  }

  function addCounts(sum, counts) {
    for (const values of Object.values(counts)) {
      sum[0] = Math.min(Number.MAX_SAFE_INTEGER, sum[0] + values[0]);
      sum[1] = Math.min(Number.MAX_SAFE_INTEGER, sum[1] + values[1]);
    }
    return sum;
  }

  // 완료한 묶음에는 새 동작을 쓰지 않는다. 직전 묶음까지는 탭별로 보관해
  // 경계에서 겹친 쓰기를 병합하고, 그 이전은 합계 하나로 닫는다.
  function rotate(sync) {
    if (sync.late) {
      for (const [id, entry] of Object.entries(sync.late.entries)) {
        if (!sync.previous[id]) continue;
        const { key, value } = entry;
        sync.late.best[key] = Math.max(sync.late.best[key] || 0, value);
        delete sync.late.entries[id];
      }
      if (!Object.keys(sync.late.entries).length) delete sync.late;
    }
    if (sync.page) sync.closed = sequences(sync.previous);
    const base = addCounts(sync.counts.base || [0, 0, 0], sync.previous);
    delete sync.counts.base;
    sync.previous = sync.counts;
    sync.counts = { base };
    sync.page++;
  }

  function sequences(counts) {
    const result = {};
    for (const id of Object.keys(counts).sort()) {
      if (id !== 'base') result[id] = counts[id][2];
    }
    return result;
  }

  function confirmation(sync) {
    return { page: sync.page, counts: sequences(sync.counts), previous: sequences(sync.previous) };
  }

  function validSequences(values) {
    return values && typeof values === 'object' && !Array.isArray(values) &&
      Object.keys(values).every(id => WRITER.test(id) && isCount(values[id]));
  }

  function readCut(cut) {
    if (cut && isCount(cut.page) && validSequences(cut.counts) && validSequences(cut.previous)) {
      return { page: cut.page, counts: cut.counts, previous: cut.previous };
    }
  }

  function readAction(saved, best) {
    if (!saved) return null;
    const { owner, generation, page, number, key, value } = saved;
    if (typeof owner !== 'string' || !WRITER.test(owner) || !isCount(generation) ||
        !isCount(page) || !isCount(number) || !number || typeof key !== 'string') return null;
    const action = { owner, generation, page, number, key, value };
    if (SETTINGS.includes(key) && typeof value === 'boolean' && isCount(saved.revision)) {
      action.revision = saved.revision;
    } else if (UNLOCKS.has(key) ? value !== true : !isScore(value) || !isScore(best[key]) || best[key] < value) {
      return null;
    }
    return action;
  }

  function readLate(saved, sync, best) {
    if (!saved || !saved.entries || !saved.best || !Object.keys(saved.entries).length) return;
    const entries = {};
    const regular = {};
    for (const key of Object.keys(best)) {
      if (isScore(saved.best[key]) && saved.best[key] <= best[key]) regular[key] = saved.best[key];
    }
    const combined = Object.assign({}, regular);
    for (const id of Object.keys(saved.entries)) {
      const counts = sync.counts[id] || sync.previous[id];
      const entry = readAction(saved.entries[id], best);
      if (!WRITER.test(id) || !counts || !entry || !isScore(entry.value) ||
          counts[0] !== 1 || counts[1] !== entry.value || counts[2] !== 1) return;
      entries[id] = entry;
      combined[entry.key] = Math.max(combined[entry.key] || 0, entry.value);
    }
    if (Object.keys(best).every(key => combined[key] === best[key])) sync.late = { best: regular, entries };
  }

  function readSync(state, saved) {
    if (!isCount(saved.generation) || !saved.changes ||
        !SETTINGS.every(key => isCount(saved.changes[key]))) return legacySync(state);
    const sync = newSync(saved.generation);
    if (saved.page !== undefined) sync.page = saved.page;
    if (!isCount(sync.page) || !unpack(saved.counts, sync.counts) ||
        (sync.page && (!unpack(saved.previous, sync.previous) || sync.previous.base))) return legacySync(state);
    if (sync.page >= 2 && validSequences(saved.closed)) sync.closed = saved.closed;
    if (isCount(saved.seen) && saved.seen < (1 << UNLOCKS.size)) sync.seen = saved.seen;
    for (const key of SETTINGS) sync.changes[key] = saved.changes[key];
    if (sync.generation) sync.reset = readCut(saved.reset);
    if (sync.generation >= 2) sync.prior = readCut(saved.prior);
    if (typeof saved.stamp === 'string' && WRITER.test(saved.stamp)) sync.stamp = saved.stamp;
    const action = readAction(saved.action, state.best);
    if (action && action.generation === sync.generation && action.page === sync.page &&
        sync.counts[action.owner] && sync.counts[action.owner][2] === action.number) sync.action = action;
    readLate(saved.late, sync, state.best);
    // 잘못된 내부 자료는 버리고 검증을 마친 공개 합계부터 이어 간다.
    const sum = addCounts(addCounts([0, 0], sync.counts), sync.previous);
    return sum[0] === state.rounds && sum[1] === state.stars ? sync : legacySync(state);
  }

  // 각 탭의 누계에서 아직 없는 부분만 더한다. 같은 알림을 여러 번 받아도
  // 누계·최고 기록·확인한 친구·설정별 변경 횟수의 최댓값은 변하지 않는다.
  function mergeCounts(current, counts, incoming, skipBase) {
    for (const id of Object.keys(incoming)) {
      if (skipBase && id === 'base') continue;
      const prev = counts[id] || [0, 0, 0];
      const next = incoming[id];
      if (next[0] <= prev[0] && next[1] <= prev[1] && next[2] <= prev[2]) continue;
      const rounds = Math.max(prev[0], next[0]);
      const stars = Math.max(prev[1], next[1]);
      current.rounds = Math.min(Number.MAX_SAFE_INTEGER, current.rounds + (rounds - prev[0]));
      current.stars = Math.min(Number.MAX_SAFE_INTEGER, current.stars + (stars - prev[1]));
      counts[id] = [rounds, stars, Math.max(prev[2], next[2])];
    }
  }

  // 두 교사가 같은 세대에서 각각 확인했다면 어느 쪽이든 확인한 순번까지
  // 지운다. 작은 기준에서 이미 복구한 내용은 새 기준으로 다시 판단한다.
  function joinConfirmations(left, right) {
    const page = Math.max(left.page, right.page);
    function join(at) {
      const result = {};
      for (const cut of [left, right]) {
        const seq = at === cut.page ? cut.counts : at === cut.page - 1 ? cut.previous : {};
        for (const id of Object.keys(seq)) result[id] = Math.max(result[id] || 0, seq[id]);
      }
      return ordered(result);
    }
    return { page, counts: join(page), previous: join(page - 1) };
  }

  function sameCut(a, b) {
    return a === b || JSON.stringify(a) === JSON.stringify(b);
  }

  function confirmedNumber(cut, page, id) {
    if (!cut || page > cut.page) return 0;
    if (page < cut.page - 1) return Number.MAX_SAFE_INTEGER;
    return (page === cut.page ? cut.counts : cut.previous)[id] || 0;
  }

  function mergeBest(best, incoming) {
    for (const key of Object.keys(incoming)) best[key] = Math.max(best[key] || 0, incoming[key]);
  }

  // 앞선 초기화가 다른 탭의 쓰기에 덮이면, 그 탭에서 낮은 세대 번호로
  // 새 판을 확인해 지울 수 있다. 그 확인도 존중하고 당시의 최고 기록만 뺀다.
  function honorPrior(state, prior) {
    const sync = state.sync;
    if (prior && !sameCut(sync.prior, prior)) {
      sync.prior = sync.prior ? joinConfirmations(sync.prior, prior) : prior;
    }
    if (!sync.late) return state;
    const { entries, best } = sync.late;
    state.best = Object.assign({}, best);
    for (const [id, entry] of Object.entries(entries)) {
      const { owner, generation, page, number, key, value: score } = entry;
      if (generation + 2 === sync.generation && number <= confirmedNumber(sync.prior, page, owner)) {
        state.rounds--;
        state.stars -= score;
        delete sync.counts[id];
        delete sync.previous[id];
        delete entries[id];
      } else {
        state.best[key] = Math.max(state.best[key] || 0, score);
      }
    }
    if (!Object.keys(entries).length) delete sync.late;
    state.unlocked = state.unlocked.filter(id => thresholdFor(id) <= state.stars);
    state.fresh = state.fresh.filter(id => state.unlocked.includes(id));
    state.met = STARTING_FRIENDS.concat(state.unlocked);
    return state;
  }

  function seenBit(id) {
    return 1 << HIDDEN_FRIENDS.indexOf(id);
  }

  function merge(current, other) {
    if (!current.sync || !other.sync) return current;
    if (current.sync.generation !== other.sync.generation) {
      if (current.sync.generation < other.sync.generation) return merge(other, current);
      return current.sync.generation === other.sync.generation + 1 ? honorPrior(current, other.sync.reset) : current;
    }
    const left = current.sync.reset;
    const right = other.sync.reset;
    if (left && right && !sameCut(left, right)) {
      const cut = joinConfirmations(left, right);
      if (sameCut(cut, left)) return honorPrior(current, other.sync.prior);
      if (sameCut(cut, right)) return honorPrior(other, current.sync.prior);
      const empty = defaultState();
      empty.sync = newSync(current.sync.generation);
      empty.sync.reset = cut;
      return empty;
    }
    if (current.sync.page < other.sync.page) return merge(other, current);
    if (current.sync.page > other.sync.page + 1) return current;
    const previousMax = Math.max(current.stars, other.stars);
    if (current.sync.page > other.sync.page) {
      mergeCounts(current, current.sync.previous, other.sync.counts, true);
    } else {
      mergeCounts(current, current.sync.counts, other.sync.counts);
      mergeCounts(current, current.sync.previous, other.sync.previous);
    }
    current.sync.seen |= other.sync.seen;
    if (!current.sync.reset && other.sync.reset) current.sync.reset = other.sync.reset;
    if (current.sync.late || other.sync.late) {
      const a = current.sync.late || { best: current.best };
      const b = other.sync.late || { best: other.best };
      const best = Object.assign({}, a.best);
      mergeBest(best, b.best);
      const entries = Object.assign({}, a.entries, b.entries);
      for (const id of Object.keys(entries)) {
        if (!current.sync.counts[id] && !current.sync.previous[id]) delete entries[id];
      }
      current.sync.late = { best, entries };
    }
    mergeBest(current.best, other.best);
    function seen(state, id) {
      return state.unlocked.includes(id) && !state.fresh.includes(id);
    }
    // 양쪽이 이미 만난 친구와 두 판을 합쳐 처음 문턱을 넘은 친구만 포함한다.
    // 예전 저장에서 누락된 해금은 원래대로 다음 완료 판이 알려 준다.
    const unlocked = eligibleFriends(current.stars).filter(id =>
      current.unlocked.includes(id) || other.unlocked.includes(id) || thresholdFor(id) > previousMax);
    current.fresh = unlocked.filter(id => !(current.sync.seen & seenBit(id)) && !seen(current, id) && !seen(other, id));
    current.unlocked = unlocked;
    current.met = STARTING_FRIENDS.concat(unlocked);
    for (const key of SETTINGS) {
      if (other.sync.changes[key] > current.sync.changes[key]) {
        current.settings[key] = other.settings[key];
        current.sync.changes[key] = other.sync.changes[key];
      }
    }
    return honorPrior(current, other.sync.prior);
  }

  function sameProgress(current, expected) {
    if (!expected || current.version !== expected.version || current.rounds !== expected.rounds ||
        current.stars !== expected.stars || !expected.best || !expected.settings) return false;
    const best = Object.keys(current.best);
    return best.length === Object.keys(expected.best).length &&
      best.every(key => current.best[key] === expected.best[key]) &&
      SETTINGS.every(key => current.settings[key] === expected.settings[key]) &&
      ['met', 'unlocked', 'fresh'].every(key => Array.isArray(expected[key]) &&
        current[key].length === expected[key].length &&
        current[key].every((id, i) => id === expected[key][i]));
  }

  function award(current, key, score, late) {
    const gained = Math.min(score, Number.MAX_SAFE_INTEGER - current.stars);
    current.stars += gained;
    current.rounds = Math.min(current.rounds + 1, Number.MAX_SAFE_INTEGER);
    const best = Math.max(current.best[key] || 0, score);
    current.best[key] = best;
    if (!late && current.sync && current.sync.late) {
      const regular = current.sync.late.best;
      regular[key] = Math.max(regular[key] || 0, score);
    }
    const unlocked = eligibleFriends(current.stars);
    const newlyUnlocked = unlocked.filter(id => !current.unlocked.includes(id));
    current.unlocked = unlocked;
    current.met = STARTING_FRIENDS.concat(unlocked);
    current.fresh = unlocked.filter(id => !(current.sync && (current.sync.seen & seenBit(id))) &&
      (current.fresh.includes(id) || newlyUnlocked.includes(id)));
    return { gained, total: current.stars, newlyUnlocked, best };
  }

  function decode(raw) {
    const state = defaultState();
    let saved;
    try {
      saved = JSON.parse(raw);
    } catch (error) {
      return state;
    }
    if (!saved || typeof saved !== 'object' || Array.isArray(saved) || saved.version !== VERSION) return state;

    if (isCount(saved.stars)) state.stars = saved.stars;
    if (isCount(saved.rounds)) state.rounds = saved.rounds;
    if (Array.isArray(saved.unlocked)) {
      state.unlocked = eligibleFriends(state.stars).filter(id => saved.unlocked.includes(id));
      state.met = STARTING_FRIENDS.concat(state.unlocked);
    }
    if (Array.isArray(saved.fresh)) {
      state.fresh = state.unlocked.filter(id => saved.fresh.includes(id));
    }
    for (const level of LEVELS) {
      for (const activity of ACTIVITIES) {
        const key = bestKey(level, activity);
        const score = saved.best && saved.best[key];
        if (isScore(score) && (activity !== 'flash' || score === 1)) state.best[key] = score;
      }
    }
    for (const key of SETTINGS) {
      if (saved.settings && typeof saved.settings[key] === 'boolean') state.settings[key] = saved.settings[key];
    }
    if (saved.sync) state.sync = readSync(state, saved.sync);
    return state;
  }

  function create(storage) {
    let state = defaultState();
    let lastRaw = null;
    let knownRaw = null;
    let hasRead = false;
    let writer = watchTabs && storage ? claimWriter(storage) : undefined;
    let removed;
    const snapshots = new WeakMap();
    // 성공한 동작은 초기화 기준과 대조할 때만 쓴다. 실패한 동작은 저장값과
    // 섞지 않고 따로 두어, 다시 읽을 때마다 최신 진행 위에 한 번씩 적용한다.
    let localWrites = [];
    let pending = [];
    let late;

    function observe(action) {
      const parent = activeCalls.get(storage);
      const call = {};
      activeCalls.set(storage, call);
      try {
        call.value = action();
        return call;
      } finally {
        if (parent) activeCalls.set(storage, parent);
        else activeCalls.delete(storage);
      }
    }

    function readRaw() {
      const call = observe(() => storage.getItem(KEY));
      return call.latest === undefined ? call.value : call.latest;
    }

    function rememberRemoval(prior, generation) {
      // 키가 없을 때 처음 열린 탭은 세대를 모른다. 지운 탭들의 번호만
      // 메모리에 두어 옛 누계와 새 출발을 구분한다.
      const sync = prior.sync || legacySync(prior);
      removed = { ids: Object.keys(sync.counts).concat(Object.keys(sync.previous)), generation };
    }

    function alignGeneration(current) {
      if (removed && current.sync && current.sync.generation === 0 &&
          !removed.ids.some(id => current.sync.counts[id] || current.sync.previous[id])) {
        current.sync.generation = removed.generation;
      }
    }

    // 두 번 이상 초기화한 뒤에도 마지막 읽기를 마친 탭의 setItem은 도착할
    // 수 있다. 옛 일지는 옮기지 않고, 최신 초기화 위에 실제로 이어 쓴 판만
    // 반영한다. oldValue → newValue를 연결해 알림이 거꾸로 와도 같은 결과다.
    function acceptLateWrites(next, before, after) {
      const sync = next.sync;
      if (sync.generation < 2 || !before || !after || !before.stamp || !after.stamp ||
          after.generation >= sync.generation) return;
      if (!late || late.generation !== sync.generation) {
        late = { generation: sync.generation, links: new Map() };
      }
      const links = late.links;
      function link(data) {
        if (!links.has(data.stamp)) links.set(data.stamp, {
          id: data.stamp, action: data.action
        });
        return links.get(data.stamp);
      }
      const source = link(before);
      let entry = link(after);
      source.next = after.stamp;
      if (before.generation === sync.generation) source.page = before.page;
      while (source.page !== undefined && entry && entry.page === undefined) {
        entry.page = source.page;
        if (entry.action && entry.action.generation + 1 < sync.generation && entry.page >= sync.page - 1) {
          applyLateWrite(next, entry);
        }
        entry = links.get(entry.next);
      }
      honorPrior(next);
      // 옛 알림의 번호를 탭 수명 내내 보관하지 않는다.
      while (links.size > PAGE_ACTIONS) links.delete(links.keys().next().value);
    }

    function applyLateWrite(next, entry) {
      const sync = next.sync;
      const { id, action } = entry;
      const { owner, generation, page, number, key, value } = action;
      if (generation + 2 === sync.generation && number <= confirmedNumber(sync.prior, page, owner)) return;
      if (UNLOCKS.has(key)) {
        sync.seen |= seenBit(key);
        next.fresh = next.fresh.filter(friend => friend !== key);
      } else if (SETTINGS.includes(key)) {
        if (action.revision <= sync.changes[key]) return;
        sync.changes[key] = action.revision;
        next.settings[key] = value;
      } else if (!sync.counts[id] && !sync.previous[id]) {
        if (!sync.late) sync.late = { best: Object.assign({}, next.best), entries: {} };
        sync.late.entries[id] = action;
        const result = award(next, key, value, true);
        const counts = entry.page === sync.page ? sync.counts : sync.previous;
        counts[id] = [1, result.gained, 1];
      }
    }

    // lastRaw는 실제로 읽은 문자열, knownRaw는 이미 저장한 변경과 알림을
    // 합친 값이다. 미저장분은 화면에 보여 주는 state에만 덧붙인다.
    function adopt(raw, event) {
      let next = decode(raw);
      const original = next.sync ? encode(next) : raw;
      if (watchTabs && storage && raw === null) {
        const generation = state.sync ? state.sync.generation : 0;
        next.sync = newSync(generation);
        if (lastRaw !== null) {
          const prior = decode(lastRaw);
          next.sync = resetSync(prior);
          rememberRemoval(prior, next.sync.generation);
          localWrites = [];
        } else if (knownRaw) {
          next = decode(knownRaw);
        }
      } else if (watchTabs && next.sync) {
        const checkpoints = [next.sync];
        const known = knownRaw && knownRaw !== raw ? decode(knownRaw) : null;
        alignGeneration(next);
        if (event && event.newValue === null) {
          const before = decode(event.oldValue);
          const cleared = resetSync(before);
          rememberRemoval(before, cleared.generation);
          // 삭제 알림보다 새 탭의 첫 판이 앞서 도착했으면 그 판은 유지한다.
          if (next.sync.generation < cleared.generation) {
            if (removed.ids.some(id => next.sync.counts[id] || next.sync.previous[id])) {
              next = defaultState();
              next.sync = cleared;
            } else if (before.sync) {
              next.sync.generation = cleared.generation;
              next.sync.reset = cleared.reset;
            }
          }
        } else if (event) {
          // 새 판을 덮은 알림에서는 oldValue에만 그 판이 남을 수도 있다.
          const before = decode(event.oldValue);
          const after = decode(event.newValue);
          checkpoints.push(before.sync, after.sync);
          if (event.oldValue === null) alignGeneration(after);
          next = merge(next, before);
          next = merge(next, after);
        }
        if (known) next = merge(next, known);
        if (checkpoints.length === 3) acceptLateWrites(next, checkpoints[1], checkpoints[2]);
        reconcileWrites(next, checkpoints);
      }
      lastRaw = raw;
      hasRead = true;
      knownRaw = next.sync ? encode(next) : raw;
      state = next;
      pending = pending.filter(write => {
        if (state.sync && write.origin === undefined) write.origin = state.sync.generation;
        if (state.sync && write.origin + 1 < state.sync.generation) return false;
        return changeState(write);
      });
      return original !== knownRaw;
    }

    function refresh(force) {
      if (!storage) return false;
      let raw;
      try {
        raw = readRaw();
      } catch (error) {
        return false;
      }
      if (force || raw !== lastRaw) adopt(raw);
      return true;
    }
    refresh(true);
    if (watchTabs && storage) {
      subscribers.set(storage, receive);
      // 저장 알림이 오기 전에 두 문서를 닫는 경우에도 마지막으로 누계를 대조한다.
      window.addEventListener('pagehide', () => receive(null));
    }

    function writeRaw(raw) {
      const call = observe(() => {
        if (raw === null) storage.removeItem(KEY);
        else storage.setItem(KEY, raw);
      });
      // 최종 값이 같아도 두 판일 수 있다. 안쪽 첫 쓰기가 이미 이번 값을
      // 읽었다면 이번 판이 먼저 반영됐으므로 다시 더하지 않는다.
      const writtenFirst = call.firstBase === raw && (lastRaw !== raw || readRaw() !== raw);
      const parent = activeCalls.get(storage);
      if (parent) {
        if (parent.latest === undefined) parent.firstBase = lastRaw;
        parent.latest = writtenFirst ? call.latest : raw;
      }
      // 이 store의 메모리와 같은 값만 기억한다. 뒤따른 저장은 다음 refresh에서 읽는다.
      lastRaw = raw;
      knownRaw = raw;
      // undefined는 충돌 없음, null은 다른 store가 초기화한 경우다.
      return writtenFirst ? undefined : call.latest;
    }

    function resetSync(prior) {
      const sync = prior.sync || legacySync(prior);
      const next = newSync(sync.generation + 1);
      next.reset = confirmation(sync);
      next.prior = sync.reset;
      Object.assign(next.changes, sync.changes);
      return next;
    }

    function reconcileWrites(next, checkpoints) {
      const sync = next.sync;
      const reset = sync.reset;
      const keep = [];
      function archivedNumber(generation, page) {
        const checkpoint = checkpoints.find(data => data && data.closed &&
          data.generation === generation && data.page === page + 2);
        return checkpoint ? checkpoint.closed[writer] || 0 : null;
      }
      for (const write of localWrites) {
        if (write.generation === sync.generation && (!write.cut || !reset || sameCut(write.cut, reset))) {
          // 잠든 탭은 여러 묶음을 건너뛸 수 있다. 자기 묶음을 닫은 알림을
          // 받기 전에는 합계에 포함됐다고 가정하지 않는다.
          const included = write.page < sync.page - 1 ? archivedNumber(write.generation, write.page) : null;
          if (included === null) {
            keep.push(write);
            continue;
          }
          if (write.number <= included) continue;
        } else if (write.origin !== sync.generation) {
          // 바로 전 세대에서 교사가 확인하지 못한 동작만 옮긴다.
          if (!reset || write.origin + 1 !== sync.generation) continue;
          if (!write.source) write.source = { page: write.page, number: write.number };
          const source = write.source;
          const included = source.page < reset.page - 1 ? archivedNumber(write.origin, source.page) :
            confirmedNumber(reset, source.page, writer);
          if (included === null) {
            keep.push(write);
            continue;
          }
          if (source.number <= included) continue;
        }
        if (applyChange(next, write, true)) keep.push(write);
      }
      localWrites = keep;
    }

    function receive(event) {
      if (event && event.key === null) {
        localWrites = [];
        refresh(true);
        return;
      }
      try {
        for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
          const raw = readRaw();
          if (raw === null && !pending.length) return;
          const repaired = adopt(raw, event);
          if (!repaired && !pending.length) return;
          if (readRaw() !== raw) continue;
          writeRaw(encode(state, writerId()));
          commitPending();
          return;
        }
      } catch (error) {
        // 복구 중 저장소가 막혀도 메모리의 진행을 유지한다.
      }
    }

    function applyChange(current, write, replay) {
      const result = write.apply(current, write, replay);
      const sync = current.sync;
      if (result && sync) {
        if (!writer) writer = writerId();
        const prior = sync.counts[writer];
        if (prior ? prior[2] >= PAGE_ACTIONS : Object.keys(sync.counts).length >= PAGE_WRITERS) rotate(sync);
        const counts = sync.counts[writer] || [0, 0, 0];
        if (result.gained !== undefined) {
          counts[0]++;
          counts[1] += result.gained;
        }
        counts[2]++;
        sync.counts[writer] = counts;
        write.generation = sync.generation;
        write.cut = sync.reset;
        write.page = sync.page;
        write.number = counts[2];
      }
      return result;
    }

    function changeState(write) {
      if (watchTabs && storage && !state.sync) state.sync = legacySync(state);
      return applyChange(state, write);
    }

    function committed(write) {
      if (!watchTabs || !state.sync) return;
      if (write.origin === undefined) write.origin = write.generation;
      const sync = state.sync;
      if (sync.closed && localWrites.length && localWrites[0].page < sync.page - 1) {
        localWrites = localWrites.filter(item =>
          item.page !== sync.page - 2 || item.number > (sync.closed[writer] || 0));
      }
      localWrites.push(write);
    }

    function commitPending() {
      for (const change of pending) committed(change);
      pending = [];
    }

    // 한 판·설정 한 개·친구 한 명의 변경만 다시 계산한다. 아직 성공하지 않은
    // 변경은 다음 쓰기에도 포함하고, 저장소가 바뀌면 새 합계부터 다시 시작한다.
    function update(apply, key, value) {
      const writable = refresh();
      const write = { apply };
      let result = changeState(write);
      if (writable) {
        try {
          for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS && (result || pending.length); attempt++) {
            const detail = result && state.sync ? {
              owner: writer, generation: write.generation, page: write.page, number: write.number,
              key, value, revision: write.revision
            } : null;
            const raw = encode(state, watchTabs ? writerId() : null, detail);
            const base = readRaw();
            if (base !== lastRaw) {
              adopt(base);
            } else {
              const prior = knownRaw;
              const overwritten = base === raw ? undefined : writeRaw(raw);
              if (overwritten === undefined) {
                commitPending();
                if (result) committed(write);
                return Object.assign({ saved: true }, result || { unchanged: true });
              }
              // 같은 저장소 객체를 공유하는 호출이 setItem 안에서 먼저 끝났다.
              knownRaw = prior;
              adopt(overwritten);
              lastRaw = raw;
              result = changeState(write);
              if (!pending.length && !result) {
                writeRaw(overwritten);
                return { saved: true, unchanged: true };
              }
              continue;
            }
            result = changeState(write);
          }
          // 마지막 재확인에서 다른 탭이 같은 변경을 끝냈을 수도 있다.
          if (!result && !pending.length) return { saved: true, unchanged: true };
        } catch (error) {
          // 읽기·쓰기가 막혀도 메모리에서는 이번 변경까지 유지한다.
        }
      }
      if (result && storage) {
        if (hasRead) write.origin = write.generation;
        pending.push(write);
      }
      return Object.assign({ saved: false }, result);
    }

    function get() {
      const copy = {
        version: state.version, stars: state.stars, rounds: state.rounds,
        best: Object.assign({}, state.best),
        met: state.met.slice(),
        unlocked: state.unlocked.slice(),
        fresh: state.fresh.slice(),
        settings: Object.assign({}, state.settings)
      };
      if (watchTabs && storage) snapshots.set(copy, snapshotId(state.sync || legacySync(state)));
      return copy;
    }

    function snapshotId(sync) {
      return JSON.stringify([sync.generation, confirmation(sync)]);
    }

    function reload() {
      refresh(true);
      return get();
    }

    function recordRound(round) {
      const input = round && typeof round === 'object' && !Array.isArray(round) ? round : {};
      const level = typeof input.level === 'string' ? Number(input.level) : input.level;
      const activity = input.activity;
      const valid = LEVELS.includes(level) && ACTIVITIES.includes(activity);
      const key = valid ? bestKey(level, activity) : null;
      const score = activity === 'flash' ? 1 : input.stars;
      if (!valid || input.completed !== true || !isScore(score)) {
        refresh();
        const previousBest = valid ? state.best[key] || 0 : 0;
        return { gained: 0, total: state.stars, newlyUnlocked: [], best: previousBest, saved: false };
      }

      return update(current => award(current, key, score), key, score);
    }

    function nextUnlock() {
      for (const [id, threshold] of UNLOCKS) {
        if (!state.unlocked.includes(id)) return { id, need: Math.max(0, threshold - state.stars) };
      }
      return null;
    }

    function markSeen(id) {
      if (!UNLOCKS.has(id)) return { saved: false };
      return update((current, write, replay) => {
        const index = current.fresh.indexOf(id);
        if (index === -1 && !replay) return null;
        if (index !== -1) current.fresh.splice(index, 1);
        // 다른 탭의 판이 나중에 합쳐져 해금 문턱을 넘는 경우도 있다.
        if (current.sync) current.sync.seen |= seenBit(id);
        return {};
      }, id, true);
    }

    function setSetting(key, value) {
      if (!SETTINGS.includes(key) || typeof value !== 'boolean') return { saved: false };
      return update((current, write, replay) => {
        if (replay) {
          if (current.sync.changes[key] >= write.revision) return null;
          current.sync.changes[key] = write.revision;
        } else {
          if (current.settings[key] === value) return null;
          if (current.sync) write.revision = ++current.sync.changes[key];
        }
        current.settings[key] = value;
        return {};
      }, key, value);
    }

    function reset(expected) {
      const guarded = arguments.length > 0;
      function check() {
        if (storage && !refresh(true)) return { saved: false, state: get() };
        const asked = snapshots.get(expected);
        const disk = decode(lastRaw);
        if (!sameProgress(state, expected) || (storage && !sameProgress(disk, expected)) ||
            (asked && (snapshotId(state.sync || legacySync(state)) !== asked ||
              (disk.sync && snapshotId(disk.sync) !== asked)))) {
          return { saved: false, conflict: true, state: get() };
        }
        return null;
      }
      if (guarded) {
        const failed = check();
        if (failed) return failed;
      } else {
        refresh();
      }

      const empty = defaultState();
      // 교사가 확인한 초기화에서는 기본값에 세대 번호를 남긴다.
      // 인자 없는 기존 호출은 전처럼 키를 먼저 지운다.
      if (watchTabs && storage) {
        if (!guarded && lastRaw === null) {
          empty.sync = newSync(state.sync ? state.sync.generation : 0);
        } else {
          empty.sync = resetSync(state);
        }
      }
      const blank = encode(empty, empty.sync ? writerId() : null);
      let saved = false;
      if (storage) {
        // 확인한 삭제에서는 순번 표시가 필수다. removeItem으로 우회하면
        // 마지막 읽기 뒤에 쓴 학생의 판과 교사가 본 판을 구분할 수 없다.
        for (const replacement of guarded && empty.sync ? [blank] : [null, blank]) {
          if (guarded) {
            const failed = check();
            if (failed) return failed;
          }
          try {
            const overwritten = writeRaw(replacement);
            if (guarded && overwritten !== undefined && !sameProgress(decode(overwritten), expected)) {
              writeRaw(overwritten);
              state = decode(overwritten);
              return { saved: false, conflict: true, state: get() };
            }
            saved = true;
            break;
          } catch (error) {
            if (guarded && empty.sync) return check() || { saved: false, state: get() };
            // 인자 없는 초기화는 삭제가 막히면 기본값 쓰기를 시도한다.
          }
        }
      }
      if (saved && empty.sync && lastRaw === null) {
        rememberRemoval(state, empty.sync.generation);
        knownRaw = blank;
      }
      state = empty;
      localWrites = [];
      pending = [];
      return { saved, state: get() };
    }

    return { get, reload, recordRound, nextUnlock, markSeen, setSetting, reset };
  }

  function streak() {
    let count = 0;
    return {
      hit(firstTry) {
        count = firstTry === true ? count + 1 : 0;
        const milestone = [3, 5, 7, 10].includes(count) ? count : 0;
        return { count, milestone };
      },
      reset() {
        count = 0;
      }
    };
  }

  return { KEY, create, unlockOrder, thresholdFor, streak };
});
