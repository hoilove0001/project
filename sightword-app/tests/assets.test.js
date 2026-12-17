'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const checkAssets = require('../tools/check-assets.js');

const ASSETS = 'assets/characters';
const SOURCE_SCRIPT = path.resolve(__dirname, '../tools/check-assets.js');

function temporaryProject(t, assetDir = ASSETS) {
  const temp = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(temp, 'wordforest-assets-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync(root)), temp);
    fs.rmSync(root, { recursive: true });
  });
  for (const dir of [assetDir, 'css', 'js']) fs.mkdirSync(path.join(root, dir), { recursive: true });

  function write(name, contents) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, contents);
  }
  write('index.html', '<!doctype html>');
  write('js/characters.js', `
    const ids = Array.from({ length: 16 }, (_, index) => 'friend' + index);
    function src(id, state, size) {
      const pose = state === 'default' ? '' : '-' + state;
      return 'assets/characters/' + id + pose + (size === 'sm' ? '-256' : '') + '.webp';
    }
    function srcset(id, state) {
      return src(id, state, 'sm') + ' 256w, ' + src(id, state, 'lg') + ' 512w';
    }
    module.exports = { ids, src, srcset };
  `);
  const paths = [];
  for (let n = 0; n < 16; n++) {
    for (const pose of ['', '-happy', '-thinking', '-surprised']) {
      paths.push(`friend${n}${pose}-256.webp`, `friend${n}${pose}.webp`);
    }
  }
  function webp(name, bytes = 12) {
    // 검사에 필요한 컨테이너 서명과 파일 크기를 가진 테스트 데이터입니다.
    const fixture = Buffer.alloc(bytes);
    fixture.write('RIFF');
    fixture.writeUInt32LE(bytes - 8, 4);
    fixture.write('WEBP', 8);
    write(`${assetDir}/${name}`, fixture);
  }
  for (const name of paths) webp(name);
  return { root, paths, write, webp };
}

test('실제 프로젝트의 캐릭터 경로와 용량이 기준을 통과한다', () => {
  const result = checkAssets();
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.generatedPathCount, 128);
  assert.ok(result.fileCount >= 128);
  assert.ok(result.referenceCount >= 128);
});

test('HTML의 srcset, CSS의 url, JS의 문자열에서 빠진 파일을 찾는다', (t) => {
  const project = temporaryProject(t);
  project.write('index.html', `<img width="512" height="512" src="./${ASSETS}/friend0.webp?revision=2#preview"
    srcset="${ASSETS}/friend0-256.webp 256w, ${ASSETS}/missing-html.webp 512w">`);
  project.write('css/style.css', `figure { background: url(../${ASSETS}/missing-css.webp); }`);
  project.write('js/view.js', [
    'const solid = "' + ASSETS + '/missing-js.webp";',
    'const path = `' + ASSETS + '/friend-${id}.webp`;',
    'const other = "' + ASSETS + '/friend-" + id + ".webp";'
  ].join('\n'));

  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 3, result.errors.join('\n'));
  for (const [filename, origin] of [['missing-html', 'index.html:2'], ['missing-css', 'css/style.css:1'],
    ['missing-js', 'js/view.js:1']]) {
    assert.ok(result.errors.some((error) => error.includes(`${ASSETS}/${filename}.webp`)
      && error.includes(origin)), result.errors.join('\n'));
  }
});

test('CSS는 스타일시트 위치, HTML과 JS는 문서 위치를 기준으로 이미지 경로를 검사한다', (t) => {
  const project = temporaryProject(t);
  const image = ASSETS + '/friend0.webp';
  project.write('index.html', '<img width="512" height="512" src="./' + image + '">');
  project.write('css/style.css', 'figure { background: url("../' + image + '"); }');
  project.write('js/view.js', 'const src = "./' + image + '";');
  const valid = checkAssets(project.root);
  assert.equal(valid.ok, true, valid.errors.join('\n'));

  project.write('index.html', '<img width="512" height="512" src="../../' + image + '">');
  project.write('css/style.css', 'figure { background: url(' + image + '); }');
  project.write('js/view.js', 'const src = "missing/' + image + '";');
  const invalid = checkAssets(project.root);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.errors.length, 3, invalid.errors.join('\n'));
  for (const source of ['index.html:1', 'css/style.css:1', 'js/view.js:1']) {
    assert.ok(invalid.errors.some(error => error.includes(source) && error.includes(image)));
  }
});

test('문서와 스타일시트, JS의 사이트 루트 절대 경로를 거부한다', (t) => {
  const project = temporaryProject(t);
  project.write('index.html', `<img width="512" height="512" src="/${ASSETS}/friend0.webp">`);
  project.write('css/style.css', `figure { background: url(/${ASSETS}/friend0.webp); }`);
  project.write('js/view.js', `const image = '/${ASSETS}/friend0.webp';`);
  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 3, result.errors.join('\n'));
  for (const file of ['index.html', 'css/style.css', 'js/view.js']) {
    assert.ok(result.errors.some((error) => error.startsWith(file + ':1') &&
      error.includes('절대 경로') && error.includes('file://') && error.includes('GitHub Pages')),
    result.errors.join('\n'));
  }
});

test('하위 HTML과 js/ 하위 폴더의 JS에서도 캐릭터 경로를 검사한다', (t) => {
  const project = temporaryProject(t);
  project.write('pages/help/index.html', `<img src="../../${ASSETS}/friend0.webp">`);
  project.write('js/views/components/buddy.js', `const image = '${ASSETS}/friend0.webp';`);
  const valid = checkAssets(project.root);
  assert.equal(valid.ok, true, valid.errors.join('\n'));
  assert.deepEqual(valid.warnings.map((warning) => warning.split(':1')[0]), [
    'js/views/components/buddy.js', 'pages/help/index.html'
  ]);

  project.write('pages/help/index.html', `<img src="../../${ASSETS}/missing-page.webp">`);
  project.write('js/views/components/buddy.js', `const image = '${ASSETS}/missing-view.webp';`);
  const missing = checkAssets(project.root);
  assert.equal(missing.ok, false);
  assert.equal(missing.errors.length, 2, missing.errors.join('\n'));
  assert.ok(missing.errors.some((error) => /missing-page\.webp.*pages\/help\/index\.html:1/.test(error)));
  assert.ok(missing.errors.some((error) => /missing-view\.webp.*js\/views\/components\/buddy\.js:1/.test(error)));
});

test('직접 쓴 파일과 경로를 조립하는 문자열은 모두 경고하되 통과한다', (t) => {
  const project = temporaryProject(t);
  project.write('js/view.js', [
    `const file = '${ASSETS}/friend0.webp';`,
    `const assembled = '${ASSETS}/' + id + '.webp';`,
    'const templated = `' + ASSETS + '/${id}.webp`;'
  ].join('\n'));
  const result = checkAssets(project.root);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.deepEqual(result.warnings.map((warning) => warning.split(' ', 1)[0]), [
    'js/view.js:1:', 'js/view.js:2:', 'js/view.js:3:'
  ]);
  assert.ok(result.warnings.every((warning) => warning.includes('SWChars')));
});

test('HTML 주석 속 이미지 경로는 건너뛰고 실제 참조의 줄 번호를 유지한다', (t) => {
  const project = temporaryProject(t);
  project.write('index.html', [
    '<!-- 사용하지 않는 그림',
    '<img src="assets/characters/missing.webp">',
    '-->',
    '<img width="256" height="256" src="assets/characters/friend0-256.webp">'
  ].join('\n'));
  const result = checkAssets(project.root);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /index\.html:4.*friend0-256\.webp/);
});

test('이미지 주소에 폴더명만 쓰거나 조립할 경로의 대소문자를 바꾸면 실패한다', (t) => {
  const project = temporaryProject(t);
  project.write('index.html', '<img width=72 height=72 src="assets/characters/">');
  project.write('js/view.js', "const image = 'Assets/Characters/' + id + '.webp';");
  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(error => /index\.html:1.*assets\/characters\//.test(error)));
  assert.ok(result.errors.some(error => /js\/view\.js:1.*대소문자/.test(error)));
});

test('index.html에서 img 태그의 실제 width와 height 속성을 확인한다', (t) => {
  const project = temporaryProject(t);
  project.write('index.html', [
    '<!doctype html>',
    '<!-- <img src="sample.webp"> -->',
    '<script>const html = \'<img src="sample.webp">\';</script>',
    '<textarea><img src="sample.webp"></textarea>',
    '<span data-preview=\'<img src="sample.webp">\'></span>',
    '<IMG WIDTH=128 Height="256" alt="a > b" src="sample.webp">',
    '<img data-width="128" title="height=256" src="sample.webp">',
    '<img width="128" data-height="256" src="sample.webp">',
    '<img height="128" data-width="256" src="sample.webp">'
  ].join('\n'));
  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 3, result.errors.join('\n'));
  assert.match(result.errors[0], /index\.html:7.*width.*height/);
  assert.match(result.errors[1], /index\.html:8.*height/);
  assert.match(result.errors[2], /index\.html:9.*width/);
});

test('생성한 두 크기의 이미지가 빠지면 src와 srcset에 표시한다', (t) => {
  const project = temporaryProject(t);
  for (const name of ['friend0-happy-256.webp', 'friend0-happy.webp']) {
    fs.unlinkSync(path.join(project.root, ASSETS, name));
  }
  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 2, result.errors.join('\n'));
  assert.match(result.errors[0], /friend0-happy-256\.webp.*SWChars\.src\(friend0, happy, sm\).*SWChars\.srcset/);
  assert.match(result.errors[1], /friend0-happy\.webp.*SWChars\.src\(friend0, happy, lg\).*SWChars\.srcset/);
});

test('srcset에만 나온 누락 파일도 발견한다', (t) => {
  const project = temporaryProject(t);
  const adapter = path.join(project.root, 'js', 'characters.js');
  fs.appendFileSync(adapter, `
    module.exports.srcset = function (id, state) {
      const original = srcset(id, state);
      return id === 'friend0' && state === 'default'
        ? original.replace('friend0.webp', 'missing-srcset.webp')
        : original;
    };
  `);
  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 2, result.errors.join('\n'));
  assert.ok(result.errors.some((error) => /missing-srcset\.webp.*SWChars\.srcset/.test(error)));
});

test('캐릭터 폴더를 벗어나거나 폴더·파일의 대소문자가 다른 참조를 거부한다', (t) => {
  const project = temporaryProject(t);
  project.write('assets/other.webp', 'outside character directory');
  const references = [`${ASSETS}/%2e%2e/other.webp`, `${ASSETS}/Friend0.webp`, 'Assets/Characters/friend0.webp'];
  project.write('index.html', references.map((src) => `<img width="512" height="512" src="${src}">`).join('\n'));
  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 3, result.errors.join('\n'));
  assert.ok(result.errors.some((error) => /index\.html:1.*잘못된 이미지 경로/.test(error)));
  assert.ok(result.errors.some((error) => /Friend0\.webp.*대소문자.*assets\/characters\/friend0\.webp/.test(error)));
  assert.ok(result.errors.some((error) => /Assets\/Characters\/friend0\.webp.*대소문자.*assets\/characters\/friend0\.webp/.test(error)));
});

test('실제 폴더 이름의 대소문자가 생성 경로와 달라도 감지한다', (t) => {
  const project = temporaryProject(t, 'Assets/Characters');
  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /assets\/characters\/friend0\.webp.*대소문자.*Assets\/Characters\/friend0\.webp/.test(error)),
    result.errors.join('\n'));
});

test('PNG와 다른 확장자, 이름만 WebP인 파일을 거부한다', (t) => {
  const project = temporaryProject(t);
  const pngHeader = Buffer.from('89504e470d0a1a0a', 'hex');
  project.write(`${ASSETS}/friend0.webp`, pngHeader);
  project.write(`${ASSETS}/friend0.png`, pngHeader);
  fs.mkdirSync(path.join(project.root, ASSETS, 'nested'));
  project.write(`${ASSETS}/nested/notes.txt`, 'notes');

  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 3, result.errors.join('\n'));
  assert.ok(result.errors.some((error) => /friend0\.webp.*서명/.test(error)));
  assert.ok(result.errors.some((error) => /friend0\.png.*확장자/.test(error)));
  assert.ok(result.errors.some((error) => /nested\/notes\.txt.*확장자/.test(error)));
});

test('캐릭터 키트의 128개 경로에 속하지 않는 WebP도 찾는다', (t) => {
  const project = temporaryProject(t);
  project.webp('extra.webp');
  project.write('index.html', '<img width="512" height="512" src="assets/characters/extra.webp">');
  const result = checkAssets(project.root);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 1, result.errors.join('\n'));
  assert.match(result.errors[0], /extra\.webp.*키트/);
});

test('256 및 512 WebP가 예산과 같으면 통과하고 1바이트 넘으면 실패한다', (t) => {
  const project = temporaryProject(t);
  project.webp('friend0-256.webp', 20_000);
  project.webp('friend0.webp', 60_000);
  const boundary = checkAssets(project.root);
  assert.equal(boundary.ok, true, boundary.errors.join('\n'));

  project.webp('friend0-256.webp', 20_001);
  project.webp('friend0.webp', 60_001);
  const excess = checkAssets(project.root);
  assert.equal(excess.ok, false);
  assert.equal(excess.errors.length, 2, excess.errors.join('\n'));
  assert.ok(excess.errors.some((error) => /friend0-256\.webp.*20001 B.*20000 B/.test(error)));
  assert.ok(excess.errors.some((error) => /friend0\.webp.*60001 B.*60000 B/.test(error)));
});

test('캐릭터 폴더 전체의 4 MB 예산을 별도로 검사한다', (t) => {
  const project = temporaryProject(t);
  // 64개의 작은 이미지와 64개의 큰 이미지를 개별 한도 이내로 유지합니다.
  for (const name of project.paths) project.webp(name, name.endsWith('-256.webp') ? 20_000 : 42_500);
  const boundary = checkAssets(project.root);
  assert.equal(boundary.totalBytes, 4_000_000);
  assert.equal(boundary.ok, true, boundary.errors.join('\n'));

  project.webp('friend0.webp', 42_501);
  const excess = checkAssets(project.root);
  assert.equal(excess.totalBytes, 4_000_001);
  assert.equal(excess.ok, false);
  assert.equal(excess.errors.length, 1, excess.errors.join('\n'));
  assert.match(excess.errors[0], /assets\/characters: 합계 4000001 B.*4000000 B/);
});

test('CLI는 작업 디렉터리와 무관하게 성공과 실패를 종료 코드로 알린다', (t) => {
  const project = temporaryProject(t);
  fs.mkdirSync(path.join(project.root, 'tools'));
  const script = path.join(project.root, 'tools', 'check-assets.js');
  fs.copyFileSync(SOURCE_SCRIPT, script);
  const run = () => spawnSync(process.execPath, [script], { cwd: os.tmpdir(), encoding: 'utf8' });
  const success = run();
  assert.ifError(success.error);
  assert.equal(success.status, 0, success.stderr);
  assert.match(success.stdout, /에셋 검사 통과/);

  project.write('index.html', `<img width="512" height="512" src=${ASSETS}/friend0.webp>`);
  const warning = run();
  assert.ifError(warning.error);
  assert.equal(warning.status, 0, warning.stderr);
  assert.match(warning.stdout, /에셋 검사 통과/);
  assert.match(warning.stderr, /경고.*index\.html:1.*SWChars/);

  project.write('index.html', `<img width="512" height="512" src=${ASSETS}/missing.webp>`);
  const failure = run();
  assert.ifError(failure.error);
  assert.equal(failure.status, 1, failure.stderr);
  assert.match(failure.stderr, /에셋 검사 실패/);
  assert.match(failure.stderr, /missing\.webp/);
});
