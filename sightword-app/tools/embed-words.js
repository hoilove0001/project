#!/usr/bin/env node
// words.csv 사본을 js/words-embed.js에 넣는다.
// - home.html을 더블클릭해 파일로 열면(file://) 브라우저가 words.csv 읽기를 막는다.
//   그때 홈 화면(단어 벽, 오늘의 단어)은 이 사본을 읽는다. 웹 주소로 열면 words.csv를 그대로 읽는다.
// - words.csv를 고친 뒤에는 이 스크립트를 다시 실행해야 파일로 열었을 때도 단어가 바뀐다.
//   (tools/build-html.js를 실행해도 함께 다시 만든다. tests/words-embed.test.js가 어긋나면 알려 준다.)
// 사용: node tools/embed-words.js   (앱 폴더에서 실행)
'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.resolve(__dirname, '..');
const OUT = path.join(APP, 'js', 'words-embed.js');

function render(csvText) {
  const csv = String(csvText).replace(/^﻿/, '').replace(/\r\n/g, '\n');
  return '/* 자동 생성 파일: 고치지 마세요. words.csv를 고친 뒤 `node tools/embed-words.js`로 다시 만듭니다. */\n' +
    "(function (root) { root.SW_WORDS_CSV = " + JSON.stringify(csv) + "; })(typeof window !== 'undefined' ? window : globalThis);\n";
}

function write() {
  const text = render(fs.readFileSync(path.join(APP, 'words.csv'), 'utf8'));
  fs.writeFileSync(OUT, text, 'utf8');
  return OUT;
}

module.exports = { render, write };
if (require.main === module) console.log('단어 사본을 만들었어요: ' + path.relative(APP, write()));
