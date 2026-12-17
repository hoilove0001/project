'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const SWData = require('../js/data.js');

const header = 'word,sentence,sentence_ko,distractor1,distractor2,fry_rank,active,note';
const pairList = [['two', 'too'], ['are', 'our'], ['man', 'men'], ['and', 'end']];
const sizes = { flash: 10, listen: 10, match: 4, context: 10 };
const csv = readFileSync(__dirname + '/../words.csv', 'utf8');

function loadRows(...rows) {
  return SWData.loadWords([header, ...rows].join('\n'));
}

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function assertDistinctAndCompatible(words, size, label) {
  assert.equal(words.length, size, label);
  const normalized = new Set(words.map((word) => word.toLowerCase()));
  assert.equal(normalized.size, size, label + ' 중복 단어');
  for (const [first, second] of pairList) {
    assert.ok(!(normalized.has(first) && normalized.has(second)),
      label + ' 혼동 쌍 ' + first + '/' + second);
  }
}

function assertWarning(dataset, rowNumber, word, code) {
  const warning = dataset.warnings.find((item) => item.code === code &&
    item.rowNumber === rowNumber && item.word === word);
  assert.ok(warning, code + ' 경고가 ' + rowNumber + '번째 줄에 있어야 해요.');
  assert.match(warning.message, /[가-힣]/);
}

test('실제 CSV의 레벨별 단어 수와 활동 가능 여부', () => {
  const data = SWData.loadWords(csv);
  assert.deepEqual(SWData.ROUND_SIZE, sizes);
  assert.deepEqual(SWData.CONFUSION_PAIRS, pairList);
  assert.deepEqual([1, 2, 3].map((level) => data.byLevel[level].length), [25, 48, 0]);
  assert.deepEqual(data.warnings, []);
  assert.deepEqual(data.stats, {
    totalRows: 200,
    activeRows: 73,
    inactiveRows: 127,
    ignoredRows: 0,
    duplicateRows: 0,
  });
  for (const level of [1, 2, 3]) {
    const activities = SWData.availability(data, level);
    for (const [activity, need] of Object.entries(sizes)) {
      assert.deepEqual(activities[activity], {
        ok: level < 3,
        count: data.byLevel[level].length,
        usable: data.byLevel[level].length - (level === 2 ? 4 : 0),
        need,
      });
    }
  }
});

test('PRD의 세 문맥 예문에서 단어 전체만 찾아 원래 표기를 보존해요', () => {
  for (const [sentence, word, before, original, after] of [
    ['The dog is big.', 'the', '', 'The', ' dog is big.'],
    ['I have a cat.', 'a', 'I have ', 'a', ' cat.'],
    ['This is his cat.', 'his', 'This is ', 'his', ' cat.'],
  ]) {
    assert.deepEqual(SWData.findWord(sentence, word), [
      { start: before.length, end: before.length + original.length },
    ]);
    assert.deepEqual(SWData.blankSentence(sentence, word), { before, original, after });
  }
});

test('단어 찾기는 아포스트로피를 경계로 보지 않고 문장부호 앞뒤의 일치를 모두 찾아요', () => {
  assert.deepEqual(SWData.findWord("I'm sure; I, i.", 'I'), [
    { start: 10, end: 11 },
    { start: 13, end: 14 },
  ]);
  assert.deepEqual(SWData.findWord("He is o'clock.", 'clock'), []);
});

test('엑셀 UTF-8 BOM과 CRLF, 따옴표 속 쉼표와 한글 해석을 읽어요', () => {
  const data = SWData.loadWords('\uFEFF' + header + '\r\n' +
    'me,"Help me, Mom.","엄마, 저 좀 도와주세요.",or,by,112,Y,\r\n');
  assert.deepEqual(data.entries, [{
    word: 'me',
    sentence: 'Help me, Mom.',
    sentenceKo: '엄마, 저 좀 도와주세요.',
    distractors: ['or', 'by'],
    fryRank: 112,
    note: '',
    level: 1,
    sentenceOk: true,
    contextOk: true,
    rowNumber: 2,
  }]);
});

test('CSV는 LF와 CR, 따옴표 속 줄바꿈과 큰따옴표를 처리해요', () => {
  assert.deepEqual(SWData.parseCSV('word,note\r\rme,"첫 줄\n둘째 ""줄"""\n,\r'), [
    ['word', 'note'],
    ['me', '첫 줄\n둘째 "줄"'],
    ['', ''],
  ]);
});

test('열 순서나 헤더 대소문자가 달라도 읽고, is 뒤 공백을 지워 레벨 1로 분류해요', () => {
  const data = SWData.loadWords(
    ' ACTIVE , Word , sentence_ko , sentence , Note , DISTRACTOR2 , FRY_RANK , distractor1 \n' +
    ' y , is , 커요. , It is big. , 확인 , at , , on ',
  );
  assert.deepEqual(data.warnings, []);
  assert.deepEqual(data.byLevel[1], [{
    word: 'is',
    sentence: 'It is big.',
    sentenceKo: '커요.',
    distractors: ['on', 'at'],
    fryRank: null,
    note: '확인',
    level: 1,
    sentenceOk: true,
    contextOk: true,
    rowNumber: 2,
  }]);
  assert.equal(SWData.levelOf('two'), 2);
  assert.equal(SWData.levelOf('four'), 3);
});

test('빈 줄과 여러 줄 레코드 뒤에도 교사 경고는 실제 CSV 줄을 가리켜요', () => {
  const data = loadRows('', 'me,"Help me.\nWait.",도와주세요.,or,by,,Y,', '',
    ',Wait.,기다려요.,or,by,,Y,');
  assert.equal(data.entries[0].rowNumber, 3);
  assertWarning(data, 6, '', 'EMPTY_WORD');
  assert.equal(data.stats.totalRows, 2);
  assert.equal(data.stats.ignoredRows, 1);
});

test('word 열이 빠진 파일을 읽으면 빈 데이터셋에 경고를 넣어요', () => {
  const data = SWData.loadWords('active,sentence\nY,It is big.');
  assert.deepEqual(data.entries, []);
  assert.deepEqual(data.byLevel, { 1: [], 2: [], 3: [] });
  assert.equal(data.stats.activeRows, 0);
  assert.ok(data.warnings.some((warning) => warning.code === 'MISSING_COLUMN' && /\bword\b/.test(warning.message)));
});

test('PRD 열이 빠지면 헤더 줄에 누락된 열의 이름을 경고해요', () => {
  const columns = header.split(',');
  for (const missing of columns) {
    const csv = '\n' + columns.filter((name) => name !== missing).join(',');
    const { warnings } = SWData.loadWords(csv);
    assert.equal(warnings.length, 1, missing);
    assert.deepEqual(
      { rowNumber: warnings[0].rowNumber, word: warnings[0].word, code: warnings[0].code },
      { rowNumber: 2, word: '', code: 'MISSING_COLUMN' },
      missing
    );
    assert.match(warnings[0].message, new RegExp('\\b' + missing + '\\b'));
  }
});

test('active 열이 없으면 경고하고 단어를 모두 사용해요', () => {
  const data = SWData.loadWords(
    'word,sentence,sentence_ko,distractor1,distractor2,fry_rank,note\n' +
    'is,It is big.,커요.,on,at,5,\n' +
    'I,I like it.,나는 좋아요.,an,a,20,'
  );
  assert.deepEqual(data.entries.map((entry) => entry.word), ['is', 'I']);
  assert.deepEqual(data.stats, {
    totalRows: 2, activeRows: 2, inactiveRows: 0, ignoredRows: 0, duplicateRows: 0,
  });
  assertWarning(data, 1, '', 'MISSING_COLUMN');
  assert.match(data.warnings[0].message, /\bactive\b/);
  assert.equal(data.warnings.length, 1);
});

test('대상 단어가 0회 또는 2회인 예문과 빈 예문은 활동에 맞게 제외해요', () => {
  const data = loadRows(
    'is,My dog looks big.,내 개는 커 보여요.,on,at,,Y,',
    'me,Help me or call me.,나를 도와주세요.,by,up,,Y,',
    'up,,올라가요.,go,at,,Y,',
  );
  for (const entry of data.entries) {
    assert.equal(entry.sentenceOk, false);
    assert.equal(entry.contextOk, false);
  }
  assert.deepEqual(SWData.pool(data, 1, 'flash'), []);
  assert.deepEqual(SWData.pool(data, 1, 'context'), []);
  assert.deepEqual(SWData.pool(data, 1, 'listen'), data.entries);
  assert.deepEqual(SWData.pool(data, 1, 'match'), data.entries);
  assertWarning(data, 2, 'is', 'WORD_NOT_ONCE');
  assertWarning(data, 3, 'me', 'WORD_NOT_ONCE');
  assertWarning(data, 4, 'up', 'NO_SENTENCE');
});

test('active 값이 N이거나 비어 있으면 경고 없이 제외하고 소문자 y는 사용해요', () => {
  const data = loadRows(',,,,,,N,검증을 건너뛸 행', 'me,,,,,,,', 'I,I like it.,나는 좋아요.,an,a,,y,');
  assert.deepEqual(data.entries.map((entry) => entry.word), ['I']);
  assert.deepEqual(data.warnings, []);
  assert.deepEqual(data.stats, {
    totalRows: 3, activeRows: 1, inactiveRows: 2, ignoredRows: 0, duplicateRows: 0,
  });
});

test('대소문자만 다른 중복 단어는 첫 행만 남기고 경고해요', () => {
  const data = loadRows(
    'me,Help me.,나를 도와주세요.,or,by,,Y,첫 행',
    'ME,Call me.,나를 불러요.,or,by,,Y,둘째 행',
  );
  assert.deepEqual(data.entries.map((entry) => entry.note), ['첫 행']);
  assertWarning(data, 3, 'ME', 'DUPLICATE');
  assert.equal(data.stats.duplicateRows, 1);
});

test('문맥 학습에서 빈 보기, 겹치는 보기, 정답과 혼동되는 보기를 제외해요', () => {
  for (const [distractors, code] of [
    [',old', 'DISTRACTOR_EMPTY'],
    ['TWO,old', 'DISTRACTOR_OVERLAP'],
    ['old,OLD', 'DISTRACTOR_OVERLAP'],
    ['CAT,old', 'DISTRACTOR_OVERLAP'],
    ['Too,old', 'DISTRACTOR_CONFUSABLE'],
  ]) {
    const data = loadRows('two,Two cat toys.,고양이 장난감 두 개예요.,' + distractors + ',,Y,');
    assert.equal(data.entries[0].sentenceOk, true);
    assert.equal(data.entries[0].contextOk, false);
    assertWarning(data, 2, 'two', code);
  }
});

test('오답 레벨이 다르거나 해석이 비어도 활동에 계속 사용해요', () => {
  const data = loadRows('is,This is big.,,on,old,,Y,');
  assert.equal(data.entries[0].sentenceOk, true);
  assert.equal(data.entries[0].contextOk, true);
  assertWarning(data, 2, 'is', 'DISTRACTOR_LEVEL');
  assertWarning(data, 2, 'is', 'NO_SENTENCE_KO');
});

test('혼동 쌍 비교는 대소문자와 순서를 무시해요', () => {
  assert.equal(SWData.isConfusable('TWO', 'too'), true);
  assert.equal(SWData.isConfusable('too', 'TWO'), true);
  assert.equal(SWData.isConfusable('two', 'our'), false);
});

test('레벨 2 듣고 고르기, 짝 맞추기, 문맥 학습을 각 1000판 검증해요', () => {
  const data = SWData.loadWords(csv);
  const originalData = JSON.stringify(data);
  const rng = seededRandom(123456789);
  const levelWords = new Set(data.byLevel[2].map((entry) => entry.word));
  const answerPositions = new Set();
  const contextPositions = new Set();

  for (let index = 0; index < 1000; index++) {
    const label = (index + 1) + '판 ';
    const listen = SWData.buildListenRound(data, 2, rng);
    assertDistinctAndCompatible(listen.map(({ answer }) => answer.word), 10, label + '듣기 정답');
    for (const { answer, options } of listen) {
      assertDistinctAndCompatible(options, 3, label + '듣기 보기');
      const answerPosition = options.indexOf(answer.word);
      assert.ok(answerPosition >= 0, label + '듣기 보기에 정답 포함');
      assert.ok(options.every((option) => levelWords.has(option)), label + '듣기 보기 레벨');
      answerPositions.add(answerPosition);
    }

    const match = SWData.buildMatchRound(data, 2, rng);
    assertDistinctAndCompatible(match.map((entry) => entry.word), 4, label + '짝 맞추기');
    assert.ok(match.every((entry) => levelWords.has(entry.word)), label + '짝 맞추기 레벨');

    const context = SWData.buildContextRound(data, 2, rng);
    assertDistinctAndCompatible(context.map(({ entry }) => entry.word), 10, label + '문맥 정답');
    for (const { entry, options, blank } of context) {
      assertDistinctAndCompatible(options, 3, label + '문맥 보기');
      assert.ok(levelWords.has(entry.word) && entry.contextOk, label + '문맥 학습 대상');
      assert.deepEqual(new Set(options), new Set([entry.word, ...entry.distractors]));
      contextPositions.add(options.indexOf(entry.word));
      assert.equal(blank.before + blank.original + blank.after, entry.sentence);
      assert.equal(blank.original.toLowerCase(), entry.word.toLowerCase());
    }
  }

  assert.equal(answerPositions.size, 3);
  assert.equal(contextPositions.size, 3);
  assert.equal(JSON.stringify(data), originalData);
});

test('같은 난수 시드로 네 활동의 출제 순서와 보기를 재현할 수 있어요', () => {
  const data = SWData.loadWords(csv);
  for (const build of [SWData.buildFlashRound, SWData.buildListenRound,
    SWData.buildMatchRound, SWData.buildContextRound]) {
    const first = build(data, 1, seededRandom(91));
    assert.ok(first);
    assert.deepEqual(build(data, 1, seededRandom(91)), first);
    assert.notDeepEqual(build(data, 1, seededRandom(92)), first);
  }
});

test('플래시카드 한 판은 선택한 레벨의 유효한 예문 10개로 구성해요', () => {
  const data = SWData.loadWords(csv);
  const cards = SWData.buildFlashRound(data, 2, seededRandom(42));
  assertDistinctAndCompatible(cards.map((entry) => entry.word), 10, '플래시카드');
  assert.ok(cards.every((entry) => entry.level === 2 && entry.sentenceOk));
});

test('별 기준 A와 B의 구간 경계', () => {
  assert.deepEqual([0, 5, 6, 8, 9, 10].map(SWData.starsA), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 3, 4, 6, 7, 12].map(SWData.starsB), [3, 3, 2, 2, 1, 1]);
});

test('단어가 모자라면 활동을 비활성화하고 문제를 만들지 않아요', () => {
  const data = loadRows('is,It is big.,커요.,on,at,,Y,');
  const rng = () => 0;
  assert.deepEqual(SWData.availability(data, 1), {
    flash: { ok: false, count: 1, usable: 1, need: 10 },
    listen: { ok: false, count: 1, usable: 1, need: 10 },
    match: { ok: false, count: 1, usable: 1, need: 4 },
    context: { ok: false, count: 1, usable: 1, need: 10 },
  });
  assert.equal(SWData.buildFlashRound(data, 1, rng), null);
  assert.equal(SWData.buildListenRound(data, 1, rng), null);
  assert.equal(SWData.buildMatchRound(data, 1, rng), null);
  assert.equal(SWData.buildContextRound(data, 1, rng), null);
});

test('레벨 2 짝 맞추기는 the, his, two, too 중 한 판에 3개를 쓸 수 있어요', () => {
  const data = loadRows('the,,,,,,Y,', 'his,,,,,,Y,', 'two,,,,,,Y,', 'too,,,,,,Y,');
  assert.deepEqual(SWData.availability(data, 2).match, {
    ok: false, count: 4, usable: 3, need: 4,
  });
  assert.equal(SWData.buildMatchRound(data, 2, () => 0), null);
});

test('혼동 쌍을 빼고도 한 판을 채울 수 있을 때만 활동을 열어요', () => {
  const rows = ['two', 'too', 'one', 'can', 'the', 'say', 'out', 'may', 'all', 'new', 'old']
    .map((word) => word + ',' + word + ' is here.,여기 있어요.,did,set,,Y,');
  for (const [activity, build] of [
    ['flash', SWData.buildFlashRound],
    ['listen', SWData.buildListenRound],
    ['match', SWData.buildMatchRound],
    ['context', SWData.buildContextRound],
  ]) {
    const need = sizes[activity];
    const short = loadRows(...rows.slice(0, need));
    assert.deepEqual(SWData.availability(short, 2)[activity], {
      ok: false, count: need, usable: need - 1, need,
    });
    assert.equal(build(short, 2, () => 0), null);

    const enough = loadRows(...rows.slice(0, need + 1));
    assert.deepEqual(SWData.availability(enough, 2)[activity], {
      ok: true, count: need + 1, usable: need, need,
    });
    assert.equal(build(enough, 2, () => 0).length, need);
  }
});
