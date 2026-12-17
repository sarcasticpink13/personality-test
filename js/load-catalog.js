/*
 * load-catalog.js — 결과 콘텐츠 JSON 10개를 읽어 PTContent.assembleCatalog로 묶는다. 친구 비교·맞히기 콘텐츠(data/social/)도 여기서 읽는다.
 * 패키지의 load-catalog.node.mjs(Node 전용)를 브라우저용으로 바꾼 것. 콘텐츠를 고칠 때는 data/content/*.json만 고치면 된다.
 *
 * 주의: 브라우저는 파일을 직접 연 경우(file://) JSON 읽기를 막는다. GitHub Pages 주소나 dev/preview.py(로컬 서버)로 열어야 한다.
 */
(function (global) {
'use strict';
const NAMES = ['types', 'hashtags', 'strengths', 'patterns', 'resonance', 'interactions', 'relationships', 'contentRules', 'characters', 'manifest'];

function readJson(url) {
  return new Promise(function (resolve, reject) {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.onload = function () {
      // file:// 에서는 status가 0으로 온다 (테스트용 브라우저 옵션으로 허용한 경우)
      if ((xhr.status === 200 || xhr.status === 0) && xhr.responseText) {
        try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(new Error(url + ': JSON 형식 오류 (' + e.message + ')')); }
      } else {
        reject(new Error(url + ': 읽기 실패 (' + xhr.status + ')'));
      }
    };
    xhr.onerror = function () { reject(new Error(url + ': 읽기 실패')); };
    xhr.send();
  });
}

// base: JSON 폴더 주소 (끝에 / 포함). 성공하면 catalog, 실패하면 Error로 끝나는 Promise.
function loadCatalog(base) {
  return Promise.all(NAMES.map(function (n) { return readJson(base + n + '.json'); })).then(function (list) {
    const parts = {};
    NAMES.forEach(function (n, i) { parts[n] = list[i]; });
    return global.PTContent.assembleCatalog(parts);
  });
}

// 우리 둘의 결·친구의 결 맞히기 콘텐츠 (personality-social-content-v1.0, data/social/*.json = 패키지 data/ 복사본)
const SOCIAL_NAMES = { relationship: 'relationshipContent', guess: 'guessContent', manifest: 'manifest' };
function loadSocial(base) {
  const keys = Object.keys(SOCIAL_NAMES);
  return Promise.all(keys.map(function (k) { return readJson(base + SOCIAL_NAMES[k] + '.json'); })).then(function (list) {
    const out = {};
    keys.forEach(function (k, i) { out[k] = list[i]; });
    return out;
  });
}

global.PTLoadCatalog = loadCatalog;
global.PTLoadSocial = loadSocial;
global.PTReadJson = readJson;
})(window);
