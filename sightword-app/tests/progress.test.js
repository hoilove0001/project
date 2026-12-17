'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { Script, runInNewContext } = require('node:vm');
const SWProgress = require('../js/progress.js');
const progressPath = require.resolve('../js/progress.js');
const progressScript = new Script(readFileSync(progressPath, 'utf8'), { filename: progressPath });

const KEY = 'mongle-wordforest-v1';
const STARTING_FRIENDS = [
  'solbami', 'dalpong', 'borong', 'mulbit', 'noari', 'jeomsol', 'songul', 'sonamu'
];
const UNLOCKS = [
  ['saebyeok', 3], ['doram', 6], ['podong', 10], ['huchu', 15],
  ['dusil', 21], ['dubak', 28], ['padorong', 36], ['badami', 45]
];
const INITIAL = {
  version: 1, stars: 0, rounds: 0, best: {},
  met: STARTING_FRIENDS, unlocked: [], fresh: [],
  settings: { sound: true, reduceMotion: false }
};

function memoryStorage(saved = null) {
  const data = new Map(saved === null ? [] : [[KEY, saved]]);
  return {
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, value); },
    removeItem(key) { data.delete(key); },
    keys() { return Array.from(data.keys()); }
  };
}

function listen(store, stars) {
  return store.recordRound({ level: 1, activity: 'listen', stars, completed: true });
}

// 한 번만 다른 탭의 동작을 끼워 넣는다. 그 탭이 같은 메서드를 써도 다시 끼어들지 않는다.
function interleaveOnce(storage, method, when, action) {
  const original = storage[method];
  storage[method] = function (...args) {
    storage[method] = original;
    if (when === 'before') action();
    const result = original.apply(this, args);
    if (when === 'after') action();
    return result;
  };
}

// 실제 탭처럼 모듈과 저장소 객체를 분리하고, 다른 탭의 저장 알림을 나중에 전달한다.
function browserTab(storage, options = {}) {
  const area = { ...storage };
  const listeners = [];
  const onHide = [];
  const window = {
    addEventListener(type, listener) {
      if (type === 'storage') listeners.push(listener);
      if (type === 'pagehide') onHide.push(listener);
    }
  };
  Object.defineProperty(window, 'sessionStorage', { get() { return options.session; } });
  if (options.navigation) window.performance = { getEntriesByType: () => [{ type: options.navigation }] };
  progressScript.runInNewContext({ self: window, window });
  const store = window.SWProgress.create(area);
  return {
    store, area,
    hide(persisted = false) { for (const listener of onHide) listener({ persisted }); },
    notify(oldValue, newValue) {
      for (const listener of listeners) listener({ key: KEY, oldValue, newValue, storageArea: area });
      store.reload();
    }
  };
}

// 장기 용량 시험은 문서가 한 번에 하나뿐이다. VM 코드만 재사용하고
// 매번 메모리·저장소 객체·작성자가 모두 다른 store를 연다.
function newPageFactory(storage) {
  const window = { addEventListener() {} };
  progressScript.runInNewContext({ self: window, window });
  return () => window.SWProgress.create({ ...storage });
}

// 실제로 값이 바뀔 때만 쓴 탭을 제외한 탭에 알림을 예약한다.
// 복구 쓰기에서 생긴 알림까지 처리해 서로 계속 덮어쓰는 경우도 잡는다.
function sharedTabs(count, initial = null) {
  const storage = memoryStorage(initial);
  const queue = [];
  const tabs = Array.from({ length: count }, (_, writer) => {
    function write(value) {
      const before = storage.getItem(KEY);
      if (value === before) return;
      if (value === null) storage.removeItem(KEY);
      else storage.setItem(KEY, value);
      tabs.forEach((tab, index) => {
        if (index !== writer) queue.push(() => tab.notify(before, value));
      });
    }
    return browserTab({
      getItem: storage.getItem,
      setItem(key, value) { assert.equal(key, KEY); write(value); },
      removeItem(key) { assert.equal(key, KEY); write(null); }
    });
  });
  function flush(reverse = false, limit = 100) {
    for (let i = 0; queue.length; i++) {
      assert.ok(i < limit, '저장 알림 처리가 끝나야 해요');
      const notify = reverse ? queue.pop() : queue.shift();
      notify();
    }
  }
  return { storage, tabs, queue, flush };
}

test('저장 정보가 없으면 담당 친구 8명과 별 0개로 시작해요', () => {
  assert.equal(SWProgress.KEY, KEY);
  for (const storage of [null, memoryStorage()]) {
    const store = SWProgress.create(storage);
    assert.deepEqual(store.get(), INITIAL);
    assert.deepEqual(store.nextUnlock(), { id: 'saebyeok', need: 3 });
  }
});

test('완료한 활동의 별을 누적하고 플래시카드 완료는 별 하나로 세어요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  assert.deepEqual(listen(store, 2), { gained: 2, total: 2, newlyUnlocked: [], best: 2, saved: true });
  assert.deepEqual(store.recordRound({ level: 2, activity: 'flash', completed: true }),
    { gained: 1, total: 3, newlyUnlocked: ['saebyeok'], best: 1, saved: true });
  assert.deepEqual(store.recordRound({ level: 2, activity: 'flash', stars: 3, completed: true }),
    { gained: 1, total: 4, newlyUnlocked: [], best: 1, saved: true });
  assert.equal(store.get().rounds, 3);
  assert.deepEqual(store.get().best, { 'L1:listen': 2, 'L2:flash': 1 });
  assert.deepEqual(storage.keys(), [KEY]);
  assert.deepEqual(SWProgress.create(storage).get(), store.get());
});

test('끝까지 하지 않은 활동은 점수와 해금 상태를 바꾸지 않아요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  listen(store, 2);
  const before = store.get();
  const saved = storage.getItem(KEY);
  for (const completed of [false, 0, 1, 'no', 'true', null, undefined]) {
    assert.deepEqual(store.recordRound({ level: 1, activity: 'listen', stars: 3, completed }),
      { gained: 0, total: 2, newlyUnlocked: [], best: 2, saved: false });
    assert.deepEqual(store.recordRound({ level: 1, activity: 'flash', completed }),
      { gained: 0, total: 2, newlyUnlocked: [], best: 0, saved: false });
  }
  assert.equal(store.recordRound({ level: 1, activity: 'flash' }).gained, 0);
  assert.deepEqual(store.get(), before);
  assert.equal(storage.getItem(KEY), saved);
});

test('별 활동은 1~3 정수만 기록하고 허용된 활동 키만 저장해요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  for (const stars of [undefined, null, 0, 4, 1.5, '3', Infinity, NaN]) {
    assert.deepEqual(listen(store, stars), { gained: 0, total: 0, newlyUnlocked: [], best: 0, saved: false });
  }
  store.recordRound({ level: '임의 이름', activity: 'listen', stars: 3, completed: true });
  store.recordRound({ level: 1, activity: '임의 이름', stars: 3, completed: true });
  assert.deepEqual(store.get(), INITIAL);
  assert.equal(storage.getItem(KEY), null);
});

test('판 정보가 객체가 아니거나 레벨이 1·2가 아니면 저장하지 않고 현재 합계를 돌려줘요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  listen(store, 2);
  const before = storage.getItem(KEY);
  const skipped = { gained: 0, total: 2, newlyUnlocked: [], best: 0, saved: false };
  for (const invalid of [null, undefined, [], 42, true, 'flash', () => {}]) {
    assert.deepEqual(store.recordRound(invalid), skipped);
  }
  for (const level of [0, 3, '3', 1.5, 'L1', undefined, null, true, [1], Symbol('level')]) {
    assert.deepEqual(store.recordRound({ level, activity: 'listen', completed: true, stars: 3 }), skipped);
  }
  assert.equal(storage.getItem(KEY), before);
  assert.equal(store.get().rounds, 1);
});

test('문자열 레벨 1과 2를 숫자 레벨과 같은 최고 기록에 반영해요', () => {
  const store = SWProgress.create(null);
  assert.equal(store.recordRound({ level: '1', activity: 'listen', stars: 3, completed: true }).total, 3);
  assert.equal(listen(store, 1).best, 3);
  assert.equal(store.recordRound({ level: '2', activity: 'flash', completed: true }).total, 5);
  assert.deepEqual(store.get().best, { 'L1:listen': 3, 'L2:flash': 1 });
});

test('숨은 친구 순서와 필요한 별 수를 확인하고 각 문턱에서 한 명씩 만나요', () => {
  const order = SWProgress.unlockOrder();
  assert.deepEqual(order, UNLOCKS.map(([id]) => id));
  order.pop();
  assert.equal(SWProgress.unlockOrder().length, 8);
  for (const id of STARTING_FRIENDS) assert.equal(SWProgress.thresholdFor(id), 0);
  assert.equal(SWProgress.thresholdFor('모르는 친구'), null);

  const store = SWProgress.create(null);
  for (const [index, [id, threshold]] of UNLOCKS.entries()) {
    assert.equal(SWProgress.thresholdFor(id), threshold);
    assert.deepEqual(store.nextUnlock(), { id, need: threshold - store.get().stars });
    for (let total = store.get().stars + 1; total < threshold; total++) {
      const result = listen(store, 1);
      assert.equal(result.total, total);
      assert.deepEqual(result.newlyUnlocked, []);
    }
    assert.equal(store.get().stars, threshold - 1);
    assert.deepEqual(store.nextUnlock(), { id, need: 1 });
    const round = listen(store, 1);
    assert.equal(round.total, threshold);
    assert.deepEqual(round.newlyUnlocked, [id]);
    const unlocked = SWProgress.unlockOrder().slice(0, index + 1);
    assert.deepEqual(store.get().met, [...STARTING_FRIENDS, ...unlocked]);
    assert.deepEqual(store.get().unlocked, unlocked);
    assert.deepEqual(store.get().fresh, unlocked);
  }
  assert.equal(store.nextUnlock(), null);
  assert.deepEqual(listen(store, 3).newlyUnlocked, []);
  assert.equal(store.nextUnlock(), null);
});

test('저장된 해금 목록이 늦으면 여러 친구를 같은 판에서 받을 수 있어요', () => {
  const storage = memoryStorage(JSON.stringify({
    ...INITIAL, stars: 13, rounds: 5, unlocked: ['saebyeok']
  }));
  const store = SWProgress.create(storage);
  assert.deepEqual(store.nextUnlock(), { id: 'doram', need: 0 });
  const round = listen(store, 2);
  assert.deepEqual(round, {
    gained: 2, total: 15, newlyUnlocked: ['doram', 'podong', 'huchu'], best: 2, saved: true
  });
  round.newlyUnlocked.length = 0;
  assert.deepEqual(store.get().unlocked, ['saebyeok', 'doram', 'podong', 'huchu']);
  assert.deepEqual(store.get().fresh, ['doram', 'podong', 'huchu']);
  assert.deepEqual(store.nextUnlock(), { id: 'dusil', need: 6 });
  assert.deepEqual(SWProgress.create(storage).get(), store.get());
});

test('최고 별 기록은 활동과 레벨별로 갱신하고 더 낮은 별로 바꾸지 않아요', () => {
  const store = SWProgress.create(null);
  assert.equal(listen(store, 1).best, 1);
  assert.equal(listen(store, 3).best, 3);
  assert.equal(listen(store, 2).best, 3);
  assert.equal(store.recordRound({ level: 2, activity: 'listen', stars: 2, completed: true }).best, 2);
  assert.equal(store.recordRound({ level: 1, activity: 'match', stars: 1, completed: true }).best, 1);
  assert.deepEqual(store.get().best, { 'L1:listen': 3, 'L2:listen': 2, 'L1:match': 1 });
});

test('확인한 새 친구만 새 표시를 지우고 저장해요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  listen(store, 3);
  listen(store, 3);
  assert.deepEqual(store.markSeen('saebyeok'), { saved: true });
  assert.deepEqual(store.markSeen('saebyeok'), { saved: true, unchanged: true });
  assert.deepEqual(store.markSeen('solbami'), { saved: false });
  assert.deepEqual(store.get().unlocked, ['saebyeok', 'doram']);
  assert.deepEqual(store.get().fresh, ['doram']);
  const reopened = SWProgress.create(storage);
  assert.deepEqual(reopened.get().fresh, ['doram']);
  assert.deepEqual(listen(reopened, 1).newlyUnlocked, []);
  assert.deepEqual(reopened.get().fresh, ['doram']);
});

test('get이 돌려준 값은 바꿔도 저장소 내부에 영향을 주지 않아요', () => {
  const store = SWProgress.create(null);
  listen(store, 3);
  const snapshot = store.get();
  const changed = store.get();
  changed.stars = 500;
  changed.best['L1:listen'] = 1;
  changed.met.length = 0;
  changed.unlocked.push('badami');
  changed.fresh.pop();
  changed.settings.sound = false;
  assert.deepEqual(store.get(), snapshot);
});

test('두 탭에서 차례로 활동하면 먼저 모은 별 12개와 친구에 플래시 완료를 더해요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  const second = SWProgress.create(storage);
  for (let i = 0; i < 4; i++) listen(first, 3);
  const result = second.recordRound({ level: 2, activity: 'flash', completed: true });
  assert.deepEqual(result, { gained: 1, total: 13, newlyUnlocked: [], best: 1, saved: true });
  const saved = JSON.parse(storage.getItem(KEY));
  assert.equal(saved.rounds, 5);
  assert.deepEqual(saved.best, { 'L1:listen': 3, 'L2:flash': 1 });
  assert.deepEqual(saved.unlocked, ['saebyeok', 'doram', 'podong']);
  assert.deepEqual(saved.fresh, saved.unlocked);
  assert.deepEqual(first.reload(), saved);
});

test('다른 탭에서 설정만 바꾸거나 새 친구를 확인해도 별과 나머지 설정을 보존해요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  const second = SWProgress.create(storage);
  listen(first, 3);
  first.setSetting('reduceMotion', true);
  assert.deepEqual(second.setSetting('sound', false), { saved: true });
  assert.equal(second.get().stars, 3);
  assert.deepEqual(second.get().settings, { sound: false, reduceMotion: true });
  listen(first, 3);
  assert.deepEqual(second.markSeen('doram'), { saved: true });
  assert.deepEqual(first.markSeen('saebyeok'), { saved: true });
  const state = SWProgress.create(storage).get();
  assert.equal(state.stars, 6);
  assert.deepEqual(state.fresh, []);
  assert.deepEqual(state.unlocked, ['saebyeok', 'doram']);
  assert.deepEqual(state.settings, { sound: false, reduceMotion: true });
});

test('다른 탭이 지운 기록은 오래 열린 탭에서 활동해도 되살아나지 않아요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  listen(first, 3);
  first.setSetting('sound', false);
  const second = SWProgress.create(storage);
  assert.equal(second.get().stars, 3);
  first.reset();
  assert.deepEqual(listen(second, 1), { gained: 1, total: 1, newlyUnlocked: [], best: 1, saved: true });
  assert.deepEqual(first.reload(), { ...INITIAL, stars: 1, rounds: 1, best: { 'L1:listen': 1 } });
});

test('플래시 저장 직전에 다른 탭이 듣기 3개를 저장하면 두 판과 첫 해금이 남아요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  const second = SWProgress.create(storage);
  let other;
  interleaveOnce(storage, 'setItem', 'before', () => { other = listen(second, 3); });
  const flash = first.recordRound({ level: 2, activity: 'flash', completed: true });

  assert.deepEqual(other, { gained: 3, total: 3, newlyUnlocked: ['saebyeok'], best: 3, saved: true });
  assert.deepEqual(flash, { gained: 1, total: 4, newlyUnlocked: [], best: 1, saved: true });
  const expected = {
    ...INITIAL, stars: 4, rounds: 2, best: { 'L1:listen': 3, 'L2:flash': 1 },
    unlocked: ['saebyeok'], fresh: ['saebyeok'], met: [...STARTING_FRIENDS, 'saebyeok']
  };
  assert.deepEqual(first.get(), expected);
  assert.deepEqual(second.reload(), expected);
  assert.deepEqual(JSON.parse(storage.getItem(KEY)), expected);
  assert.deepEqual(storage.keys(), [KEY]);
});

test('두 탭의 득점이 같아도 쓰기 직전과 직후에 각각 한 판씩만 더해요', () => {
  for (const when of ['before', 'after']) {
    const storage = memoryStorage();
    const first = SWProgress.create(storage);
    const second = SWProgress.create(storage);
    let other;
    interleaveOnce(storage, 'setItem', when, () => { other = listen(second, 3); });
    const result = listen(first, 3);
    const order = when === 'before' ? [other, result] : [result, other];
    assert.deepEqual(order, [
      { gained: 3, total: 3, newlyUnlocked: ['saebyeok'], best: 3, saved: true },
      { gained: 3, total: 6, newlyUnlocked: ['doram'], best: 3, saved: true }
    ]);
    assert.deepEqual(SWProgress.create(storage).get(), {
      ...INITIAL, stars: 6, rounds: 2, best: { 'L1:listen': 3 },
      unlocked: ['saebyeok', 'doram'], fresh: ['saebyeok', 'doram'],
      met: [...STARTING_FRIENDS, 'saebyeok', 'doram']
    });
  }
});

test('독립 탭이 마지막 읽기까지 마친 뒤 동시에 쓰면 저장 알림으로 누락된 한 판만 복구해요', () => {
  for (const same of [false, true]) {
    const storage = memoryStorage();
    const first = browserTab(storage);
    const second = browserTab(storage);
    let earlier;
    interleaveOnce(first.area, 'setItem', 'before', () => {
      listen(second.store, 3);
      earlier = storage.getItem(KEY);
    });
    if (same) listen(first.store, 3);
    else first.store.recordRound({ level: 2, activity: 'flash', completed: true });
    const later = storage.getItem(KEY);
    first.notify(null, earlier);
    if (earlier !== later) second.notify(earlier, later);
    const merged = storage.getItem(KEY);
    first.notify(null, earlier);
    second.notify(earlier, later);
    assert.equal(storage.getItem(KEY), merged);
    const saved = SWProgress.create(storage).get();
    assert.equal(saved.rounds, 2);
    assert.equal(saved.stars, same ? 6 : 4);
    assert.deepEqual(saved.best, same ? { 'L1:listen': 3 } : { 'L1:listen': 3, 'L2:flash': 1 });
    assert.deepEqual(saved.fresh, same ? ['saebyeok', 'doram'] : ['saebyeok']);
    assert.deepEqual(saved.unlocked, saved.fresh);
  }
});

test('H2: 듣기 3개 → 플래시 1개 → 알림 전 효과음 끄기 뒤에도 두 판과 새벽이 남아요', () => {
  const { storage, tabs: [a, b], queue, flush } = sharedTabs(2);
  assert.equal(a.store.get().stars, 0);
  interleaveOnce(a.area, 'setItem', 'before', () => {
    assert.equal(listen(b.store, 3).saved, true);
  });
  assert.equal(a.store.recordRound({ level: 2, activity: 'flash', completed: true }).saved, true);
  assert.equal(a.store.setSetting('sound', false).saved, true);
  const repeat = queue.slice();
  flush();
  const saved = storage.getItem(KEY);
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 2, stars: 4, best: { 'L1:listen': 3, 'L2:flash': 1 },
    met: [...STARTING_FRIENDS, 'saebyeok'], unlocked: ['saebyeok'], fresh: ['saebyeok'],
    settings: { sound: false, reduceMotion: false }
  });
  repeat.reverse().forEach(notify => notify());
  assert.equal(queue.length, 0);
  assert.equal(storage.getItem(KEY), saved);
  assert.deepEqual(storage.keys(), [KEY]);
});

test('저장 알림 전에 두 탭을 닫아도 pagehide에서 덮인 판을 합쳐요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, b] } = sharedTabs(2);
    interleaveOnce(a.area, 'setItem', 'before', () => listen(b.store, 3));
    a.store.recordRound({ level: 2, activity: 'flash', completed: true });
    a.store.setSetting('sound', false);
    for (const tab of reverse ? [b, a] : [a, b]) tab.hide();
    assert.deepEqual(SWProgress.create(storage).get(), {
      ...INITIAL, rounds: 2, stars: 4, best: { 'L1:listen': 3, 'L2:flash': 1 },
      met: [...STARTING_FRIENDS, 'saebyeok'], unlocked: ['saebyeok'], fresh: ['saebyeok'],
      settings: { sound: false, reduceMotion: false }
    });
  }
});

test('이미 저장한 친구 확인과 설정은 알림 전에도 성공으로 알리고 다시 쓰지 않아요', () => {
  const { storage, tabs: [a, b], queue, flush } = sharedTabs(2);
  listen(a.store, 3);
  flush();
  b.store.markSeen('saebyeok');
  b.store.setSetting('sound', false);
  const saved = storage.getItem(KEY);
  const deliveries = queue.length;
  assert.deepEqual({ ...a.store.markSeen('saebyeok') }, { saved: true, unchanged: true });
  assert.deepEqual({ ...a.store.setSetting('sound', false) }, { saved: true, unchanged: true });
  assert.equal(queue.length, deliveries);
  assert.equal(storage.getItem(KEY), saved);
  a.area.getItem = () => { throw new Error('읽기 차단'); };
  assert.equal(a.store.markSeen('saebyeok').saved, false);
  assert.equal(a.store.setSetting('sound', false).saved, false);
});

test('마지막 재확인 때 다른 탭이 같은 값을 저장해도 실패 경고를 띄우지 않아요', () => {
  for (const change of [store => store.markSeen('saebyeok'), store => store.setSetting('sound', false)]) {
    const { storage, tabs: [a, b], flush } = sharedTabs(2);
    listen(b.store, 3);
    flush();
    let reads = 0;
    let writes = 0;
    a.area.getItem = key => {
      reads++;
      if (reads === 2 || reads === 3) listen(b.store, 1);
      if (reads === 4) assert.equal(change(b.store).saved, true);
      return storage.getItem(key);
    };
    a.area.setItem = () => { writes++; };
    assert.deepEqual({ ...change(a.store) }, { saved: true, unchanged: true });
    assert.equal(writes, 0);
    assert.equal(a.store.get().stars, 5);
    assert.deepEqual({ ...a.store.get().settings }, { ...b.store.get().settings });
    assert.deepEqual(Array.from(a.store.get().fresh), Array.from(b.store.get().fresh));
  }
});

test('H2: 알림 전 친구 확인을 하고 역순으로 전달해도 확인한 친구만 새 표시가 사라져요', () => {
  const { storage, tabs: [a, b], flush } = sharedTabs(2);
  listen(a.store, 3);
  flush();
  interleaveOnce(a.area, 'setItem', 'before', () => {
    assert.equal(b.store.recordRound({ level: 2, activity: 'match', stars: 3, completed: true }).saved, true);
  });
  assert.equal(listen(a.store, 1).saved, true);
  assert.equal(a.store.markSeen('saebyeok').saved, true);
  flush(true);
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 3, stars: 7, best: { 'L1:listen': 3, 'L2:match': 3 },
    met: [...STARTING_FRIENDS, 'saebyeok', 'doram'], unlocked: ['saebyeok', 'doram'], fresh: ['doram']
  });
});

test('H2: 이전 알림을 뒤로 미루고 양쪽에서 다음 판을 저장해도 같은 점수의 각 판을 한 번만 세요', () => {
  const { storage, tabs: [a, b], queue, flush } = sharedTabs(2);
  interleaveOnce(a.area, 'setItem', 'before', () => {
    assert.equal(listen(b.store, 3).saved, true);
  });
  assert.equal(listen(a.store, 3).saved, true);
  assert.equal(listen(a.store, 2).saved, true);
  b.store.reload();
  b.store.reload();
  assert.equal(b.store.recordRound({ level: 1, activity: 'context', stars: 2, completed: true }).saved, true);
  assert.equal(b.store.setSetting('reduceMotion', true).saved, true);
  const first = queue.shift();
  flush(true);
  first();
  first();
  flush();
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 4, stars: 10, best: { 'L1:listen': 3, 'L1:context': 2 },
    met: [...STARTING_FRIENDS, 'saebyeok', 'doram', 'podong'],
    unlocked: ['saebyeok', 'doram', 'podong'], fresh: ['saebyeok', 'doram', 'podong'],
    settings: { sound: true, reduceMotion: true }
  });
});

test('세 탭이 같은 옛 합계에서 출발해도 여러 판·설정·친구 확인이 합쳐지고 더 쓰지 않아요', () => {
  const { storage, tabs: [a, b, c], queue, flush } = sharedTabs(3);
  listen(a.store, 3);
  flush();
  interleaveOnce(a.area, 'setItem', 'before', () => {
    interleaveOnce(b.area, 'setItem', 'before', () => {
      assert.equal(listen(c.store, 3).saved, true);
      assert.equal(c.store.markSeen('saebyeok').saved, true);
      assert.equal(c.store.setSetting('sound', false).saved, true);
    });
    assert.equal(b.store.recordRound({ level: 1, activity: 'match', stars: 3, completed: true }).saved, true);
    assert.equal(b.store.setSetting('reduceMotion', true).saved, true);
  });
  assert.equal(listen(a.store, 1).saved, true);
  const repeat = queue.slice();
  flush(true);
  const settled = storage.getItem(KEY);
  repeat.forEach(notify => notify());
  assert.equal(storage.getItem(KEY), settled);
  assert.equal(queue.length, 0);
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 4, stars: 10, best: { 'L1:listen': 3, 'L1:match': 3 },
    met: [...STARTING_FRIENDS, 'saebyeok', 'doram', 'podong'],
    unlocked: ['saebyeok', 'doram', 'podong'], fresh: ['doram', 'podong'],
    settings: { sound: false, reduceMotion: true }
  });
});

test('독립 탭에서 설정과 친구 확인이 덮인 경우에도 누락된 변경만 복구해요', () => {
  for (const change of [store => store.setSetting('sound', false), store => store.markSeen('saebyeok')]) {
    const storage = memoryStorage();
    listen(SWProgress.create(storage), 3);
    const first = browserTab(storage);
    const second = browserTab(storage);
    const base = storage.getItem(KEY);
    let earlier;
    interleaveOnce(first.area, 'setItem', 'before', () => {
      change(second.store);
      earlier = storage.getItem(KEY);
    });
    listen(first.store, 3);
    const later = storage.getItem(KEY);
    second.notify(earlier, later);
    first.notify(base, earlier);
    const reference = SWProgress.create(memoryStorage(base));
    change(reference);
    listen(reference, 3);
    assert.deepEqual(SWProgress.create(storage).get(), reference.get());
  }
});

test('이전 판의 알림이 늦거나 중복돼도 초기화한 기록이나 사용자가 되돌린 설정을 복구하지 않아요', () => {
  const storage = memoryStorage();
  const tab = browserTab(storage);
  const other = SWProgress.create(storage);
  listen(other, 3);
  const previous = storage.getItem(KEY);
  tab.store.reset();
  listen(tab.store, 3);
  const restarted = storage.getItem(KEY);
  tab.notify(null, previous);
  assert.equal(storage.getItem(KEY), restarted);
  assert.deepEqual(SWProgress.create(storage).get(), JSON.parse(previous));
  tab.store.setSetting('sound', false);
  const muted = storage.getItem(KEY);
  other.setSetting('sound', true);
  const unmuted = storage.getItem(KEY);
  tab.notify(muted, unmuted);
  assert.equal(storage.getItem(KEY), unmuted);
  listen(tab.store, 1);
  const completed = storage.getItem(KEY);
  other.reset();
  tab.notify(completed, null);
  assert.equal(storage.getItem(KEY), null);
});

test('독립 탭의 초기화가 마지막 읽기 뒤에 끼면 이전 기록 없이 이번 판만 저장해요', () => {
  const storage = memoryStorage();
  const first = browserTab(storage);
  const second = browserTab(storage);
  listen(first.store, 3);
  first.store.setSetting('sound', false);
  const previous = storage.getItem(KEY);
  interleaveOnce(first.area, 'setItem', 'before', () => second.store.reset());
  listen(first.store, 1);
  first.notify(previous, null);
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, stars: 1, rounds: 1, best: { 'L1:listen': 1 }
  });
});

test('초기화가 쓰기 사이에 끼면 초기화 직전의 추가 판은 지우고 이후 양쪽에서 얻은 별만 합쳐요', () => {
  for (const reverse of [false, true]) {
    for (const afterReset of [false, true]) {
      const { storage, tabs: [a, b], queue, flush } = sharedTabs(2);
      assert.equal(listen(a.store, 3).saved, true);
      assert.equal(a.store.setSetting('sound', false).saved, true);
      flush();
      interleaveOnce(a.area, 'setItem', 'before', () => {
        assert.equal(listen(b.store, 2).saved, true);
        assert.equal(b.store.reset(b.store.get()).saved, true);
        if (afterReset) {
          assert.equal(b.store.recordRound({ level: 2, activity: 'context', stars: 2, completed: true }).saved, true);
        }
      });
      assert.equal(listen(a.store, 1).saved, true);
      assert.equal(a.store.setSetting('reduceMotion', true).saved, true);
      assert.equal(a.store.recordRound({ level: 1, activity: 'flash', completed: true }).saved, true);
      const repeat = queue.slice();
      flush(reverse);
      const settled = storage.getItem(KEY);
      repeat.reverse().forEach(notify => notify());
      assert.equal(queue.length, 0);
      assert.equal(storage.getItem(KEY), settled);
      const unlocked = afterReset ? ['saebyeok'] : [];
      const best = { 'L1:listen': 1, 'L1:flash': 1 };
      if (afterReset) best['L2:context'] = 2;
      assert.deepEqual(SWProgress.create(storage).get(), {
        ...INITIAL, rounds: afterReset ? 3 : 2, stars: afterReset ? 4 : 2, best,
        met: [...STARTING_FRIENDS, ...unlocked], fresh: unlocked, unlocked,
        settings: { sound: true, reduceMotion: true }
      });
    }
  }
});

test('세 번째 탭에 초기화 복구 알림이 다시 와도 교사가 지운 판은 되살아나지 않아요', () => {
  const { storage, tabs: [a, teacher, c], queue, flush } = sharedTabs(3);
  interleaveOnce(a.area, 'setItem', 'before', () => {
    assert.equal(listen(c.store, 3).saved, true);
    const asked = teacher.store.reload();
    assert.equal(asked.stars, 3);
    assert.equal(teacher.store.reset(asked).saved, true);
  });
  assert.equal(listen(a.store, 1).saved, true);
  // 교사 탭이 세 번째 탭의 첫 알림을 먼저 받아 덮인 초기화를 복구한다.
  queue.splice(1, 1)[0]();
  flush();
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 1, stars: 1, best: { 'L1:listen': 1 }
  });
});

test('확인한 합계에서 빠진 판은 이후 활동이 없어도 초기화 기준 뒤의 한 판으로 보존해요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, b, teacher], flush } = sharedTabs(3);
    interleaveOnce(a.area, 'setItem', 'before', () => {
      assert.equal(listen(b.store, 3).saved, true);
    });
    assert.equal(listen(a.store, 1).saved, true);
    const asked = teacher.store.reload();
    assert.equal(asked.stars, 1);
    assert.equal(teacher.store.reset(asked).saved, true);
    flush(reverse);
    assert.deepEqual(SWProgress.create(storage).get(), {
      ...INITIAL, rounds: 1, stars: 3, best: { 'L1:listen': 3 },
      met: [...STARTING_FRIENDS, 'saebyeok'], unlocked: ['saebyeok'], fresh: ['saebyeok']
    });
  }
});

test('두 번 연속 초기화한 직후에 저장된 판도 알림 순서에 관계없이 한 번만 남아요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, b], flush } = sharedTabs(2);
    listen(a.store, 3);
    flush();
    interleaveOnce(a.area, 'setItem', 'before', () => {
      assert.equal(b.store.reset(b.store.reload()).saved, true);
      assert.equal(b.store.reset(b.store.get()).saved, true);
    });
    assert.equal(listen(a.store, 1).saved, true);
    flush(reverse);
    assert.deepEqual(SWProgress.create(storage).get(), {
      ...INITIAL, rounds: 1, stars: 1, best: { 'L1:listen': 1 }
    });
  }
});

test('교사의 마지막 재확인과 setItem 사이에 저장한 같은 작성자의 새 판과 설정을 보존해요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, teacher], queue, flush } = sharedTabs(2);
    listen(a.store, 3);
    a.store.markSeen('saebyeok');
    a.store.setSetting('reduceMotion', true);
    flush();
    const asked = teacher.store.reload();
    interleaveOnce(teacher.area, 'setItem', 'before', () => {
      assert.equal(a.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved, true);
      assert.equal(a.store.setSetting('sound', false).saved, true);
    });
    assert.equal(teacher.store.reset(asked).saved, true);
    // 초기화 알림보다 이후의 저장값을 먼저 읽어도 기준을 알 수 있어야 한다.
    assert.equal(listen(teacher.store, 1).saved, true);
    a.store.reload();
    a.store.reload();
    const repeat = queue.slice();
    flush(reverse);
    const settled = storage.getItem(KEY);
    repeat.forEach(notify => notify());
    assert.equal(queue.length, 0);
    assert.equal(storage.getItem(KEY), settled);
    assert.deepEqual(SWProgress.create(storage).get(), {
      ...INITIAL, rounds: 2, stars: 3, best: { 'L2:match': 2, 'L1:listen': 1 },
      met: [...STARTING_FRIENDS, 'saebyeok'], unlocked: ['saebyeok'], fresh: ['saebyeok'],
      settings: { sound: false, reduceMotion: false }
    });
  }
});

test('세 탭이 초기화 직후 두 판을 연달아 덮어도 무작위 알림 순서마다 세 판·별 여섯 개가 남아요', () => {
  for (let seed = 1; seed <= 32; seed++) {
    const { storage, tabs: [a, b, teacher], queue, flush } = sharedTabs(3);
    listen(a.store, 3);
    flush();
    interleaveOnce(b.area, 'setItem', 'before', () => {
      interleaveOnce(a.area, 'setItem', 'before', () => {
        assert.equal(teacher.store.reset(teacher.store.reload()).saved, true);
      });
      assert.equal(a.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved, true);
    });
    assert.equal(b.store.recordRound({ level: 1, activity: 'context', stars: 3, completed: true }).saved, true);
    assert.equal(listen(teacher.store, 1).saved, true);
    let random = seed;
    for (let i = 0; queue.length; i++) {
      assert.ok(i < 100, '알림 처리가 끝나야 해요');
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      queue.splice(random % queue.length, 1)[0]();
    }
    const expected = {
      ...INITIAL, rounds: 3, stars: 6, best: { 'L1:listen': 1, 'L2:match': 2, 'L1:context': 3 },
      met: [...STARTING_FRIENDS, 'saebyeok', 'doram'], unlocked: ['saebyeok', 'doram'], fresh: ['saebyeok', 'doram']
    };
    assert.deepEqual(SWProgress.create(storage).get(), expected, 'seed=' + seed);
    for (const tab of [a, b, teacher]) assert.deepEqual(JSON.parse(JSON.stringify(tab.store.reload())), expected);
  }
});

test('두 번째 확인 초기화를 넘어 첫 세대의 밀린 판을 다시 적용하지 않아요', () => {
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const { storage, tabs: [a, teacher], queue, flush } = sharedTabs(2);
    listen(a.store, 3);
    flush();
    interleaveOnce(a.area, 'setItem', 'before', () => {
      assert.equal(teacher.store.reset(teacher.store.reload()).saved, true);
    });
    assert.equal(a.store.recordRound({ level: 2, activity: 'listen', stars: 1, completed: true }).saved, true);
    assert.equal(teacher.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved, true);
    const asked = teacher.store.reload();
    assert.equal(asked.rounds, 1);
    assert.equal(teacher.store.reset(asked).saved, true);
    const [first, student, game, second] = queue.splice(0);
    for (const idx of order) [first, game, second][idx]();
    student();
    flush();
    assert.deepEqual(SWProgress.create(storage).get(), INITIAL, 'order=' + order);
  }
});

test('두 번의 초기화가 끝난 다음에 실제로 쓴 한 판만 남고 그 전에 지운 판은 돌아오지 않아요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, teacher, b], queue, flush } = sharedTabs(3);
    listen(a.store, 3);
    flush();
    interleaveOnce(a.area, 'setItem', 'before', () => {
      assert.equal(teacher.store.reset(teacher.store.reload()).saved, true);
      assert.equal(listen(b.store, 2).saved, true);
      assert.equal(teacher.store.reset(teacher.store.reload()).saved, true);
    });
    assert.equal(a.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved, true);
    const repeat = queue.slice();
    flush(reverse);
    repeat.reverse().forEach(notify => notify());
    flush();
    assert.deepEqual(SWProgress.create(storage).get(), {
      ...INITIAL, rounds: 1, stars: 2, best: { 'L2:match': 2 }
    });
  }
});

test('두 번째 초기화 직후 서로 다른 옛 세대에서 이어 쓴 새 판만 순서와 무관하게 합쳐요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, b, teacher], queue, flush } = sharedTabs(3);
    listen(a.store, 3);
    flush();
    interleaveOnce(a.area, 'setItem', 'before', () => {
      teacher.store.reset(teacher.store.reload());
      interleaveOnce(b.area, 'setItem', 'before', () => teacher.store.reset(teacher.store.reload()));
      assert.equal(listen(b.store, 1).saved, true);
    });
    assert.equal(a.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved, true);
    assert.equal(listen(a.store, 2).saved, true);
    const repeat = queue.slice();
    flush(reverse);
    repeat.reverse().forEach(notify => notify());
    flush();
    assert.deepEqual(SWProgress.create(storage).get(), {
      ...INITIAL, rounds: 3, stars: 5, best: { 'L1:listen': 2, 'L2:match': 2 },
      met: [...STARTING_FRIENDS, 'saebyeok'], unlocked: ['saebyeok'], fresh: ['saebyeok']
    });
  }
});

test('밀린 쓰기를 다시 확인해 지웠다면 다른 탭의 더 높은 세대에서도 그 판을 복구하지 않아요', () => {
  for (const reverse of [false, true]) {
    for (const other of [false, true]) {
      const { storage, tabs: [a, b, teacher], flush } = sharedTabs(3);
      listen(a.store, 1);
      flush();
      interleaveOnce(a.area, 'setItem', 'before', () => {
        teacher.store.reset(teacher.store.reload());
        teacher.store.reset(teacher.store.reload());
      });
      listen(a.store, 3);
      const last = other ? b.store : a.store;
      const asked = last.reload();
      assert.equal(asked.stars, 4);
      assert.equal(last.reset(asked).saved, true);
      flush(reverse);
      assert.deepEqual(SWProgress.create(storage).get(), INITIAL, '다른 교사=' + other + ', 역순=' + reverse);
    }
  }
});

test('두 번 초기화한 뒤에 실제로 쓴 친구 확인과 설정도 다음 판에 반영해요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, teacher], flush } = sharedTabs(2);
    listen(a.store, 3);
    flush();
    interleaveOnce(a.area, 'setItem', 'before', () => {
      teacher.store.reset(teacher.store.reload());
      teacher.store.reset(teacher.store.reload());
    });
    assert.equal(a.store.markSeen('saebyeok').saved, true);
    assert.equal(a.store.setSetting('sound', false).saved, true);
    listen(teacher.store, 3);
    flush(reverse);
    const saved = SWProgress.create(storage).get();
    assert.equal(saved.rounds, 1);
    assert.equal(saved.settings.sound, false);
    assert.deepEqual(saved.fresh, []);
  }
});

test('같은 세대에서 두 교사가 겹쳐 초기화하면 둘 중 한 명이라도 확인한 판은 지워요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, b, student], flush } = sharedTabs(3);
    listen(student.store, 1);
    flush();
    const asked = a.store.reload();
    interleaveOnce(a.area, 'setItem', 'before', () => {
      listen(student.store, 3);
      const more = b.store.reload();
      assert.equal(more.stars, 4);
      assert.equal(b.store.reset(more).saved, true);
    });
    assert.equal(a.store.reset(asked).saved, true);
    // 더 적은 순번의 초기화가 마지막에 쓰인 상태에서 이어 한 새 판은 지우면 안 된다.
    listen(a.store, 2);
    student.store.reload();
    flush(reverse);
    assert.deepEqual(SWProgress.create(storage).get(), {
      ...INITIAL, rounds: 1, stars: 2, best: { 'L1:listen': 2 }
    });
  }
});

test('초기화 기준 뒤에 확인한 친구는 다른 탭의 판이 나중에 합쳐져도 새 표시가 돌아오지 않아요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, b, teacher], flush } = sharedTabs(3);
    listen(teacher.store, 3);
    flush();
    interleaveOnce(teacher.area, 'setItem', 'before', () => {
      assert.equal(listen(a.store, 2).saved, true);
      assert.equal(a.store.markSeen('saebyeok').saved, true);
      assert.equal(listen(b.store, 1).saved, true);
    });
    teacher.store.reset(teacher.store.get());
    a.store.reload();
    flush(reverse);
    const saved = SWProgress.create(storage).get();
    assert.equal(saved.stars, 3);
    assert.deepEqual(saved.unlocked, ['saebyeok']);
    assert.deepEqual(saved.fresh, []);
  }
});

test('초기화 기준 뒤에 효과음을 끄고 다시 켜면 켠 탭의 복구가 먼저여도 켜져 있어요', () => {
  const { storage, tabs: [a, b, teacher], flush } = sharedTabs(3);
  listen(teacher.store, 2);
  flush();
  interleaveOnce(teacher.area, 'setItem', 'before', () => {
    assert.equal(a.store.setSetting('sound', false).saved, true);
    assert.equal(b.store.setSetting('sound', true).saved, true);
  });
  teacher.store.reset(teacher.store.get());
  b.store.reload();
  flush();
  assert.deepEqual(SWProgress.create(storage).get(), INITIAL);
});

test('빈 키를 인자 없이 지운 뒤 양쪽에서 동시에 판과 설정을 저장해도 모두 남아요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, teacher], flush } = sharedTabs(2);
    assert.equal(teacher.store.reset().saved, true);
    interleaveOnce(a.area, 'setItem', 'before', () => teacher.store.setSetting('sound', false));
    assert.equal(listen(a.store, 3).saved, true);
    flush(reverse);
    const saved = SWProgress.create(storage).get();
    assert.equal(saved.rounds, 1);
    assert.equal(saved.stars, 3);
    assert.equal(saved.settings.sound, false);
  }
});

test('설정을 기본값으로 되돌릴 때 다른 탭의 첫 판을 초기화로 오인하지 않아요', () => {
  const storage = memoryStorage();
  SWProgress.create(storage).setSetting('sound', false);
  const first = browserTab(storage);
  const second = browserTab(storage);
  const base = storage.getItem(KEY);
  let earlier;
  interleaveOnce(first.area, 'setItem', 'before', () => {
    listen(second.store, 3);
    earlier = storage.getItem(KEY);
  });
  first.store.setSetting('sound', true);
  const later = storage.getItem(KEY);
  first.notify(base, earlier);
  second.notify(earlier, later);
  const saved = SWProgress.create(storage).get();
  assert.equal(saved.stars, 3);
  assert.equal(saved.rounds, 1);
  assert.equal(saved.settings.sound, true);
  assert.deepEqual(saved.fresh, ['saebyeok']);
});

test('다른 탭의 이전 판과 초기화 알림이 모두 늦어도 초기화 후 같은 점수는 한 번만 세요', () => {
  const storage = memoryStorage();
  const tab = browserTab(storage);
  const other = SWProgress.create(storage);
  listen(other, 3);
  const previous = storage.getItem(KEY);
  other.reset();
  listen(tab.store, 3);
  const restarted = storage.getItem(KEY);
  tab.notify(null, previous);
  tab.notify(previous, null);
  assert.equal(storage.getItem(KEY), restarted);
  assert.deepEqual(SWProgress.create(storage).get(), JSON.parse(previous));
  assert.equal(tab.store.get().rounds, 1);
  assert.equal(tab.store.get().stars, 3);
});

test('초기화가 끝난 뒤 두 탭이 첫 판을 동시에 저장해도 두 판 모두 남아요', () => {
  const storage = memoryStorage();
  const first = browserTab(storage);
  const second = browserTab(storage);
  listen(first.store, 2);
  const previous = storage.getItem(KEY);
  second.notify(null, previous);
  first.store.reset();
  second.notify(previous, null);
  let earlier;
  interleaveOnce(first.area, 'setItem', 'before', () => {
    listen(second.store, 3);
    earlier = storage.getItem(KEY);
  });
  listen(first.store, 1);
  first.notify(null, earlier);
  const saved = SWProgress.create(storage).get();
  assert.equal(saved.rounds, 2);
  assert.equal(saved.stars, 4);
  assert.deepEqual(saved.fresh, ['saebyeok']);
});

test('저장 직후 다른 탭이 초기화하고 같은 결과를 저장해도 초기화 전 판은 더하지 않아요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  const second = SWProgress.create(storage);
  interleaveOnce(storage, 'setItem', 'after', () => {
    second.reset();
    listen(second, 3);
  });

  assert.deepEqual(listen(first, 3), {
    gained: 3, total: 3, newlyUnlocked: ['saebyeok'], best: 3, saved: true
  });
  assert.equal(second.reload().rounds, 1);
  assert.equal(second.get().stars, 3);
  assert.deepEqual(second.get().fresh, ['saebyeok']);
});

test('첫 읽기 뒤 바뀐 최고 기록과 새 친구를 보존하고 확인한 친구는 다시 표시하지 않아요', () => {
  const storage = memoryStorage();
  const tab = { ...storage };
  const first = SWProgress.create(tab);
  const second = SWProgress.create(storage);
  listen(first, 2);
  listen(first, 1);
  interleaveOnce(tab, 'getItem', 'after', () => {
    second.markSeen('saebyeok');
    second.setSetting('sound', false);
    listen(second, 3);
  });

  assert.deepEqual(listen(first, 1), { gained: 1, total: 7, newlyUnlocked: [], best: 3, saved: true });
  assert.deepEqual(second.reload(), {
    ...INITIAL, stars: 7, rounds: 4, best: { 'L1:listen': 3 },
    unlocked: ['saebyeok', 'doram'], fresh: ['doram'], met: [...STARTING_FRIENDS, 'saebyeok', 'doram'],
    settings: { sound: false, reduceMotion: false }
  });
});

test('설정 변경과 친구 확인이 겹쳐도 해당 설정과 확인한 친구만 바꿔요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  const second = SWProgress.create(storage);
  listen(first, 3);
  interleaveOnce(storage, 'setItem', 'before', () => {
    second.setSetting('reduceMotion', true);
    listen(second, 3);
  });
  assert.deepEqual(first.setSetting('sound', false), { saved: true });
  assert.deepEqual(first.get().settings, { sound: false, reduceMotion: true });
  assert.deepEqual(first.get().fresh, ['saebyeok', 'doram']);

  interleaveOnce(storage, 'setItem', 'before', () => {
    second.markSeen('doram');
    second.recordRound({ level: 2, activity: 'match', stars: 3, completed: true });
    listen(second, 1);
  });
  assert.deepEqual(first.markSeen('saebyeok'), { saved: true });
  assert.deepEqual(second.reload(), {
    ...INITIAL, stars: 10, rounds: 4, best: { 'L1:listen': 3, 'L2:match': 3 },
    unlocked: ['saebyeok', 'doram', 'podong'], fresh: ['podong'],
    met: [...STARTING_FRIENDS, 'saebyeok', 'doram', 'podong'],
    settings: { sound: false, reduceMotion: true }
  });
});

test('판 저장 도중 초기화하면 옛 점수·최고 기록·친구·설정 없이 이번 판만 남아요', () => {
  for (const [method, when] of [['getItem', 'after'], ['setItem', 'before']]) {
    const storage = memoryStorage();
    const first = SWProgress.create(storage);
    const second = SWProgress.create(storage);
    listen(first, 3);
    first.setSetting('sound', false);
    let reset;
    interleaveOnce(storage, method, when, () => { reset = second.reset(); });
    const round = listen(first, 1);
    assert.deepEqual(reset, { saved: true, state: INITIAL });
    assert.deepEqual(round, { gained: 1, total: 1, newlyUnlocked: [], best: 1, saved: true });
    assert.deepEqual(second.reload(), { ...INITIAL, stars: 1, rounds: 1, best: { 'L1:listen': 1 } });
  }
});

test('친구 확인을 저장하기 직전에 다른 탭이 초기화하면 삭제된 키를 되살리지 않아요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  const second = SWProgress.create(storage);
  listen(first, 3);
  interleaveOnce(storage, 'setItem', 'before', () => second.reset());
  assert.deepEqual(first.markSeen('saebyeok'), { saved: true, unchanged: true });
  assert.equal(storage.getItem(KEY), null);
  assert.deepEqual(first.get(), INITIAL);
});

test('초기화 직후 다른 탭에서 얻은 별은 초기화한 탭의 다음 저장에도 남아요', () => {
  for (const method of ['removeItem', 'setItem']) {
    const storage = memoryStorage();
    const first = SWProgress.create(storage);
    const second = SWProgress.create(storage);
    listen(first, 2);
    if (method === 'setItem') storage.removeItem = () => { throw new Error('삭제 불가'); };
    interleaveOnce(storage, method, 'after', () => listen(second, 3));
    assert.deepEqual(first.reset(), { saved: true, state: INITIAL });
    assert.deepEqual(listen(first, 1), {
      gained: 1, total: 4, newlyUnlocked: [], best: 3, saved: true
    });
    assert.deepEqual(second.reload(), {
      ...INITIAL, stars: 4, rounds: 2, best: { 'L1:listen': 3 },
      unlocked: ['saebyeok'], fresh: ['saebyeok'], met: [...STARTING_FRIENDS, 'saebyeok']
    });
  }
});

test('변경분을 쓰기 직전에 전용 키를 다시 읽고 초기화와 reload는 한 번씩 읽어요', () => {
  const storage = memoryStorage();
  const calls = [];
  for (const method of ['getItem', 'setItem', 'removeItem']) {
    const original = storage[method];
    storage[method] = (key, value) => {
      assert.equal(key, KEY);
      calls.push(method);
      return original(key, value);
    };
  }
  const store = SWProgress.create(storage);
  calls.length = 0;
  listen(store, 3);
  store.markSeen('saebyeok');
  store.setSetting('reduceMotion', true);
  store.reset();
  store.reload();
  assert.deepEqual(calls, [
    'getItem', 'getItem', 'setItem',
    'getItem', 'getItem', 'setItem',
    'getItem', 'getItem', 'setItem',
    'getItem', 'removeItem', 'getItem'
  ]);
});

test('쓰기 직전 재확인이 막히면 다른 탭의 저장값을 건드리지 않고 현재 판은 메모리에 남겨요', () => {
  const storage = memoryStorage();
  const tab = { ...storage };
  const first = SWProgress.create(tab);
  const second = SWProgress.create(storage);
  listen(first, 2);
  interleaveOnce(tab, 'getItem', 'after', () => {
    listen(second, 3);
    tab.getItem = () => { throw new Error('읽기 차단'); };
  });
  assert.deepEqual(listen(first, 1), {
    gained: 1, total: 3, newlyUnlocked: ['saebyeok'], best: 2, saved: false
  });
  assert.equal(first.get().stars, 3);
  assert.equal(second.reload().stars, 5);
});

test('재확인할 때마다 저장값이 바뀌면 재시도를 끝내고 이번 판은 한 번만 유지해요', () => {
  const storage = memoryStorage();
  const tab = { ...storage };
  const first = SWProgress.create(tab);
  const second = SWProgress.create(storage);
  let reads = 0;
  tab.getItem = key => {
    if (++reads > 10) throw new Error('재시도가 끝나지 않음');
    listen(second, 1);
    return storage.getItem(key);
  };

  const result = listen(first, 2);
  assert.equal(result.saved, false);
  assert.ok(reads > 1 && reads <= 10);
  assert.equal(second.reload().stars, reads);
  assert.equal(result.total, reads + 2);
  assert.equal(first.get().rounds, reads + 1);
  tab.getItem = storage.getItem;
  assert.deepEqual(first.setSetting('sound', false), { saved: true });
  assert.equal(second.reload().stars, reads + 2);
  assert.equal(second.get().rounds, reads + 1);
});

test('reload는 저장값 변경과 삭제를 반영하고 복사본만 반환해요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  const second = SWProgress.create(storage);
  listen(first, 3);
  const copy = second.reload();
  assert.deepEqual(copy, first.get());
  copy.fresh.pop();
  copy.best['L1:listen'] = 1;
  copy.settings.sound = false;
  assert.deepEqual(second.get(), first.get());
  first.reset();
  assert.deepEqual(second.reload(), INITIAL);
  const local = SWProgress.create(null);
  listen(local, 2);
  assert.equal(local.reload().stars, 2);
});

test('쓰기 전 읽기가 막혀도 메모리에 있던 진행과 설정으로 이어 가요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  listen(store, 2);
  store.setSetting('reduceMotion', true);
  storage.getItem = () => { throw new Error('일시적인 읽기 차단'); };
  assert.equal(store.reload().stars, 2);
  const round = listen(store, 1);
  assert.equal(round.saved, false);
  assert.equal(round.total, 3);
  assert.deepEqual(round.newlyUnlocked, ['saebyeok']);
  assert.equal(store.get().settings.reduceMotion, true);
});

test('읽기만 막힌 오래된 탭은 다른 탭의 별을 덮어쓰지 않아요', () => {
  const storage = memoryStorage();
  const first = SWProgress.create(storage);
  const secondStorage = { ...storage };
  const second = SWProgress.create(secondStorage);
  for (let i = 0; i < 4; i++) listen(first, 3);
  const before = storage.getItem(KEY);
  secondStorage.getItem = () => { throw new Error('이 탭은 읽기 차단'); };
  assert.deepEqual(second.setSetting('sound', false), { saved: false });
  assert.equal(listen(second, 3).saved, false);
  assert.deepEqual(second.markSeen('saebyeok'), { saved: false });
  assert.equal(second.get().stars, 3);
  assert.equal(second.get().settings.sound, false);
  assert.deepEqual(second.get().fresh, []);
  assert.equal(storage.getItem(KEY), before);
  assert.equal(first.reload().stars, 12);
  secondStorage.getItem = storage.getItem;
  assert.equal(second.reload().stars, 15);
  assert.equal(second.get().settings.sound, false);
  assert.equal(second.get().fresh.includes('saebyeok'), false);
  assert.equal(storage.getItem(KEY), before);
  assert.equal(second.setSetting('reduceMotion', true).saved, true);
  assert.deepEqual(first.reload(), second.get());
});

test('쓰기가 막힌 탭의 판·설정·친구 확인은 다른 탭의 알림과 reload를 지나 다음 쓰기에 합쳐요', () => {
  for (const browser of [false, true]) {
    const { storage, tabs, flush } = sharedTabs(2);
    const area = browser ? tabs[0].area : { ...storage };
    const a = browser ? tabs[0].store : SWProgress.create(area);
    const b = browser ? tabs[1].store : SWProgress.create(storage);
    const write = area.setItem;
    area.setItem = () => { throw new Error('쓰기 차단'); };
    assert.equal(listen(a, 3).saved, false);
    assert.equal(a.markSeen('saebyeok').saved, false);
    assert.equal(a.setSetting('reduceMotion', true).saved, false);
    assert.equal(b.setSetting('sound', false).saved, true);
    assert.equal(b.recordRound({ level: 2, activity: 'flash', completed: true }).saved, true);
    flush(true);
    assert.equal(a.reload().stars, 4);
    assert.equal(a.reload().rounds, 2);
    assert.equal(a.get().settings.sound, false);
    assert.equal(a.get().settings.reduceMotion, true);
    assert.deepEqual(Array.from(a.get().fresh), []);
    assert.equal(SWProgress.create(storage).get().rounds, 1);
    assert.equal(a.setSetting('reduceMotion', true).saved, false);
    area.setItem = write;
    assert.equal(a.setSetting('sound', true).saved, true);
    flush();
    const expected = {
      ...INITIAL, rounds: 2, stars: 4, best: { 'L1:listen': 3, 'L2:flash': 1 },
      met: [...STARTING_FRIENDS, 'saebyeok'], unlocked: ['saebyeok'],
      settings: { sound: true, reduceMotion: true }
    };
    assert.deepEqual(SWProgress.create(storage).get(), expected);
    assert.deepEqual(JSON.parse(JSON.stringify(b.reload())), expected);
  }
});

test('미저장 판이 있으면 설정이 그대로여도 쓰기 복구 후 그 판까지 저장한 뒤 성공을 알려요', () => {
  const { storage, tabs: [a, b], flush } = sharedTabs(2);
  const write = a.area.setItem;
  a.area.setItem = () => { throw new Error('쓰기 차단'); };
  assert.equal(listen(a.store, 3).saved, false);
  b.store.setSetting('sound', false);
  flush();
  assert.equal(a.store.get().rounds, 1);
  assert.equal(a.store.setSetting('sound', false).saved, false);
  a.area.setItem = write;
  assert.equal(a.store.setSetting('sound', false).saved, true);
  flush();
  assert.equal(SWProgress.create(storage).get().stars, 3);
  assert.equal(b.store.get().rounds, 1);
});

test('처음부터 읽기가 막혔다가 열리면 전에 끝난 초기화 때문에 새 미저장 판을 버리지 않아요', () => {
  const storage = memoryStorage();
  const teacher = browserTab(storage).store;
  for (let i = 0; i < 2; i++) teacher.reset(teacher.reload());
  const a = browserTab({ ...storage, getItem() { throw new Error('읽기 차단'); } });
  assert.equal(listen(a.store, 3).saved, false);
  a.area.getItem = storage.getItem;
  assert.equal(a.store.reload().stars, 3);
  assert.equal(a.store.setSetting('sound', false).saved, true);
  assert.equal(teacher.reload().rounds, 1);
});

test('쓰기 차단이 풀리면 그동안 모은 별도 다음 변경에 함께 저장해요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  listen(store, 1);
  const write = storage.setItem;
  storage.setItem = () => { throw new Error('할당량 초과'); };
  assert.equal(listen(store, 2).saved, false);
  assert.equal(store.setSetting('sound', false).saved, false);
  assert.equal(SWProgress.create(storage).get().stars, 1);
  storage.setItem = write;
  assert.deepEqual(store.markSeen('saebyeok'), { saved: true });
  const saved = SWProgress.create(storage).get();
  assert.equal(saved.stars, 3);
  assert.equal(saved.settings.sound, false);
  assert.deepEqual(saved.fresh, []);
});

test('깨진 JSON과 다른 버전, 읽기 예외에서 기본값으로 복구해요', () => {
  const invalidStorage = [
    memoryStorage('{broken'),
    memoryStorage('null'),
    memoryStorage('[]'),
    memoryStorage('42'),
    memoryStorage(JSON.stringify({ ...INITIAL, version: 2, stars: 10 })),
    { ...memoryStorage(), getItem() { throw new Error('사생활 보호 모드'); } }
  ];
  for (const storage of invalidStorage) {
    const store = SWProgress.create(storage);
    assert.deepEqual(store.get(), INITIAL);
    assert.equal(listen(store, 2).total, 2);
  }
});

test('쓰기 예외와 저장소 없는 환경에서 현재 진행과 설정을 메모리에 유지해요', () => {
  const storage = memoryStorage();
  const deniedStorage = {
    ...storage,
    setItem() { throw new Error('저장 공간 부족'); },
    removeItem() { throw new Error('저장소 접근 금지'); }
  };
  for (const supplied of [null, deniedStorage]) {
    const store = SWProgress.create(supplied);
    assert.deepEqual(listen(store, 2), { gained: 2, total: 2, newlyUnlocked: [], best: 2, saved: false });
    assert.deepEqual(listen(store, 1), {
      gained: 1, total: 3, newlyUnlocked: ['saebyeok'], best: 2, saved: false
    });
    assert.deepEqual(store.setSetting('sound', false), { saved: false });
    assert.equal(store.get().settings.sound, false);
    assert.deepEqual(store.markSeen('saebyeok'), { saved: false });
    assert.deepEqual(store.get().fresh, []);
    assert.deepEqual(store.reset(), { saved: false, state: INITIAL });
    assert.deepEqual(store.get(), INITIAL);
  }
  assert.deepEqual(storage.keys(), []);
});

test('저장 데이터에서 개인정보와 문턱에 도달하지 않은 해금 기록을 빼요', () => {
  const storage = memoryStorage(JSON.stringify({
    ...INITIAL, stars: 3, rounds: '잘못된 값', name: '임의 사용자', device: '임의 기기',
    best: JSON.parse('{"L1:listen":2,"L2:match":7,"L1:custom":1,"__proto__":{"name":"임의 사용자"}}'),
    met: ['임의 사용자'], unlocked: ['saebyeok', 'saebyeok', 'badami', '임의 사용자'],
    fresh: ['badami', 'saebyeok', '임의 사용자'],
    settings: { sound: false, reduceMotion: '잘못된 값', device: '임의 기기' }
  }));
  const store = SWProgress.create(storage);
  assert.deepEqual(store.get(), {
    ...INITIAL, stars: 3, best: { 'L1:listen': 2 },
    met: [...STARTING_FRIENDS, 'saebyeok'], unlocked: ['saebyeok'], fresh: ['saebyeok'],
    settings: { sound: false, reduceMotion: false }
  });
  store.setSetting('reduceMotion', true);
  assert.deepEqual(JSON.parse(storage.getItem(KEY)), store.get());
});

test('허용된 두 설정의 불리언만 저장해요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  assert.deepEqual(store.setSetting('name', '임의 사용자'), { saved: false });
  store.setSetting('constructor', true);
  store.setSetting('__proto__', true);
  store.setSetting('sound', 'false');
  store.setSetting('reduceMotion', 1);
  assert.deepEqual(storage.keys(), []);
  assert.deepEqual(store.get().settings, INITIAL.settings);

  assert.deepEqual(store.setSetting('sound', false), { saved: true });
  assert.deepEqual(store.setSetting('reduceMotion', true), { saved: true });
  assert.deepEqual(SWProgress.create(storage).get().settings, { sound: false, reduceMotion: true });
});

test('1·2회차 저장 형식의 기존 합계를 한 번만 이어받고 읽을 때는 변환본을 쓰지 않아요', () => {
  const legacy = {
    ...INITIAL, rounds: 4, stars: 8, best: { 'L2:flash': 1, 'L1:listen': 3 },
    met: [...STARTING_FRIENDS, 'saebyeok', 'doram'], unlocked: ['saebyeok', 'doram'], fresh: ['doram'],
    settings: { sound: false, reduceMotion: true }
  };
  const raw = JSON.stringify(legacy);
  const { storage, tabs: [a, b], flush } = sharedTabs(2, raw);
  assert.deepEqual(JSON.parse(JSON.stringify(a.store.get())), legacy);
  assert.equal(storage.getItem(KEY), raw);
  interleaveOnce(a.area, 'setItem', 'before', () => {
    assert.equal(b.store.recordRound({ level: 2, activity: 'match', stars: 2, completed: true }).saved, true);
  });
  assert.equal(listen(a.store, 1).saved, true);
  assert.equal(a.store.markSeen('doram').saved, true);
  flush(true);
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...legacy, rounds: 6, stars: 11, best: { ...legacy.best, 'L2:match': 2 },
    met: [...legacy.met, 'podong'], unlocked: [...legacy.unlocked, 'podong'], fresh: ['podong']
  });
});

test('예전 저장에서 빠진 해금은 설정 알림으로 앞당기지 않고 다음 완료 판에서 알려 줘요', () => {
  const legacy = {
    ...INITIAL, rounds: 5, stars: 13, best: { 'L1:listen': 3 },
    met: [...STARTING_FRIENDS, 'saebyeok'], unlocked: ['saebyeok']
  };
  const { storage, tabs: [a, b], flush } = sharedTabs(2, JSON.stringify(legacy));
  assert.equal(a.store.setSetting('sound', false).saved, true);
  flush();
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...legacy, settings: { ...legacy.settings, sound: false }
  });
  assert.deepEqual(Array.from(listen(b.store, 2).newlyUnlocked), ['doram', 'podong', 'huchu']);
  flush();
  assert.deepEqual(SWProgress.create(storage).get().fresh, ['doram', 'podong', 'huchu']);
});

test('한 탭에서 누계가 한 자리를 넘어도 다시 열고 다음 판을 더할 수 있어요', () => {
  const storage = memoryStorage();
  const { store } = browserTab(storage);
  for (let i = 1; i <= 120; i++) {
    assert.equal(listen(store, 3).saved, true);
    if ([11, 12, 35, 36, 120].includes(i)) {
      const reopened = browserTab(storage).store;
      assert.equal(reopened.get().rounds, i);
      assert.equal(reopened.get().stars, i * 3);
      assert.equal(reopened.get().best['L1:listen'], 3);
    }
  }
  assert.equal(listen(browserTab(storage).store, 1).total, 361);
  assert.equal(store.reload().rounds, 121);
});

test('같은 탭의 새로고침은 작성자 번호를 이어 쓰고 실행 중인 탭의 복제본은 새 번호를 써요', () => {
  const storage = memoryStorage();
  const session = memoryStorage();
  const first = browserTab(storage, { session });
  listen(first.store, 1);
  const id = JSON.parse(storage.getItem(KEY)).sync.counts.slice(0, 4);
  first.hide();
  const original = browserTab(storage, { session, navigation: 'reload' });
  listen(original.store, 1);
  assert.equal(JSON.parse(storage.getItem(KEY)).sync.counts, id + '222');
  const copy = memoryStorage();
  for (const key of session.keys()) copy.setItem(key, session.getItem(key));
  const duplicate = browserTab(storage, { session: copy, navigation: 'reload' });
  let overwritten;
  interleaveOnce(original.area, 'setItem', 'before', () => {
    listen(duplicate.store, 2);
    overwritten = storage.getItem(KEY);
  });
  listen(original.store, 3);
  duplicate.notify(overwritten, storage.getItem(KEY));
  const saved = SWProgress.create(storage).get();
  assert.equal(saved.rounds, 4);
  assert.equal(saved.stars, 7);
  assert.equal(original.store.reload().stars, 7);
  assert.deepEqual(storage.keys(), [KEY]);
});

test('종료한 탭의 세션을 복사해 일반 탐색으로 열어도 원래 탭의 새로고침 번호를 쓰지 않아요', () => {
  const storage = memoryStorage();
  const session = memoryStorage();
  const first = browserTab(storage, { session });
  listen(first.store, 1);
  first.hide();
  const copy = memoryStorage();
  for (const key of session.keys()) copy.setItem(key, session.getItem(key));
  const a = browserTab(storage, { session, navigation: 'reload' });
  const b = browserTab(storage, { session: copy, navigation: 'navigate' });
  interleaveOnce(a.area, 'setItem', 'before', () => listen(b.store, 2));
  listen(a.store, 2);
  b.hide();
  assert.equal(SWProgress.create(storage).get().rounds, 3);
});

test('sessionStorage를 열거나 쓸 수 없어도 다른 탭의 판과 합쳐요', () => {
  for (const options of [
    { get session() { throw new Error('접근 거부'); } },
    { session: { ...memoryStorage(), setItem() { throw new Error('쓰기 거부'); } } }
  ]) {
    const storage = memoryStorage();
    const a = browserTab(storage, options);
    const b = browserTab(storage, options);
    interleaveOnce(a.area, 'setItem', 'before', () => listen(b.store, 1));
    assert.equal(listen(a.store, 2).saved, true);
    b.hide();
    assert.equal(SWProgress.create(storage).get().stars, 3);
  }
});

test('내부 누계가 깨져도 검증한 진행을 이어받고 모르는 값은 다시 쓰지 않아요', () => {
  for (const counts of ['잘못된 값', 'base[1,2,0]base[0,0,0]', 'base[1,999,1]', {}, null]) {
    const storage = memoryStorage(JSON.stringify({
      ...INITIAL, rounds: 1, stars: 2, best: { 'L1:listen': 2 },
      sync: { generation: 0, counts, changes: { sound: 0, reduceMotion: 0 }, name: '저장 금지' }
    }));
    const { store } = browserTab(storage);
    assert.equal(listen(store, 1).total, 3);
    assert.equal(store.reload().rounds, 2);
    assert.equal(store.get().best['L1:listen'], 2);
    assert.deepEqual(Array.from(store.get().fresh), ['saebyeok']);
    assert.doesNotMatch(storage.getItem(KEY), /잘못된 값|저장 금지/);
  }
});

test('1년간 하루 세 번 새로 열어 10판씩 해도 전용 키 하나와 20KB 이내로 저장해요', () => {
  const storage = memoryStorage();
  const open = newPageFactory(storage);
  let stars = 0;
  const activities = ['listen', 'flash', 'match', 'context'];
  for (let day = 0; day < 365; day++) {
    let store;
    for (let i = 0; i < 10; i++) {
      if (i === 0 || i === 3 || i === 6) store = open();
      const activity = activities[i % activities.length];
      const score = i % 3 + 1;
      const result = store.recordRound({ level: day % 2 + 1, activity, stars: score, completed: true });
      stars += activity === 'flash' ? 1 : score;
      assert.equal(result.saved, true);
      assert.equal(result.total, stars);
    }
    store.setSetting('sound', day % 2 === 1);
    const raw = storage.getItem(KEY);
    assert.ok(Buffer.byteLength(raw, 'utf8') <= 20 * 1024, (day + 1) + '일째 UTF-8 크기');
    assert.ok(Buffer.byteLength(raw, 'utf16le') <= 20 * 1024, (day + 1) + '일째 UTF-16 크기');
  }
  assert.deepEqual(storage.keys(), [KEY]);
  const saved = SWProgress.create(storage).get();
  assert.equal(saved.rounds, 3650);
  assert.equal(saved.stars, stars);
  assert.equal(Object.keys(saved.best).length, 8);
  assert.deepEqual(saved.unlocked, SWProgress.unlockOrder());
});

test('3년간 매일 열 번 새로 열고 36판 이상인 작성자를 포함해도 진행과 초기화 표시는 20KB 이내예요', () => {
  const storage = memoryStorage();
  const open = newPageFactory(storage);
  let rounds = 0;
  const checkSize = () => {
    const raw = storage.getItem(KEY);
    for (const encoding of ['utf8', 'utf16le']) {
      assert.ok(Buffer.byteLength(raw, encoding) <= 20 * 1024, rounds + '판 ' + encoding);
    }
  };
  for (let n = 0; n < 365 * 3 * 10; n++) {
    const store = open();
    const perLoad = n % 10 === 0 ? 36 : 1;
    for (let i = 0; i < perLoad; i++) {
      const result = listen(store, 3);
      assert.equal(result.saved, true);
      assert.equal(result.total, ++rounds * 3);
    }
    if (n === 0) assert.match(JSON.parse(storage.getItem(KEY)).sync.counts, /\[36,108,36\]/);
    checkSize();
  }
  const teacher = browserTab(storage).store;
  assert.equal(teacher.get().rounds, rounds);
  assert.equal(teacher.get().stars, 3 * rounds);
  assert.deepEqual(Array.from(teacher.get().unlocked), SWProgress.unlockOrder());
  assert.equal(teacher.reset(teacher.get()).saved, true);
  checkSize();
  assert.deepEqual(storage.keys(), [KEY]);
  assert.deepEqual(SWProgress.create(storage).get(), INITIAL);
});

test('압축을 거친 뒤 예전 알림이 반복돼도 잠들었던 탭의 새 판만 한 번 더해요', () => {
  const storage = memoryStorage();
  const open = newPageFactory(storage);
  const sleeping = browserTab(storage);
  listen(sleeping.store, 3);
  const stale = storage.getItem(KEY);
  for (let i = 0; i < 160; i++) listen(open(), 2);
  const current = storage.getItem(KEY);
  sleeping.notify(null, stale);
  sleeping.notify(stale, current);
  assert.equal(listen(sleeping.store, 1).total, 324);
  sleeping.notify(null, stale);
  assert.equal(SWProgress.create(storage).get().rounds, 162);
  const teacher = browserTab(storage).store;
  teacher.reset(teacher.get());
  sleeping.notify(stale, current);
  assert.deepEqual(SWProgress.create(storage).get(), INITIAL);
});

test('누계 묶음이 바뀌는 쓰기와 초기화가 겹쳐도 마지막 한 판을 남겨요', () => {
  const storage = memoryStorage();
  const a = browserTab(storage);
  for (let i = 0; i < 256; i++) listen(a.store, 3);
  const teacher = browserTab(storage);
  const before = storage.getItem(KEY);
  let reset;
  interleaveOnce(a.area, 'setItem', 'before', () => {
    teacher.store.reset(teacher.store.reload());
    reset = storage.getItem(KEY);
  });
  assert.equal(listen(a.store, 1).saved, true);
  const after = storage.getItem(KEY);
  teacher.notify(reset, after);
  a.notify(before, reset);
  a.notify(before, reset);
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 1, stars: 1, best: { 'L1:listen': 1 }
  });
});

test('압축 직전 값을 함께 읽은 두 탭의 판은 오래된 알림과 합쳐도 한 번씩만 남아요', () => {
  const storage = memoryStorage();
  const open = newPageFactory(storage);
  for (let i = 0; i < 32; i++) listen(open(), 2);
  const before = storage.getItem(KEY);
  const a = browserTab(storage);
  const b = browserTab(storage);
  let overwritten;
  interleaveOnce(a.area, 'setItem', 'before', () => {
    listen(b.store, 3);
    overwritten = storage.getItem(KEY);
  });
  listen(a.store, 1);
  const after = storage.getItem(KEY);
  b.notify(overwritten, after);
  a.notify(before, overwritten);
  b.notify(overwritten, after);
  assert.equal(a.store.reload().rounds, 34);
  assert.equal(b.store.reload().stars, 68);
});

test('덮인 판의 알림을 세 번의 압축 뒤에 받아도 빠진 판만 한 번 합쳐요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, b], flush } = sharedTabs(2);
    listen(a.store, 2);
    flush();
    interleaveOnce(b.area, 'setItem', 'before', () => listen(a.store, 3));
    for (let i = 0; i < 770; i++) listen(b.store, 1);
    assert.equal(a.store.reload().rounds, 771);
    flush(reverse, 1000);
    const saved = SWProgress.create(storage).get();
    assert.equal(saved.rounds, 772);
    assert.equal(saved.stars, 775);
    assert.deepEqual(saved.best, { 'L1:listen': 3 });
  }
});

test('압축 알림보다 교사 확인이 먼저 와도 합계에서 빠졌던 판만 복원해요', () => {
  for (const reverse of [false, true]) {
    const { storage, tabs: [a, b], flush } = sharedTabs(2);
    listen(a.store, 2);
    flush();
    interleaveOnce(b.area, 'setItem', 'before', () => listen(a.store, 3));
    for (let i = 0; i < 770; i++) listen(b.store, 1);
    const asked = b.store.get();
    assert.equal(asked.rounds, 771);
    assert.equal(b.store.reset(asked).saved, true);
    flush(reverse, 1000);
    const saved = SWProgress.create(storage).get();
    assert.equal(saved.rounds, 1);
    assert.equal(saved.stars, 3);
    assert.deepEqual(saved.best, { 'L1:listen': 3 });
  }
});

test('교사의 확인 뒤 똑같은 점수로 다시 시작한 다른 세대도 충돌로 알려요', () => {
  const { storage, tabs: [teacher, a], flush } = sharedTabs(2);
  listen(a.store, 3);
  flush();
  const asked = teacher.store.get();
  a.store.reset(a.store.get());
  listen(a.store, 3);
  assert.deepEqual(teacher.store.reload(), asked);
  const result = teacher.store.reset(asked);
  assert.equal(result.saved, false);
  assert.equal(result.conflict, true);
  assert.equal(SWProgress.create(storage).get().rounds, 1);
});

test('M1: 교사가 확인한 뒤 다른 탭이 쓴 판·새 표시·설정이 있으면 지우지 않고 최신값을 알려요', () => {
  for (const change of [store => listen(store, 3), store => store.markSeen('saebyeok'),
    store => store.setSetting('sound', false), store => store.setSetting('reduceMotion', true)]) {
    const storage = memoryStorage();
    const teacher = SWProgress.create(storage);
    listen(teacher, 3);
    const asked = teacher.get();
    const student = SWProgress.create(storage);
    assert.equal(change(student).saved, true);
    const raw = storage.getItem(KEY);
    const latest = student.get();
    assert.deepEqual(teacher.reset(asked), { saved: false, conflict: true, state: latest });
    assert.deepEqual(teacher.get(), latest);
    assert.equal(storage.getItem(KEY), raw);
    assert.deepEqual(teacher.reset(latest), { saved: true, state: INITIAL });
    assert.deepEqual(student.reload(), INITIAL);
  }
});

test('M1: 판·별·최고 기록·met·해금·fresh·설정을 모두 비교하고 최고 기록의 키 순서는 무시해요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  store.recordRound({ level: 2, activity: 'match', stars: 3, completed: true });
  listen(store, 3);
  const raw = storage.getItem(KEY);
  const latest = store.get();
  for (const edit of [
    s => { s.stars--; }, s => { s.rounds++; }, s => { s.best['L1:listen']--; },
    s => { delete s.best['L2:match']; }, s => { s.met.pop(); }, s => { s.unlocked.pop(); },
    s => { s.fresh.shift(); }, s => { s.settings.sound = false; }, s => { s.settings.reduceMotion = true; }
  ]) {
    const asked = store.get();
    edit(asked);
    assert.deepEqual(store.reset(asked), { saved: false, conflict: true, state: latest });
    assert.equal(storage.getItem(KEY), raw);
  }
  const reordered = { ...latest, best: { 'L1:listen': 3, 'L2:match': 3 } };
  assert.deepEqual(store.reset(reordered), { saved: true, state: INITIAL });
});

test('M1: 확인 후 삭제 직전의 재읽기에서 다른 탭이 들어오거나 읽기가 막히면 삭제하지 않아요', () => {
  const storage = memoryStorage();
  const teacher = SWProgress.create(storage);
  const student = SWProgress.create(storage);
  const asked = teacher.get();
  interleaveOnce(storage, 'getItem', 'after', () => listen(student, 3));
  assert.deepEqual(teacher.reset(asked), { saved: false, conflict: true, state: student.get() });
  const raw = storage.getItem(KEY);
  const snapshot = teacher.get();
  const read = storage.getItem;
  storage.getItem = () => { throw new Error('읽기 차단'); };
  assert.deepEqual(teacher.reset(snapshot), { saved: false, state: snapshot });
  assert.deepEqual(teacher.get(), snapshot);
  assert.equal(read(KEY), raw);
});

test('M1: 독립된 탭이 확인값을 읽는 동안 새 판을 쓰면 마지막 재확인에서 삭제를 멈춰요', () => {
  const { storage, tabs: [a, b] } = sharedTabs(2);
  const asked = a.store.get();
  interleaveOnce(a.area, 'getItem', 'after', () => listen(b.store, 3));
  const result = a.store.reset(asked);
  assert.equal(result.saved, false);
  assert.equal(result.conflict, true);
  assert.equal(result.state.stars, 3);
  assert.equal(SWProgress.create(storage).get().rounds, 1);
});

test('브라우저에서 새 값 쓰기만 막혀도 초기화는 전용 키를 지울 수 있어요', () => {
  const storage = memoryStorage();
  const { store, area } = browserTab(storage);
  listen(store, 3);
  area.setItem = () => { throw new Error('용량 초과'); };
  assert.equal(store.reset().saved, true);
  assert.equal(storage.getItem(KEY), null);
  assert.deepEqual(SWProgress.create(storage).get(), INITIAL);
});

test('브라우저에서도 인자 없는 초기화는 키를 지우고 새로 연 탭의 첫 판을 이어받아요', () => {
  const storage = memoryStorage();
  const teacher = browserTab(storage);
  listen(teacher.store, 3);
  const old = storage.getItem(KEY);
  assert.equal(teacher.store.reset().saved, true);
  assert.equal(storage.getItem(KEY), null);
  const child = browserTab(storage);
  assert.equal(listen(child.store, 1).saved, true);
  const fresh = storage.getItem(KEY);
  teacher.notify(null, fresh);
  teacher.notify(null, old);
  assert.equal(listen(teacher.store, 1).total, 2);
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 2, stars: 2, best: { 'L1:listen': 1 }
  });
});

test('확인 기준을 쓸 수 없는 교사 탭은 키 삭제로 우회해 학생의 판을 지우지 않아요', () => {
  const { storage, tabs: [student, teacher], flush } = sharedTabs(2);
  listen(student.store, 1);
  flush();
  const asked = teacher.store.reload();
  teacher.area.setItem = () => {
    listen(student.store, 3);
    throw new Error('저장 차단');
  };
  let removes = 0;
  const remove = teacher.area.removeItem;
  teacher.area.removeItem = key => { removes++; remove(key); };
  const result = teacher.store.reset(asked);
  assert.equal(result.saved, false);
  assert.equal(removes, 0);
  flush();
  assert.equal(teacher.store.reload().stars, 4);
  assert.equal(SWProgress.create(storage).get().rounds, 2);
});

test('인자 없이 키 삭제로 초기화할 때 쓰기가 겹치거나 삭제 직후 새 판을 시작해도 이번 판만 남아요', () => {
  for (const reverse of [false, true]) {
    for (const when of ['during', 'after', 'newTab']) {
      const { storage, tabs: [a, teacher], flush } = sharedTabs(2);
      assert.equal(listen(when === 'during' ? teacher.store : a.store, 3).saved, true);
      flush();
      teacher.area.setItem = () => { throw new Error('쓰기 차단'); };
      const clear = () => {
        assert.equal(teacher.store.reset().saved, true);
        assert.equal(storage.getItem(KEY), null);
      };
      if (when === 'during') interleaveOnce(a.area, 'setItem', 'before', clear);
      else clear();
      const child = when === 'newTab' ? browserTab(storage) : a;
      assert.equal(listen(child.store, 1).saved, true);
      flush(reverse);
      assert.deepEqual(SWProgress.create(storage).get(), {
        ...INITIAL, rounds: 1, stars: 1, best: { 'L1:listen': 1 }
      }, when + ' reverse=' + reverse);
    }
  }
});

test('비어 있는 키를 지우는 호출과 같은 저장소의 새 쓰기가 겹쳐도 새 판을 잃지 않아요', () => {
  for (const when of ['before', 'after']) {
    const storage = memoryStorage();
    const teacher = SWProgress.create(storage);
    const student = SWProgress.create(storage);
    interleaveOnce(storage, 'removeItem', when, () => listen(student, 3));
    const result = teacher.reset(teacher.get());
    assert.equal(result.saved, when === 'after');
    if (when === 'before') assert.equal(result.conflict, true);
    assert.equal(SWProgress.create(storage).get().stars, 3);
  }
});

test('삭제 뒤에 이미 두 탭이 판을 저장했다면 늦은 삭제 알림도 새 누계 위에서 처리해요', () => {
  const { storage, tabs: [a, teacher, c], queue, flush } = sharedTabs(3);
  listen(a.store, 3);
  flush();
  const context = stars => c.store.recordRound({ level: 1, activity: 'context', stars, completed: true });
  interleaveOnce(a.area, 'setItem', 'before', () => {
    assert.equal(teacher.store.reset().saved, true);
    assert.equal(listen(teacher.store, 2).saved, true);
    assert.equal(context(1).saved, true);
  });
  assert.equal(listen(a.store, 1).saved, true);
  queue.splice(1, 1)[0](); // c가 자신의 첫 판을 저장한 뒤에야 키 삭제 알림을 받는다.
  assert.equal(context(3).saved, true);
  flush();
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 4, stars: 7, best: { 'L1:listen': 2, 'L1:context': 3 },
    met: [...STARTING_FRIENDS, 'saebyeok', 'doram'], unlocked: ['saebyeok', 'doram'], fresh: ['saebyeok', 'doram']
  });
});

test('확인 후 초기화한 탭에 이전 별·설정 알림이 역순으로 와도 초기화 뒤에 번 별만 남아요', () => {
  const { storage, tabs: [a, b], flush } = sharedTabs(2);
  assert.equal(listen(a.store, 3).saved, true);
  assert.equal(a.store.setSetting('sound', false).saved, true);
  assert.equal(b.store.reset(b.store.reload()).saved, true);
  assert.equal(listen(b.store, 1).saved, true);
  flush(true);
  assert.deepEqual(SWProgress.create(storage).get(), {
    ...INITIAL, rounds: 1, stars: 1, best: { 'L1:listen': 1 }
  });
});

test('기록 지우기는 전용 키만 제거하고 기본값으로 돌아가요', () => {
  const storage = memoryStorage();
  storage.setItem('other-app', 'keep');
  const store = SWProgress.create(storage);
  listen(store, 3);
  store.setSetting('sound', false);
  const reset = store.reset();
  assert.deepEqual(reset, { saved: true, state: INITIAL });
  reset.state.settings.sound = false;
  reset.state.met.pop();
  assert.deepEqual(store.get(), INITIAL);
  assert.deepEqual(storage.keys(), ['other-app']);
  assert.equal(storage.getItem('other-app'), 'keep');
  assert.deepEqual(SWProgress.create(storage).get(), INITIAL);
});

test('키 삭제만 막히면 기본값을 대신 저장하고 저장 성공을 알려요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  listen(store, 3);
  storage.removeItem = () => { throw new Error('삭제 불가'); };
  assert.deepEqual(store.reset(), { saved: true, state: INITIAL });
  assert.deepEqual(JSON.parse(storage.getItem(KEY)), INITIAL);
});

test('별 20개가 저장된 채 삭제와 쓰기가 모두 막히면 메모리만 초기화하고 실패를 알려요', () => {
  const storage = memoryStorage();
  const store = SWProgress.create(storage);
  for (let i = 0; i < 10; i++) listen(store, 2);
  const before = storage.getItem(KEY);
  assert.equal(JSON.parse(before).stars, 20);
  const calls = [];
  storage.removeItem = () => { calls.push('remove'); throw new Error('삭제 불가'); };
  storage.setItem = () => { calls.push('set'); throw new Error('저장 불가'); };
  assert.deepEqual(store.reset(), { saved: false, state: INITIAL });
  assert.deepEqual(calls, ['remove', 'set']);
  assert.deepEqual(store.get(), INITIAL);
  assert.equal(storage.getItem(KEY), before);
  assert.equal(SWProgress.create(storage).get().stars, 20);
  assert.equal(store.reload().stars, 20);
});

test('연속 첫 시도 정답 3·5·7·10회를 표시하고 실패 또는 초기화 후 다시 세어요', () => {
  const streak = SWProgress.streak();
  assert.deepEqual(streak.hit(false), { count: 0, milestone: 0 });
  const milestones = [0, 0, 3, 0, 5, 0, 7, 0, 0, 10, 0];
  for (const [index, milestone] of milestones.entries()) {
    assert.deepEqual(streak.hit(true), { count: index + 1, milestone });
  }
  assert.deepEqual(streak.hit(false), { count: 0, milestone: 0 });
  assert.deepEqual(streak.hit(true), { count: 1, milestone: 0 });
  assert.deepEqual(streak.hit(true), { count: 2, milestone: 0 });
  assert.deepEqual(SWProgress.streak().hit(true), { count: 1, milestone: 0 });
  streak.reset();
  assert.deepEqual(streak.hit(true), { count: 1, milestone: 0 });
});

test('일반 스크립트 환경에서 시계·난수·저장소 없이 캐릭터와 보상 목록이 맞물려요', () => {
  const sandbox = { Date: undefined, Math: Object.create(Math) };
  sandbox.Math.random = () => assert.fail('별과 도감 순서에 난수를 사용하면 안 됩니다.');
  sandbox.self = sandbox;
  runInNewContext(readFileSync(require.resolve('../js/characters.js'), 'utf8'), sandbox);
  progressScript.runInNewContext(sandbox);
  const chars = sandbox.SWChars;
  const store = sandbox.SWProgress.create(null);
  assert.deepEqual(new Set(store.get().met), new Set(Object.values(chars.CAST)));
  const names = [];
  for (let round = 1; round <= 15; round++) {
    const { total, newlyUnlocked } = listen(store, 3);
    assert.equal(total, round * 3);
    for (const id of newlyUnlocked) {
      const { name } = chars.get(id);
      names.push(name);
      const message = chars.line('result', 'unlock', { name, rng: () => 0 });
      assert.ok(message.text.includes(name));
      assert.equal(message.state, 'happy');
    }
  }
  assert.deepEqual(names, ['새벽', '도람', '포동', '후추', '두실', '두박', '파도롱', '바다미']);
  assert.deepEqual(new Set(store.get().met), new Set(chars.ids));
  assert.equal(store.nextUnlock(), null);
});
