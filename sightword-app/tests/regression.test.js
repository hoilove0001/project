'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const SWData = require('../js/data.js');

const dataset = SWData.loadWords(readFileSync(join(__dirname, '..', 'words.csv'), 'utf8'));
const seedCount = 256;
const confusionPairs = [['two', 'too'], ['are', 'our'], ['man', 'men'], ['and', 'end']];

test('js/*.js에는 구형 브라우저가 읽지 못하는 널 병합·선택적 연결 문법이 없다', () => {
  const js = join(__dirname, '..', 'js');
  const scripts = readdirSync(js, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'));
  const unsupported = /\?\?|\?\./;
  const commentsOrStrings = /("(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g;
  const violations = [];
  for (const { name } of scripts) {
    const source = readFileSync(join(js, name), 'utf8');
    const code = source.replace(commentsOrStrings, (match, quoted) => quoted || match.replace(/[^\r\n]/g, ' '));
    for (const [index, line] of code.split('\n').entries()) {
      const match = unsupported.exec(line);
      if (match) violations.push(`js/${name}:${index + 1} ${match[0]}`);
    }
  }
  assert.deepEqual(violations, []);
});

function seededRandom(seed) {
  // 이웃한 시드가 서로 다른 시작점에 퍼지도록 섞는다.
  let state = Math.imul(seed, 0x9e3779b1) >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function assertWordGroup(words, size, label) {
  assert.equal(words.length, size, label + ' 개수');
  const normalized = new Set(words.map((word) => word.toLowerCase()));
  assert.equal(normalized.size, size, label + ' 중복 단어');
  for (const [a, b] of confusionPairs) {
    assert.ok(!(normalized.has(a) && normalized.has(b)), label + ' 혼동쌍 ' + a + '/' + b);
  }
}

for (const level of [1, 2]) {
  const levelWords = new Set(dataset.byLevel[level].map((entry) => entry.word));

  test(`레벨 ${level} 듣고 고르기 ${seedCount}개 시드의 정답과 보기`, () => {
    for (let seed = 1; seed <= seedCount; seed++) {
      const label = `레벨 ${level} 듣고 고르기 시드 ${seed}`;
      const round = SWData.buildListenRound(dataset, level, seededRandom(seed));
      assert.ok(Array.isArray(round), label + ' 판 생성');
      assertWordGroup(round.map(({ answer }) => answer.word), 10, label + ' 정답');
      for (const [index, { answer, options }] of round.entries()) {
        const question = `${label} 문제 ${index + 1} (${answer.word})`;
        assertWordGroup(options, 3, question + ' 보기');
        assert.ok(options.includes(answer.word), question + ' 보기에 정답 포함');
        assert.ok(options.every((word) => levelWords.has(word)), question + ' 보기 레벨');
      }
    }
  });

  test(`레벨 ${level} 짝 맞추기 ${seedCount}개 시드의 4쌍`, () => {
    for (let seed = 1; seed <= seedCount; seed++) {
      const label = `레벨 ${level} 짝 맞추기 시드 ${seed}`;
      const round = SWData.buildMatchRound(dataset, level, seededRandom(seed));
      assert.ok(Array.isArray(round), label + ' 판 생성');
      const words = round.map((entry) => entry.word);
      assertWordGroup(words, 4, label);
      assert.ok(words.every((word) => levelWords.has(word)), label + ' 짝 레벨');
    }
  });

  test(`레벨 ${level} 문맥 학습 ${seedCount}개 시드의 정답과 CSV 오답 보기`, () => {
    for (let seed = 1; seed <= seedCount; seed++) {
      const label = `레벨 ${level} 문맥 학습 시드 ${seed}`;
      const round = SWData.buildContextRound(dataset, level, seededRandom(seed));
      assert.ok(Array.isArray(round), label + ' 판 생성');
      assertWordGroup(round.map(({ entry }) => entry.word), 10, label + ' 정답');
      for (const [index, { entry, options }] of round.entries()) {
        const question = `${label} 문제 ${index + 1} (${entry.word})`;
        assert.ok(levelWords.has(entry.word), question + ' 정답 레벨');
        assertWordGroup(options, 3, question + ' 보기');
        assert.deepEqual(new Set(options), new Set([entry.word, ...entry.distractors]),
          question + ' CSV에서 읽은 정답과 오답 보기');
      }
    }
  });
}

test('PRD 6.5 기준 A는 0~5개 1별, 6~8개 2별, 9~10개 3별', () => {
  const expectedByCorrectCount = [1, 1, 1, 1, 1, 1, 2, 2, 2, 3, 3];
  for (const [correct, expected] of expectedByCorrectCount.entries()) {
    assert.equal(SWData.starsA(correct), expected, `첫 시도 정답 ${correct}개`);
  }
});

test('PRD 6.5 기준 B는 0~3회 3별, 4~6회 2별, 7회 이상 1별', () => {
  const expectedByMistakeCount = [3, 3, 3, 3, 2, 2, 2, 1, 1, 1, 1];
  for (const [mistakes, expected] of expectedByMistakeCount.entries()) {
    assert.equal(SWData.starsB(mistakes), expected, `실수 ${mistakes}회`);
  }
  assert.equal(SWData.starsB(100), 1, '실수 100회');
});
