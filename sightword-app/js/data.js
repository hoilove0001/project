(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SWData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CONFUSION_PAIRS = [['two', 'too'], ['are', 'our'], ['man', 'men'], ['and', 'end']];
  const ROUND_SIZE = { flash: 10, listen: 10, match: 4, context: 10 };
  const CSV_COLUMNS = ['word', 'sentence', 'sentence_ko', 'distractor1', 'distractor2', 'fry_rank', 'active', 'note'];
  const partner = new Map();
  for (const [a, b] of CONFUSION_PAIRS) {
    partner.set(a, b);
    partner.set(b, a);
  }

  // 빈 줄과 따옴표 안의 줄바꿈도 세어 각 행이 시작한 실제 줄 번호를 남긴다.
  function csvRecords(text) {
    const records = [];
    let cells = [];
    let field = '';
    let quoted = false;
    let line = 1;
    let rowNumber = 1;
    let rowStart = text.charCodeAt(0) === 0xfeff ? 1 : 0;

    function finishRow(end) {
      if (end > rowStart) {
        cells.push(field);
        records.push({ rowNumber, cells });
      }
      cells = [];
      field = '';
    }

    for (let i = rowStart; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (c === ',' && !quoted) {
        cells.push(field);
        field = '';
      } else if (c === '\r' || c === '\n') {
        const crlf = c === '\r' && text[i + 1] === '\n';
        if (quoted) field += crlf ? '\r\n' : c;
        else finishRow(i);
        if (crlf) i++;
        line++;
        if (!quoted) {
          rowNumber = line;
          rowStart = i + 1;
        }
      } else {
        field += c;
      }
    }
    finishRow(text.length);
    return records;
  }

  function parseCSV(text) {
    return csvRecords(text).map(record => record.cells);
  }

  function levelOf(word) {
    const length = word.trim().length;
    return length <= 2 ? 1 : length === 3 ? 2 : 3;
  }

  function isConfusable(a, b) {
    return partner.get(a.toLowerCase()) === b.toLowerCase();
  }

  function findWord(sentence, word) {
    const matches = [];
    if (!word) return matches;
    const text = sentence.toLowerCase();
    const target = word.toLowerCase();
    const letter = /[a-z']/;
    let start = text.indexOf(target);
    while (start !== -1) {
      const end = start + target.length;
      if (!letter.test(text.charAt(start - 1)) && !letter.test(text.charAt(end))) {
        matches.push({ start, end });
      }
      start = text.indexOf(target, end);
    }
    return matches;
  }

  function blankSentence(sentence, word) {
    const match = findWord(sentence, word)[0];
    if (!match) return null;
    return {
      before: sentence.slice(0, match.start),
      original: sentence.slice(match.start, match.end),
      after: sentence.slice(match.end)
    };
  }

  function validateEntry(entry, warn) {
    const { word, sentence, sentenceKo, distractors, level } = entry;
    const sentenceOk = findWord(sentence, word).length === 1;
    if (!sentence) warn('NO_SENTENCE', '예문이 비어 있어요.');
    else if (!sentenceOk) warn('WORD_NOT_ONCE', '예문에 대상 단어를 정확히 한 번 써 주세요.');
    if (!sentenceKo) warn('NO_SENTENCE_KO', '한글 해석이 비어 있어요.');

    const present = distractors.filter(Boolean);
    const [first, second] = distractors;
    const overlap = (first && first.toLowerCase() === second.toLowerCase()) ||
      present.some(d => d.toLowerCase() === word.toLowerCase() || findWord(sentence, d).length > 0);
    const confusable = present.some(d => isConfusable(word, d)) || isConfusable(first, second);
    if (present.length < 2) warn('DISTRACTOR_EMPTY', '오답 보기 두 칸을 모두 채워 주세요.');
    if (overlap) warn('DISTRACTOR_OVERLAP', '오답이 다른 보기나 예문 속 단어와 겹쳐요.');
    if (confusable) warn('DISTRACTOR_CONFUSABLE', '보기에 서로 혼동하기 쉬운 단어가 함께 있어요.');
    if (present.some(d => levelOf(d) !== level)) {
      warn('DISTRACTOR_LEVEL', '정답과 레벨이 다른 오답이 있어요.');
    }
    entry.sentenceOk = sentenceOk;
    entry.contextOk = sentenceOk && present.length === 2 && !overlap && !confusable;
  }

  function loadWords(csvText) {
    const records = csvRecords(csvText);
    const header = records.shift();
    const columns = new Map();
    if (header) {
      header.cells.forEach((name, i) => columns.set(name.trim().toLowerCase(), i));
    }
    const stats = { totalRows: 0, activeRows: 0, inactiveRows: 0, ignoredRows: 0, duplicateRows: 0 };
    const dataset = { entries: [], byLevel: { 1: [], 2: [], 3: [] }, warnings: [], stats };
    for (const name of CSV_COLUMNS) {
      if (columns.has(name)) continue;
      dataset.warnings.push({
        rowNumber: header ? header.rowNumber : 1, word: '', code: 'MISSING_COLUMN',
        message: name === 'active'
          ? 'active 열이 없어 모든 행을 사용해요.'
          : '헤더에 ' + name + ' 열을 넣어 주세요.'
      });
    }
    if (!columns.has('word')) return dataset;

    const seen = new Set();
    const hasActiveColumn = columns.has('active');
    stats.totalRows = records.length;
    for (const { rowNumber, cells } of records) {
      const read = name => (cells[columns.get(name)] || '').trim();
      if (hasActiveColumn && read('active').toUpperCase() !== 'Y') {
        stats.inactiveRows++;
        continue;
      }
      const word = read('word');
      const warn = (code, message) => dataset.warnings.push({ rowNumber, word, code, message });
      if (!word) {
        stats.ignoredRows++;
        warn('EMPTY_WORD', '단어가 비어 있어 이 행을 건너뛰었어요.');
        continue;
      }
      const key = word.toLowerCase();
      if (seen.has(key)) {
        stats.duplicateRows++;
        warn('DUPLICATE', '단어가 중복되어 첫 번째 행만 사용해요.');
        continue;
      }
      seen.add(key);
      const rank = Number(read('fry_rank'));
      const entry = {
        word,
        sentence: read('sentence'),
        sentenceKo: read('sentence_ko'),
        distractors: [read('distractor1'), read('distractor2')],
        fryRank: Number.isInteger(rank) && rank > 0 ? rank : null,
        note: read('note'),
        level: levelOf(word),
        rowNumber
      };
      validateEntry(entry, warn);
      dataset.entries.push(entry);
      dataset.byLevel[entry.level].push(entry);
      stats.activeRows++;
    }
    return dataset;
  }

  function pool(dataset, level, activity) {
    const entries = dataset.byLevel[level] || [];
    if (activity === 'flash') return entries.filter(entry => entry.sentenceOk);
    if (activity === 'context') return entries.filter(entry => entry.contextOk);
    return entries.slice();
  }

  // 각 혼동 쌍에서 먼저 나온 한 단어만 남긴다. 출제할 때는 먼저 섞어 순서를 정한다.
  function withoutPairs(entries) {
    const seen = new Set();
    return entries.filter(entry => {
      const key = entry.word.toLowerCase();
      if (seen.has(key) || seen.has(partner.get(key))) return false;
      seen.add(key);
      return true;
    });
  }

  function availability(dataset, level) {
    const result = {};
    for (const [activity, need] of Object.entries(ROUND_SIZE)) {
      const entries = pool(dataset, level, activity);
      const usable = withoutPairs(entries).length;
      result[activity] = { ok: usable >= need, count: entries.length, usable, need };
    }
    return result;
  }

  function shuffle(items, rng) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function roundPool(dataset, level, activity, rng) {
    const entries = withoutPairs(shuffle(pool(dataset, level, activity), rng));
    return entries.length >= ROUND_SIZE[activity] ? entries : null;
  }

  function buildFlashRound(dataset, level, rng = Math.random) {
    const entries = roundPool(dataset, level, 'flash', rng);
    return entries && entries.slice(0, ROUND_SIZE.flash);
  }

  function buildListenRound(dataset, level, rng = Math.random) {
    const entries = roundPool(dataset, level, 'listen', rng);
    if (!entries) return null;
    return entries.slice(0, ROUND_SIZE.listen).map(answer => {
      const others = entries.filter(entry => entry !== answer);
      const [a, b] = shuffle(others, rng);
      return { answer, options: shuffle([answer.word, a.word, b.word], rng) };
    });
  }

  function buildMatchRound(dataset, level, rng = Math.random) {
    const entries = roundPool(dataset, level, 'match', rng);
    return entries && entries.slice(0, ROUND_SIZE.match);
  }

  function buildContextRound(dataset, level, rng = Math.random) {
    const entries = roundPool(dataset, level, 'context', rng);
    if (!entries) return null;
    return entries.slice(0, ROUND_SIZE.context).map(entry => ({
      entry,
      options: shuffle([entry.word, ...entry.distractors], rng),
      blank: blankSentence(entry.sentence, entry.word)
    }));
  }

  function starsA(firstTryCorrect) {
    return firstTryCorrect >= 9 ? 3 : firstTryCorrect >= 6 ? 2 : 1;
  }

  function starsB(mistakes) {
    return mistakes <= 3 ? 3 : mistakes <= 6 ? 2 : 1;
  }

  return {
    CONFUSION_PAIRS, ROUND_SIZE, parseCSV, loadWords, levelOf, isConfusable, findWord,
    blankSentence, pool, availability, buildFlashRound, buildListenRound, buildMatchRound,
    buildContextRound, starsA, starsB
  };
});
