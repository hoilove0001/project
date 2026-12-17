'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ASSET_DIR = 'assets/characters';
const STATES = ['default', 'happy', 'thinking', 'surprised'];
const SMALL_LIMIT = 20_000;
const LARGE_LIMIT = 60_000;
const TOTAL_LIMIT = 4_000_000;

function sourceFiles(root, errors) {
  const sources = new Set(['index.html']);

  function walk(directory) {
    try {
      const entries = fs.readdirSync(path.join(root, directory), { withFileTypes: true });
      for (const entry of entries) {
        const filename = path.posix.join(directory, entry.name);
        if (entry.isDirectory()) {
          walk(filename);
        } else if (entry.isFile() && (/\.html$/i.test(filename)
            || /^js\/.*\.js$/i.test(filename) || /^css\/[^/]+\.css$/i.test(filename))) {
          sources.add(filename);
        }
      }
    } catch (error) {
      errors.push(`${directory}: ${error.message}`);
    }
  }
  walk('.');
  return [...sources].sort();
}

function lineNumber(source, offset) {
  return source.slice(0, offset).split('\n').length;
}

function inspectImageDimensions(source, errors) {
  // 속성값이나 스크립트 안에 적힌 <img 문자열은 실제 이미지 태그가 아니다.
  const tags = /<([a-z][\w:-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi;
  for (let match = tags.exec(source); match; match = tags.exec(source)) {
    const [, name, attributes] = match;
    if (/^(?:script|style|textarea|title)$/i.test(name)) {
      const endTag = new RegExp(`</${name}\\s*>`, 'gi');
      endTag.lastIndex = tags.lastIndex;
      tags.lastIndex = endTag.test(source) ? endTag.lastIndex : source.length;
      continue;
    }
    if (name.toLowerCase() !== 'img') continue;
    const values = new Map();
    const entries = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    for (const [, key, doubleQuoted, singleQuoted, unquoted] of attributes.matchAll(entries)) {
      const attribute = key.toLowerCase();
      if (!values.has(attribute)) values.set(attribute, (doubleQuoted || singleQuoted || unquoted || '').trim());
    }
    const missing = ['width', 'height'].filter((key) => !values.get(key));
    if (missing.length) {
      errors.push(`index.html:${lineNumber(source, match.index)}: <img>에 ${missing.join('·')} 속성이 필요합니다.`);
    }
  }
}

function collectSourcePaths(root, addReference, errors, warnings) {
  for (const filename of sourceFiles(root, errors)) {
    let source;
    try {
      source = fs.readFileSync(path.join(root, filename), 'utf8');
    } catch (error) {
      errors.push(`${filename}: ${error.message}`);
      continue;
    }

    if (/\.html$/i.test(filename)) {
      // 주석 안의 예시가 깨진 경로로 잡히지 않도록 줄바꿈만 남긴다.
      source = source.replace(/<!--[\s\S]*?(?:-->|$)/g, comment => comment.replace(/[^\r\n]/g, ' '));
      if (filename === 'index.html') inspectImageDimensions(source, errors);
    }
    // JS는 문서 루트 기준으로 쓰이고 CSS와 HTML은 자신의 파일 위치를 기준으로 한다.
    const isScript = /\.js$/i.test(filename);
    const base = isScript ? '.' : path.posix.dirname(filename);
    const paths = /(?:^|[\s"'`(=,])((?:[^\s"'`<>()\[\]{},;=?#]*\/)?assets\/characters\/[^\s"'`<>()\[\]{},;]*)/gi;
    for (const match of source.matchAll(paths)) {
      const candidate = match[1];
      const end = match.index + match[0].length;
      const origin = `${filename}:${lineNumber(source, end - candidate.length)}`;
      if (filename !== 'js/characters.js') {
        warnings.push(`${origin}: 캐릭터 경로 ${JSON.stringify(candidate)}를 직접 썼습니다. 가능하면 SWChars를 사용하세요.`);
      }
      // 조립 중인 파일명은 알 수 없어도 폴더 철자와 절대 경로는 확인할 수 있다.
      const prefixOnly = isScript && candidate.toLowerCase().endsWith(`${ASSET_DIR}/`);
      const template = candidate.endsWith('$') && source[end] === '{' && !/[?#]/.test(candidate);
      const concatenation = !/\.[a-z0-9]+(?:[?#].*)?$/i.test(candidate)
        && /^["'`]\s*\+/.test(source.slice(end));
      if (candidate.startsWith('/') || !(prefixOnly || template || concatenation)) {
        addReference(candidate, origin, base);
      } else if (!candidate.includes(`${ASSET_DIR}/`)) {
        errors.push(`${origin}: ${candidate}의 대소문자가 다릅니다. ${ASSET_DIR}/를 사용하세요.`);
      }
    }
  }
}

function findAssetDirectory(root) {
  let relative = '';
  for (const name of ASSET_DIR.split('/')) {
    const entries = fs.readdirSync(path.join(root, relative), { withFileTypes: true });
    const entry = entries.find((item) => item.name === name)
      || entries.find((item) => item.name.toLowerCase() === name);
    if (!entry || !entry.isDirectory()) throw new Error(`${path.posix.join(relative, name)} 폴더가 필요합니다.`);
    relative = path.posix.join(relative, entry.name);
  }
  return relative;
}

function collectGeneratedPaths(root, addReference, errors) {
  const seen = new Set();
  try {
    const chars = require(path.join(root, 'js', 'characters.js'));
    if (!Array.isArray(chars.ids) || chars.ids.length !== 16 || new Set(chars.ids).size !== 16) {
      errors.push('SWChars.ids에는 서로 다른 캐릭터 ID 16개가 있어야 합니다.');
    }
    for (const id of chars.ids) {
      for (const state of STATES) {
        const small = chars.src(id, state, 'sm');
        const large = chars.src(id, state, 'lg');
        seen.add(addReference(small, `SWChars.src(${id}, ${state}, sm)`));
        seen.add(addReference(large, `SWChars.src(${id}, ${state}, lg)`));

        const origin = `SWChars.srcset(${id}, ${state})`;
        const variants = chars.srcset(id, state).split(',').map((item) => item.trim().split(/\s+/));
        for (const [url] of variants) addReference(url, origin);
        if (variants.length !== 2 || !variants.every((item) => item.length === 2)
            || !variants.some(([url, width]) => url === small && width === '256w')
            || !variants.some(([url, width]) => url === large && width === '512w')) {
          errors.push(`${origin}: src와 일치하는 256w 및 512w 경로가 필요합니다.`);
        }
      }
    }
  } catch (error) {
    errors.push(`SWChars: ${error.message}`);
  }
  seen.delete(null);
  if (seen.size !== 128) errors.push(`SWChars: 서로 다른 이미지 경로 128개가 필요합니다 (${seen.size}개).`);
  return seen;
}

function hasWebpHeader(filename) {
  const handle = fs.openSync(filename, 'r');
  try {
    const header = Buffer.alloc(12);
    return fs.readSync(handle, header, 0, header.length, 0) === header.length
      && header.toString('ascii', 0, 4) === 'RIFF'
      && header.toString('ascii', 8, 12) === 'WEBP';
  } finally {
    fs.closeSync(handle);
  }
}

function checkAssets(projectRoot = ROOT) {
  const root = path.resolve(projectRoot);
  const errors = [];
  const warnings = [];
  const references = new Map();
  const files = new Set();
  let totalBytes = 0;

  function addReference(reference, origin, base) {
    try {
      let pathname = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
      if (pathname.startsWith('/')) {
        errors.push(`${origin}: 절대 경로 ${JSON.stringify(reference)}는 file://와 GitHub Pages 하위 경로에서 깨집니다.`);
        return null;
      }
      if (base) pathname = path.posix.join(base, pathname);
      if (!pathname.toLowerCase().startsWith(`${ASSET_DIR}/`) || /[\\\u0000-\u001f]/.test(pathname)
          || pathname.split('/').some((part) => part === '' || part === '.' || part === '..')) {
        throw new Error('invalid path');
      }
      if (!references.has(pathname)) references.set(pathname, new Set());
      references.get(pathname).add(origin);
      return pathname;
    } catch {
      errors.push(`${origin}: 잘못된 이미지 경로 ${JSON.stringify(reference)}.`);
      return null;
    }
  }

  function inspectDirectory(relativeDir) {
    const directory = path.join(root, relativeDir);
    try {
      if (!fs.lstatSync(directory).isDirectory()) {
        errors.push(`${relativeDir}: 실제 폴더가 필요합니다.`);
        return;
      }
      const entries = fs.readdirSync(directory, { withFileTypes: true });
      for (const entry of entries) {
        const relativeFile = `${relativeDir}/${entry.name}`;
        if (entry.isDirectory()) {
          inspectDirectory(relativeFile);
          continue;
        }
        if (!entry.isFile()) {
          errors.push(`${relativeFile}: 일반 파일이 아닙니다.`);
          continue;
        }

        const filename = path.join(root, relativeFile);
        files.add(relativeFile);
        const { size } = fs.statSync(filename);
        totalBytes += size;
        if (!entry.name.endsWith('.webp')) {
          errors.push(`${relativeFile}: WebP 확장자만 허용합니다.`);
          continue;
        }
        if (generatedPaths.size === 128 && !generatedPaths.has(relativeFile)) {
          errors.push(`${relativeFile}: 캐릭터 키트에 없는 WebP입니다.`);
        }
        const limit = entry.name.endsWith('-256.webp') ? SMALL_LIMIT : LARGE_LIMIT;
        if (size > limit) errors.push(`${relativeFile}: 용량 ${size} B가 한도 ${limit} B를 넘습니다.`);
        if (!hasWebpHeader(filename)) errors.push(`${relativeFile}: WebP 파일 서명이 없습니다.`);
      }
    } catch (error) {
      errors.push(`${relativeDir}: ${error.message}`);
    }
  }

  collectSourcePaths(root, addReference, errors, warnings);
  const generatedPaths = collectGeneratedPaths(root, addReference, errors);
  try {
    inspectDirectory(findAssetDirectory(root));
  } catch (error) {
    errors.push(`${ASSET_DIR}: ${error.message}`);
  }
  const actualPaths = new Map(Array.from(files, (file) => [file.toLowerCase(), file]));
  for (const [reference, origins] of references) {
    if (files.has(reference)) continue;
    const actual = actualPaths.get(reference.toLowerCase());
    const message = actual ? `대소문자가 다릅니다. 실제 경로 ${actual}` : '파일 없음';
    errors.push(`${reference}: ${message} (${[...origins].join(', ')}).`);
  }
  if (totalBytes > TOTAL_LIMIT) {
    errors.push(`${ASSET_DIR}: 합계 ${totalBytes} B가 한도 ${TOTAL_LIMIT} B를 넘습니다.`);
  }

  return { ok: errors.length === 0, errors, warnings, fileCount: files.size, totalBytes,
    referenceCount: references.size, generatedPathCount: generatedPaths.size };
}

module.exports = checkAssets;

if (require.main === module) {
  const result = checkAssets();
  const summary = `파일 ${result.fileCount}개, 참조 ${result.referenceCount}개(생성 경로 ${result.generatedPathCount}개 포함), 합계 ${result.totalBytes} B`;
  if (result.ok) {
    console.log(`에셋 검사 통과 | ${summary}`);
  } else {
    console.error(`에셋 검사 실패 | ${summary}`);
    for (const error of result.errors) console.error(`- ${error}`);
    process.exitCode = 1;
  }
  for (const warning of result.warnings) console.warn(`경고: ${warning}`);
}
