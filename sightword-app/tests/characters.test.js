'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const kit = require('../docs/kit-ref/characters.json');
const chars = require('../js/characters.js');
const characterFile = require.resolve('../js/characters.js');

const poses = ['default', 'happy', 'thinking', 'surprised'];
const cast = {
  start: 'solbami', home: 'solbami', levels: 'solbami', activities: 'solbami',
  flash: 'dalpong', listen: 'borong', match: 'mulbit', context: 'noari',
  result: 'jeomsol', check: 'songul', collection: 'sonamu'
};
const eventStates = {
  enter: 'default', idle: 'default', listening: 'thinking', waiting: 'thinking',
  loading: 'thinking', wrong: 'surprised', missing: 'surprised', novoice: 'surprised',
  correct: 'happy', complete: 'happy', unlock: 'happy', streak: 'happy', tap: 'default'
};

function loadBrowserChars() {
  const context = { self: {} };
  vm.runInNewContext(readFileSync(characterFile, 'utf8'), context, { filename: characterFile });
  return context.self.SWChars;
}

test('일반 스크립트만으로 SWChars를 만들고 외부 데이터 없이 동작한다', () => {
  const browser = loadBrowserChars();
  assert.deepEqual(Array.from(browser.ids), chars.ids);
  assert.equal(browser.src('borong', 'happy'), 'assets/characters/borong-happy-256.webp');
  assert.equal(browser.line('flash', 'enter').id, 'dalpong');
});

test('키트 16종의 순서와 소개·팔레트·네 표정의 동작 및 대체 문구가 원본과 같다', () => {
  assert.equal(new Set(chars.ids).size, 16);
  assert.deepEqual(chars.ids, kit.map(friend => friend.id));
  for (const { id, name, english, species, role, description, palette, states } of kit) {
    const expectedStates = {};
    for (const pose of poses) {
      const { label, action, alt } = states[pose];
      expectedStates[pose] = { label, action, alt };
      assert.equal(chars.alt(id, pose), alt, id + ' ' + pose);
    }
    assert.deepEqual(chars.get(id), {
      id, name, english, species, role, description, palette, states: expectedStates
    });
  }
});

test('모든 표정의 기본 경로, 크기별 경로와 srcset이 키트의 WebP 128개를 가리킨다', () => {
  const paths = new Set();
  for (const { id, states } of kit) {
    assert.equal(chars.src(id), states.default.assets.small);
    assert.equal(chars.alt(id), states.default.alt);
    for (const state of poses) {
      const { small, webp } = states[state].assets;
      assert.equal(chars.src(id, state), small);
      assert.equal(chars.src(id, state, 'sm'), small);
      assert.equal(chars.src(id, state, 'lg'), webp);
      assert.equal(chars.srcset(id, state), small + ' 256w, ' + webp + ' 512w');
      paths.add(chars.src(id, state, 'sm'));
      paths.add(chars.src(id, state, 'lg'));
    }
  }
  assert.equal(paths.size, 128);
});

test('없는 id로는 경로를 만들지 않고 알 수 없는 표정과 크기는 기본값으로 돌린다', () => {
  for (const invalid of ['unknown', '../other', 'constructor', '__proto__', 'toString', '', null, undefined, 0]) {
    assert.equal(chars.get(invalid), null);
    assert.equal(chars.src(invalid, 'happy'), '');
    assert.equal(chars.srcset(invalid, 'thinking'), '');
    assert.equal(chars.alt(invalid, 'surprised'), '');
    assert.equal(chars.src('borong', invalid, 'lg'), 'assets/characters/borong.webp');
    assert.equal(chars.srcset('borong', invalid), chars.srcset('borong', 'default'));
    assert.equal(chars.alt('borong', invalid), chars.get('borong').states.default.alt);
  }
  assert.equal(chars.src('borong', 'happy', 'xl'), 'assets/characters/borong-happy-256.webp');
});

test('11개 화면마다 지정된 담당 친구가 있고 모두 키트에 들어 있다', () => {
  assert.deepEqual(chars.CAST, cast);
  assert.equal(new Set(Object.values(chars.CAST)).size, 8);
  for (const id of Object.values(chars.CAST)) assert.equal(chars.get(id).id, id);
});

test('화면 이벤트를 네 가지 표정에 연결하고 알 수 없는 값은 기본 표정으로 처리한다', () => {
  for (const [event, state] of Object.entries(eventStates)) assert.equal(chars.stateFor(event), state);
  for (const unknown of ['other', '__proto__', 'constructor', undefined, null]) {
    assert.equal(chars.stateFor(unknown), 'default');
    const result = chars.line(unknown, unknown, { rng: () => 0 });
    assert.deepEqual(result, chars.line('start', 'enter', { rng: () => 0 }));
  }
});

test('친구를 누를 때의 표정은 기본 → 기쁨 → 생각 → 놀람 → 기본으로 순환한다', () => {
  let state = 'default';
  for (let step = 1; step <= 8; step++) {
    state = chars.nextPose(state);
    assert.equal(state, poses[step % 4]);
  }
  assert.equal(chars.nextPose('other'), 'default');
});

test('모든 화면·이벤트에서 난수가 같으면 문구가 같고, 40자 이내의 다정한 문구가 2~4개 있다', () => {
  for (const [scene, id] of Object.entries(cast)) {
    for (const [event, state] of Object.entries(eventStates)) {
      const label = scene + '/' + event;
      const variants = new Set();
      for (let i = 0; i < 12; i++) {
        const opts = { rng: () => i / 12, count: 7, name: '파도롱' };
        const result = chars.line(scene, event, opts);
        assert.deepEqual(result, chars.line(scene, event, opts), label);
        const { text } = result;
        assert.deepEqual(result, { id, state, text }, label);
        assert.match(text, /[가-힣]/, label);
        assert.ok(text.length <= 40, label + ' ' + text);
        assert.doesNotMatch(text, /틀렸|틀린|땡|아니야|바보|실패|못했|잘못|혼나|왜 그랬/, label);
        if (event === 'unlock') assert.match(text, /파도롱/, label);
        if (event === 'streak') assert.match(text, /7번/, label);
        variants.add(text);
      }
      assert.ok(variants.size >= 2 && variants.size <= 4, label + ' 문구 수 ' + variants.size);
    }
  }
});

test('탭할 때는 친구별로 소개와 응원을 번갈아 보여 주며 테스트용 난수는 순서를 바꾸지 않는다', () => {
  const browser = loadBrowserChars();
  const scenes = ['start', 'flash', 'listen', 'match', 'context', 'result', 'check', 'collection'];
  const details = ['꼬리', '수첩', '귀', '조개', '편지', '씨앗', '돋보기', '도토리'];
  const intros = scenes.map(scene => browser.line(scene, 'tap').text);
  for (const [i, scene] of scenes.entries()) {
    assert.ok(intros[i].includes(browser.get(cast[scene]).name), scene);
    assert.ok(intros[i].includes(details[i]), scene);
    assert.equal(browser.line(scene, 'tap', { rng: () => 0 }).text, intros[i]);
    const cheer = browser.line(scene, 'tap').text;
    assert.notEqual(cheer, intros[i], scene);
    assert.equal(browser.line(scene, 'tap').text, intros[i]);
    assert.equal(browser.line(scene, 'tap').text, cheer);
  }
  assert.equal(browser.line('home', 'tap', null).text, intros[0]);
  assert.equal(browser.line('levels', 'tap').text, browser.line('start', 'tap', { rng: () => 0.9 }).text);
});

test('시작과 소리 확인 안내는 실제 버튼과 다음 행동을 말한다', () => {
  const first = { rng: () => 0 };
  const second = { rng: () => 0.9 };
  for (const opts of [first, second]) {
    assert.match(chars.line('start', 'enter', opts).text, /‘소리 확인’을 눌러/);
    assert.match(chars.line('start', 'wrong', opts).text, /‘다시 듣기’를 눌러/);
    assert.match(chars.line('home', 'enter', opts).text, /‘시작하기’를 눌러/);
    for (const scene of ['start', 'home']) {
      assert.match(chars.line(scene, 'missing', opts).text, /선생님께 알려|‘words\.csv 파일 고르기’를 눌러/);
    }
  }
  assert.match(chars.line('start', 'idle', first).text, /들렸으면 ‘네’를 눌러/);
  assert.match(chars.line('start', 'idle', second).text, /‘다시 듣기’를 눌러/);
});

test('결과와 도감 문구는 아이의 노력과 화면에서 할 수 있는 행동을 말한다', () => {
  assert.match(chars.line('result', 'tap', { rng: () => 0.9 }).text, /스스로에게 박수를 쳐요/);
  assert.match(chars.line('listen', 'streak', { rng: () => 0, count: 3 }).text, /스스로에게 박수를 쳐요/);
  assert.match(chars.line('collection', 'waiting', { rng: () => 0.9 }).text, /친구 그림을 눌러/);
});

test('연속 정답 수와 이름이 빠지거나 길어도 안내 문구를 온전히 표시한다', () => {
  for (const rng of [() => 0, () => 0.999]) {
    for (const opts of [{}, { count: Number.MAX_SAFE_INTEGER, name: '나'.repeat(80) }]) {
      for (const event of ['streak', 'unlock']) {
        const { text } = chars.line('result', event, { ...opts, rng });
        assert.doesNotMatch(text, /undefined|null|NaN/);
        assert.ok(text.length <= 40, text);
        assert.match(text, /요[.!?]$/);
      }
    }
  }
});
