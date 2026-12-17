'use strict';
// 홈 화면을 파일로 열 때 쓰는 단어 사본(js/words-embed.js)이 words.csv와 같은지 확인한다.
// 어긋나면 `node tools/embed-words.js`로 다시 만든다.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { render } = require('../tools/embed-words.js');

const APP = path.resolve(__dirname, '..');
const csv = fs.readFileSync(path.join(APP, 'words.csv'), 'utf8');
const embedFile = fs.readFileSync(path.join(APP, 'js', 'words-embed.js'), 'utf8').replace(/\r\n/g, '\n');

test('단어 사본이 words.csv와 같다 (다르면 node tools/embed-words.js 실행)', () => {
  assert.strictEqual(embedFile, render(csv));
});

test('단어 사본은 브라우저 전역 SW_WORDS_CSV에 BOM 없는 CSV를 넣는다', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(embedFile, sandbox);
  const text = sandbox.window.SW_WORDS_CSV;
  assert.strictEqual(typeof text, 'string');
  assert.ok(!text.startsWith('﻿'));
  assert.strictEqual(text, csv.replace(/^﻿/, '').replace(/\r\n/g, '\n'));
  assert.ok(text.split('\n')[0].startsWith('word,'));
});
