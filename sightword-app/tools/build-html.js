#!/usr/bin/env node
// 앱 폴더 바깥(상위 폴더)에 "더블클릭으로 바로 열리는" HTML 한 개를 만든다.
// - 파일로 열면(file://) 브라우저가 words.csv 읽기를 막으므로, 지금의 words.csv를 HTML 안에 사본으로 넣는다.
// - 앱 원본(index.html, js/*.js)은 고치지 않는다. 경로만 sightword-app/ 아래를 가리키게 바꾼 사본을 만든다.
// - words.csv를 고친 뒤에는 이 스크립트를 다시 실행해야 HTML 안 단어도 바뀐다.
// 사용: node tools/build-html.js   (앱 폴더에서 실행)
'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.resolve(__dirname, '..');
const DIR = path.basename(APP);                 // sightword-app
const OUT = path.join(APP, '..', '몽글 단어숲 열기.html');
// 원본은 CRLF 줄바꿈이라 LF로 맞춘 뒤 바꾼다.
const read = f => fs.readFileSync(path.join(APP, f), 'utf8').replace(/\r\n/g, '\n');

function replaceOnce(text, from, to, label) {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`${label}: 바꿀 자리를 ${n}곳 찾음(1곳이어야 함) → 원본이 바뀌었는지 확인`);
  return text.replace(from, () => to);
}
// 인라인 <script> 안에 넣어도 안전하게: </script 와 <!-- 를 끊는다.
const inlineSafe = js => js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

const csv = read('words.csv').replace(/^\uFEFF/, '');
let html = read('index.html');

// 1) 상대 경로를 앱 폴더 아래로
html = replaceOnce(html, 'href="favicon.svg"', `href="${DIR}/favicon.svg"`, 'favicon');
html = html.split('href="assets/brand/').join(`href="${DIR}/assets/brand/`);   // 아이콘 PNG
html = replaceOnce(html, 'href="css/app.css"', `href="${DIR}/css/app.css"`, 'app.css');
html = replaceOnce(html, 'href="css/mongle.css"', `href="${DIR}/css/mongle.css"`, 'mongle.css');
html = replaceOnce(html, "pl.href = 'fonts/", `pl.href = '${DIR}/fonts/`, 'font preload');
for (const f of ['data', 'tts', 'progress', 'ui']) {
  html = replaceOnce(html, `<script src="js/${f}.js"></script>`, `<script src="${DIR}/js/${f}.js"></script>`, f + '.js');
}

// 2) 캐릭터 그림 경로: characters.js 사본만 경로를 바꿔 인라인
let characters = read('js/characters.js');
characters = replaceOnce(characters, "return 'assets/characters/'", `return '${DIR}/assets/characters/'`, 'characters 경로');
html = replaceOnce(html, '<script src="js/characters.js"></script>', `<script>\n${inlineSafe(characters)}\n</script>`, 'characters.js');

// 3) 단어 사본: 파일로 열었을 때 words.csv 대신 이 사본을 읽게 app.js 사본만 한 줄 보탬
let app = read('js/app.js');
app = replaceOnce(app,
  "    if (location.protocol === 'file:') {\n",
  "    if (typeof window.__SW_CSV === 'string') return readCSV('words.csv (이 HTML에 넣어 둔 사본)', Promise.resolve(window.__SW_CSV), function () {});\n" +
  "    if (location.protocol === 'file:') {\n",
  'app.js 파일 열기 분기');
// [처음으로]가 여는 홈 화면도 앱 폴더 아래를 가리키게
app = replaceOnce(app, "var HOME_URL = 'home.html';", `var HOME_URL = '${DIR}/home.html';`, 'app.js 홈 주소');
const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
html = replaceOnce(html, '<script src="js/app.js"></script>',
  `<script>\n// words.csv 사본 (${stamp} 생성). words.csv를 고쳤으면 sightword-app에서 node tools/build-html.js 를 다시 실행하세요.\n` +
  `window.__SW_CSV = ${JSON.stringify(csv).replace(/</g, '\\u003c')};\n</script>\n` +
  `  <script>\n${inlineSafe(app)}\n</script>`, 'app.js');

html = replaceOnce(html, '<head>\n', `<head>\n  <!-- 자동 생성: ${DIR}/tools/build-html.js (${stamp}). 직접 고치지 말고 다시 생성하세요. ${DIR} 폴더와 같은 곳에 두어야 열립니다. -->\n`, 'head 표시');

fs.writeFileSync(OUT, html);
// 홈 화면(home.html)을 파일로 열 때 쓰는 단어 사본도 함께 새로 만든다.
require('./embed-words.js').write();
console.log(`만듦: ${OUT} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, 단어 ${csv.trim().split(/\r?\n/).length - 1}줄)`);
