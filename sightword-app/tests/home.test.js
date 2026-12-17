'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const Home = require('../js/home.js');
const SWData = require('../js/data.js');

const dataset = SWData.loadWords(readFileSync(join(__dirname, '..', 'words.csv'), 'utf8'));

test('dayNumber는 같은 날이면 같고 다음 날이면 1 오른다', () => {
  const a = Home.dayNumber(new Date(2026, 11, 17, 0, 5));
  const b = Home.dayNumber(new Date(2026, 11, 17, 23, 55));
  const c = Home.dayNumber(new Date(2026, 11, 18, 0, 1));
  assert.equal(a, b);
  assert.equal(c, a + 1);
  assert.equal(Home.dayNumber('잘못된 날짜'), 0);
});

test('wordOfDay는 예문 있는 단어를 날마다 차례로 고르고, 단어가 없으면 null', () => {
  const day = new Date(2026, 11, 17);
  const next = new Date(2026, 11, 18);
  const first = Home.wordOfDay(dataset.entries, day);
  assert.ok(first && first.sentence);
  const pool = dataset.entries.filter(e => e.sentence);
  assert.equal(pool.indexOf(Home.wordOfDay(dataset.entries, next)), (pool.indexOf(first) + 1) % pool.length);
  assert.equal(Home.wordOfDay([], day), null);
  assert.equal(Home.wordOfDay(null, day), null);
  assert.equal(Home.wordOfDay([{ word: 'go' }], day).word, 'go');
});

test('filterWords는 글자 수로 거르고, 찾는 말로 시작하는 단어를 앞에 둔다', () => {
  const entries = [
    { word: 'and', level: 2 }, { word: 'can', level: 2 }, { word: 'an', level: 1 }, { word: 'is', level: 1 }
  ];
  assert.deepEqual(Home.filterWords(entries, '', 'all').map(e => e.word), ['and', 'can', 'an', 'is']);
  assert.deepEqual(Home.filterWords(entries, '', '1').map(e => e.word), ['an', 'is']);
  assert.deepEqual(Home.filterWords(entries, ' AN ', 'all').map(e => e.word), ['and', 'an', 'can']);
  assert.deepEqual(Home.filterWords(entries, 'an', 2).map(e => e.word), ['and', 'can']);
  assert.deepEqual(Home.filterWords(entries, 'zz', 'all'), []);
  assert.equal(Home.filterWords(dataset.entries, '', 'all').length, dataset.entries.length);
});

test('nextIndex는 지금 번호를 빼고 범위 안에서 고른다', () => {
  for (const roll of [0, 0.2, 0.5, 0.99, 1, -1, NaN]) {
    for (let current = 0; current < 5; current++) {
      const i = Home.nextIndex(5, current, () => roll);
      assert.ok(i >= 0 && i < 5 && i !== current, `roll ${roll} current ${current} → ${i}`);
    }
  }
  assert.equal(Home.nextIndex(0, 0), -1);
  assert.equal(Home.nextIndex(1, 0), 0);
  assert.equal(Home.nextIndex(3, -1, () => 0.99), 2);
});

test('splitSentence는 단어 위치만 강조 조각으로 나눈다', () => {
  const sentence = 'The cat and the dog.';
  const parts = Home.splitSentence(sentence, SWData.findWord(sentence, 'the'));
  assert.deepEqual(parts, [
    { text: 'The', hit: true }, { text: ' cat and ', hit: false }, { text: 'the', hit: true }, { text: ' dog.', hit: false }
  ]);
  assert.equal(parts.map(p => p.text).join(''), sentence);
  assert.deepEqual(Home.splitSentence('', []), []);
  assert.deepEqual(Home.splitSentence('Hi.', [{ start: 2, end: 9 }]), [{ text: 'Hi.', hit: false }]);
});

test('words.csv의 모든 예문은 강조 조각으로 나눠도 원문과 같다', () => {
  for (const e of dataset.entries) {
    const parts = Home.splitSentence(e.sentence, SWData.findWord(e.sentence, e.word));
    assert.equal(parts.map(p => p.text).join(''), e.sentence, e.word);
  }
});

test('tileColor와 countLabel', () => {
  assert.equal(Home.tileColor(0), 'green');
  assert.equal(Home.tileColor(Home.TILE_COLORS.length), 'green');
  assert.equal(Home.tileColor(-1), Home.TILE_COLORS[Home.TILE_COLORS.length - 1]);
  assert.equal(Home.countLabel(73, 73), '단어 73개');
  assert.equal(Home.countLabel(5, 73), '단어 73개 중 5개');
});
