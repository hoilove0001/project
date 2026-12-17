# Codex 작업 1 — 데이터 로직 `js/data.js` + 테스트

너는 Claude Code(왼쪽 페인)와 함께 초3 sight word 학습 웹앱을 만든다. 역할 분담:

- **너(Codex)**: `js/data.js`, `tests/data.test.js` 두 파일만 만든다. 다른 파일은 건드리지 마라.
- Claude: `index.html`, `css/*`, `js/tts.js`, `js/app.js`(화면·음성·활동 UI)를 동시에 만든다. 너의 `data.js`를 아래 계약대로 호출한다.

요구사항 원문은 `../PRD.md`(상위 폴더). 특히 3.4, 4장 전체, 6.0~6.5, 9장을 반드시 읽어라.
데이터는 `words.csv`(이 폴더). 앱 루트 = 이 문서의 상위 폴더(`sightword-app/`).

## 제약

- 외부 라이브러리·CDN·npm 패키지 금지. 순수 JavaScript(ES2019 정도, 크롬·사파리 아이패드에서 동작).
- **ES 모듈(import/export) 금지.** 앱을 `file://`로 열어도 동작해야 하므로 classic script + UMD 형태:
  ```js
  (function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.SWData = factory();
  })(typeof self !== 'undefined' ? self : this, function () { ... return api; });
  ```
- 브라우저 API(document, fetch 등) 사용 금지 — 순수 로직만. 테스트는 Node 24 내장 `node:test` + `node:assert`만 사용 (`node --test tests/`).
- 무작위가 필요한 함수는 마지막 인자로 `rng`(0 이상 1 미만을 돌려주는 함수, 기본 `Math.random`)를 받아 테스트에서 고정할 수 있게 한다.
- 경고 메시지(`message`)는 교사가 읽을 한국어 해요체 짧은 문장.

## 공개 API (`SWData`) — 이 이름·형태를 그대로 지켜라

```text
CONFUSION_PAIRS : [['two','too'], ['are','our'], ['man','men'], ['and','end']]
ROUND_SIZE      : { flash: 10, listen: 10, match: 4, context: 10 }

parseCSV(text) -> string[][]
  - 맨 앞 BOM(﻿) 제거, CRLF/LF/CR 허용, 완전히 빈 줄 무시
  - 큰따옴표로 감싼 칸 안의 쉼표·줄바꿈 허용, "" 는 " 로

loadWords(csvText) -> Dataset
  Dataset = {
    entries:  Entry[],                 // active=Y, 중복 제거 후 전체(모든 레벨)
    byLevel:  { 1: Entry[], 2: Entry[], 3: Entry[] },
    warnings: Warning[],
    stats:    { totalRows, activeRows, inactiveRows, ignoredRows, duplicateRows }
  }
  Entry = {
    word, sentence, sentenceKo, distractors: [d1, d2], fryRank (number|null), note,
    level (1|2|3),
    sentenceOk (bool),   // 예문이 있고 word가 단어 단위로 정확히 1번 → 플래시카드·문맥 학습 가능
    contextOk  (bool),   // sentenceOk && 오답 보기 검증 통과 → 문맥 학습 가능
    rowNumber (CSV 줄 번호, 헤더=1)
  }
  Warning = { rowNumber, word, code, message }
    code 예: 'EMPTY_WORD', 'DUPLICATE', 'NO_SENTENCE', 'WORD_NOT_ONCE', 'DISTRACTOR_EMPTY',
             'DISTRACTOR_OVERLAP', 'DISTRACTOR_CONFUSABLE', 'DISTRACTOR_LEVEL', 'NO_SENTENCE_KO',
             'MISSING_COLUMN'
  - 헤더 행으로 열 위치를 찾는다(열 순서가 바뀌어도 동작). 헤더 이름도 trim·소문자 비교.
  - 모든 칸 앞뒤 공백 제거 ("is " → "is", 레벨 1)
  - active는 대소문자 무시 'Y'만 사용. active가 N인 행은 경고 없이 제외(stats.inactiveRows만 셈)
  - word 비면 행 무시 + 경고. 같은 word(대소문자 무시) 중복이면 첫 행만 + 경고
  - 레벨: word 글자 수 1~2 → 1, 3 → 2, 4 이상 → 3
  - sentenceOk/contextOk 규칙은 PRD 4.3·4.5 그대로. 오답 보기 겹침 = 정답과 같음, 두 오답이 같음,
    오답이 같은 문장 안에 이미 있음(단어 단위, 대소문자 무시). 혼동 쌍 = 정답과 오답이 3.4의 쌍.
    오답 레벨이 정답과 다르면 경고만(DISTRACTOR_LEVEL), 제외는 하지 않음.
  - sentence_ko가 비면 경고(NO_SENTENCE_KO)만, 활동에는 사용
  - 필수 열(word) 없으면 MISSING_COLUMN 경고 후 빈 데이터셋

levelOf(word) -> 1|2|3
isConfusable(a, b) -> bool            // 대소문자 무시, 순서 무관
findWord(sentence, word) -> [{ start, end }]
  - 단어 단위·대소문자 무시. 앞뒤가 영문자나 아포스트로피(')가 아니어야 일치.
    "I have a cat." 에서 a → have 속 a 는 제외. "This is his cat." 에서 his → This 속 his 제외.
blankSentence(sentence, word) -> { before, original, after }
  - 첫(유일한) 일치 위치로 나눔. original 은 문장 속 원래 표기("The dog is big." → "The")

pool(dataset, level, activity) -> Entry[]
  - activity: 'flash' → sentenceOk, 'listen' · 'match' → 전부, 'context' → contextOk
availability(dataset, level) -> { flash, listen, match, context }
  - 각 값 = { ok: bool, count: number, need: number }  (need = ROUND_SIZE, 짝 맞추기는 4)

buildFlashRound(dataset, level, rng)   -> Entry[10]
buildListenRound(dataset, level, rng)  -> [{ answer: Entry, options: string[3] }] × 10
  - options = 정답 word + 같은 레벨 오답 2개, 순서 무작위
  - 한 문제의 보기 3개 안에 혼동 쌍 금지. 한 판의 정답 10개 안에도 혼동 쌍 금지
buildMatchRound(dataset, level, rng)   -> Entry[4]   // 한 판 안에 혼동 쌍 금지
buildContextRound(dataset, level, rng) -> [{ entry: Entry, options: string[3], blank: {before, original, after} }] × 10
  - options = word + distractors[0] + distractors[1], 순서 무작위. 한 판의 정답 안에 혼동 쌍 금지
  - 모든 build* 함수: 한 판 안에서 정답 단어 중복 없음. 단어가 모자라면 null 반환

starsA(firstTryCorrect) -> 1|2|3     // 9~10 → 3, 6~8 → 2, 0~5 → 1
starsB(mistakes)        -> 1|2|3     // 0~3 → 3, 4~6 → 2, 7+ → 1
```

## 테스트 `tests/data.test.js` (node:test) — 최소 포함

1. 실제 `words.csv` 로드: 레벨1 25개, 레벨2 48개, 레벨3 active 0개, 네 활동 모두 레벨1·2에서 ok
2. PRD 9장 문맥 학습 3개: "The dog is big."/the → before "" original "The"; "I have a cat."/a; "This is his cat."/his
3. BOM + CRLF + 따옴표 안 쉼표(`"Help me, Mom."`) + 한글 해석이 깨지지 않음
4. `word`에 `is ` (뒤 공백) → 레벨 1
5. 예문에서 대상 단어를 지운 행 → sentenceOk false, contextOk false, pool flash/context 에서 빠지고 경고 생성
6. active N → 빠짐, 소문자 y → 사용
7. 중복 word → 첫 행만 + DUPLICATE 경고
8. 혼동 쌍: 레벨2에서 buildListenRound·buildMatchRound·buildContextRound 각 **1000판** 반복해도
   혼동 쌍이 한 문제 보기 안 / 한 판 안에 함께 나오지 않음, 한 판 정답 중복 없음
9. starsA·starsB 경계값 (5,6,8,9,10 / 3,4,6,7)
10. 단어가 모자란 데이터셋 → availability ok:false, build* null

## 끝나면

1. `node --test tests/` 를 실행해 전부 통과시켜라.
2. 마지막 메시지에 이 형식으로 짧게 보고: `CODEX-DONE-1 | tests: N passed, M failed | 파일: ... | 계약에서 벗어난 점: (없으면 없음)`
