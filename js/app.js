/*
 * 사람 유형 검사 — 화면 흐름.
 * 계산은 js/scoring.js(window.PTScoring), 결과 콘텐츠 선택은 js/content.js(window.PTContent)만 쓴다.
 * 여기서는 점수나 콘텐츠 조건을 따로 판정하지 않고, 받은 결과를 화면에 그린다.
 * 문항: data/questions.js · 결과 콘텐츠: data/content/*.json (js/load-catalog.js로 읽음) · 유형군 설명: content/groups.js
 *
 * 주소(#) 규칙
 *   (없음)                     시작 화면
 *   #q=1 ~ #q=32               기본 문항 32개 (명세 4장 순서). 문항마다 주소가 달라 휴대폰·브라우저 뒤로가기로 이전 문항에 갈 수 있다.
 *                              아직 답하지 않은 첫 문항보다 뒤로는 갈 수 없다 (그런 주소는 그 문항으로 바꿔 연다).
 *   #quiz                      문항 화면 진입용. 지금 진행 중인 문항 주소(#q=번호)로 바꿔 연다.
 *   #tie                       원점수가 정확히 0인 축의 추가 A/B 선택 (있을 때만)
 *   #r=2.LUMR.12.14.-12.-13    내 결과 주소. 2 = 결과 주소 형식 v2, 유형 코드, 축별 원점수 4개(-16~16).
 *                              검사한 본인 브라우저 탭에서는 저장해 둔 답변으로 다시 채점해 전체 개인화 결과를 보여 준다.
 *                              다른 사람이 열면 유형 코드와 성향 지수만 보인다.
 *   #s=LUMR~헤드라인ID~태그ID들~원점수(또는 x)
 *                              공유 링크. content.js buildSharePayload와 같은 필드(유형·헤드라인·고른 태그·선택 시 성향 지수)만 담는다.
 *   #c=LUMR.3333.GUMR          친구 비교 링크. 유형 코드, 축별 강도(0~4), 관계 예시 조건을 충족하는 상대 유형 목록만 담는다.
 *   #t=GUOR                    유형 소개 화면 (대표 캐릭터 예시)
 *   옛 알파벳 주소(#r=1.PUMF..., #t=SUNF)는 새 주소로 바꿔서 연다. 화면에는 새 글자만 나온다.
 *
 * 답변은 이 브라우저 탭의 sessionStorage에만 둔다 (탭을 닫으면 사라짐). 서버로 보내지 않는다.
 */
(function () {
  'use strict';

  const E = window.PTScoring;
  const PC = window.PTContent;
  const QUESTIONS = window.PT_QUESTIONS || [];
  const GROUPS = window.PT_GROUPS || {};

  const CONFIG = { advanceDelay: 220, contentBase: 'data/content/' };   // advanceDelay: 답을 고른 뒤 다음 화면까지 (ms)
  const LINK_VERSION = '2';               // 결과 주소 형식. 식별자가 바뀌면 새 번호를 쓰고 옛 번호도 계속 읽게 한다
  const PROGRESS_KEY = 'pt-progress';
  const OWN_KEY = 'pt-own-result';
  const INVITE_KEY = 'pt-compare-invite';   // 검사 전에 열었던 친구 비교 링크 (검사 뒤 돌아가기용)
  const GROUP_ORDER = ['CM', 'CO', 'UM', 'UO'];
  const COMPARE_MODE = { same: '같은 방향', different: '다른 방향', boundary: '경계' };   // 친구 비교 축별 배지
  const COLUMN_ORDER = [['G', 'R'], ['G', 'A'], ['L', 'R'], ['L', 'A']];
  const CODE_RE = /^[GL][CU][MO][RA]$/;
  const D_RE = '(0|-?[1-9]|-?1[0-6])';
  const D_NC = '(?:0|-?[1-9]|-?1[0-6])';
  const DS_RE = [D_RE, D_RE, D_RE, D_RE].join('\\.');
  const RESULT_RE = new RegExp('^' + LINK_VERSION + '\\.([GL][CU][MO][RA])\\.' + DS_RE + '$');
  const ID_RE = '[A-Za-z0-9._]{1,60}';
  const SHARE_RE = new RegExp('^([GL][CU][MO][RA])~(' + ID_RE + ')~((?:' + ID_RE + ')(?:,' + ID_RE + '){0,5})?~(x|' + [D_NC, D_NC, D_NC, D_NC].join(',') + ')$');
  const COMPARE_RE = /^([GL][CU][MO][RA])\.([0-4]{4})\.(-|[GL][CU][MO][RA](?:,[GL][CU][MO][RA]){0,15})$/;

  // 알파벳 변경(v1.1) 이전 식별자 → 새 식별자. 옛 링크·옛 저장 데이터를 바꿀 때만 쓰고, 화면에는 새 글자만 보여준다.
  // 원점수·응답은 그대로 두고 글자만 바꾼다.
  const LEGACY = {
    scoringVersion: 'scoring-v1.0',
    letter: { S: 'G', P: 'L', C: 'C', U: 'U', M: 'M', N: 'O', F: 'R', A: 'A' },
    axis: { 'S/P': 'G/L', 'C/U': 'C/U', 'M/N': 'M/O', 'F/A': 'R/A' },
    codeRe: /^[SP][CU][MN][FA]$/,
    resultRe: new RegExp('^1\\.([SP][CU][MN][FA])\\.' + DS_RE + '$')
  };

  function convertLegacyCode(code) {
    return LEGACY.codeRe.test(code || '') ? code.split('').map(function (c) { return LEGACY.letter[c]; }).join('') : null;
  }
  // 옛 축 이름으로 저장된 추가 선택만 바꾼다. 모르는 키·값은 버린다.
  function convertLegacyTies(ties) {
    const out = {};
    if (ties && typeof ties === 'object') {
      Object.keys(LEGACY.axis).forEach(function (oldAxis) {
        const v = ties[oldAxis];
        if (typeof v === 'string' && Object.prototype.hasOwnProperty.call(LEGACY.letter, v)) out[LEGACY.axis[oldAxis]] = LEGACY.letter[v];
      });
    }
    return out;
  }
  // 새 축 이름 값은 그대로, 옛 축 이름 값은 바꿔서 합친다 (진행 상태용).
  function normalizeTies(ties) {
    const out = convertLegacyTies(ties);
    if (ties && typeof ties === 'object') {
      E.AXES.forEach(function (a) {
        if (ties[a.axis] === a.left || ties[a.axis] === a.right) out[a.axis] = ties[a.axis];
      });
    }
    const clean = {};
    E.AXES.forEach(function (a) { if (out[a.axis] === a.left || out[a.axis] === a.right) clean[a.axis] = out[a.axis]; });
    return clean;
  }
  function convertLegacyResultLink(str) {
    const m = LEGACY.resultRe.exec(str || '');
    return m ? LINK_VERSION + '.' + convertLegacyCode(m[1]) + '.' + m.slice(2, 6).join('.') : null;
  }

  const byId = {};
  QUESTIONS.forEach(function (q) { if (q && typeof q.id === 'string') byId[q.id] = q; });

  /* ───────── 데이터 점검 ───────── */

  function checkData(cat) {
    if (!E || !PC) return ['계산 엔진(js/scoring.js) 또는 콘텐츠 엔진(js/content.js)을 불러오지 못했어요.'];
    const errors = [];
    if (QUESTIONS.length !== 32) errors.push('문항이 32개여야 해요. 지금 ' + QUESTIONS.length + '개예요.');
    const seen = new Set();
    QUESTIONS.forEach(function (q, i) {
      if (!q || typeof q.id !== 'string') { errors.push((i + 1) + '번째 문항에 ID가 없어요.'); return; }
      if (seen.has(q.id)) errors.push(q.id + ' 문항이 중복돼요.');
      seen.add(q.id);
      if (typeof q.text !== 'string' || !q.text.trim()) errors.push(q.id + ': 문항 문구가 비어 있어요.');
      const axis = E.AXES.find(function (a) { return a.axis === q.axis; });
      const n = Number(q.id.slice(1));
      const list = !axis ? null : q.direction === 1 ? axis.plus : q.direction === -1 ? axis.minus : null;
      if (!axis) errors.push(q.id + ': 축 값이 잘못됐어요.');
      else if (!list || list.indexOf(n) === -1) errors.push(q.id + ': 계산 방향이 계산 엔진과 달라요.');
      if (q.weight !== 1) errors.push(q.id + ': 현재 명세에서는 가중치가 1이어야 해요.');
    });
    E.QUESTION_ORDER.forEach(function (id) { if (!byId[id]) errors.push(id + ' 문항이 없어요.'); });
    if (!cat) {
      errors.push('결과 콘텐츠(data/content/*.json)를 불러오지 못했어요.');
      return errors;
    }
    Object.keys(E.TYPE_NAMES).forEach(function (code) {
      const t = cat.types && cat.types[code];
      if (!t) errors.push(code + ' 유형 콘텐츠가 없어요 (types.json).');
      else if (t.name !== E.TYPE_NAMES[code]) errors.push(code + ' 유형 이름이 계산 엔진과 달라요: ' + t.name);
      if (!cat.characters || !cat.characters[code]) errors.push(code + ' 캐릭터 정보가 없어요 (characters.json).');
      if (!GROUPS[groupOf(code)]) errors.push(groupOf(code) + ' 유형군 설명이 없어요 (content/groups.js).');
    });
    return errors;
  }

  function groupOf(code) { return code.charAt(1) + code.charAt(2); }

  /* ───────── 결과 주소 (#r=) ───────── */

  function encodeResult(result) {
    return LINK_VERSION + '.' + result.typeCode + '.' + result.axes.map(function (a) { return a.D; }).join('.');
  }

  function tiesFromCode(code, ds) {
    const ties = {};
    E.AXES.forEach(function (a, i) { if (ds[i] === 0) ties[a.axis] = code.charAt(i); });
    return ties;
  }

  // 원점수 4개와 코드가 서로 맞으면 계산 결과(원점수 기반), 아니면 null.
  function scoresFor(code, ds) {
    let result;
    try { result = E.simulateScores(ds, tiesFromCode(code, ds)); } catch (e) { return null; }
    return result.typeCode === code ? result : null;
  }

  // 주소의 결과 값을 검증해서 읽는다. 형식이 틀리거나 코드와 점수가 맞지 않으면 null.
  function decodeResult(str) {
    const m = RESULT_RE.exec(str || '');
    return m ? scoresFor(m[1], m.slice(2, 6).map(Number)) : null;
  }

  /* ───────── 공유 링크 (#s=) ───────── */

  function headlineCandidates(cat, code) {
    const t = cat.types[code];
    return [t.catchphrase.strong, t.catchphrase.fallback]
      .concat(Object.keys(cat.axisExtras).map(function (l) { return cat.axisExtras[l].headline; }))
      .concat([
        { id: 'generic.allNeutral', text: cat.rules.allNeutralHeadline },
        { id: 'generic.mixedHeadline', text: PC.GENERIC_HEADLINES.mixedHeadline },
        { id: 'generic.neutral', text: cat.rules.neutralHeadline }
      ]).filter(Boolean);
  }
  function shareTagCandidates(cat, code) {
    return (cat.hashtags[code] || []).filter(function (e) { return e.displayMode !== 'characterFlavor'; })
      .concat(Object.keys(cat.axisExtras).map(function (l) { return cat.axisExtras[l].tag; }))
      .concat(cat.rules.genericTags).filter(Boolean);
  }
  // 링크에 적힌 문구가 그 유형·점수에서 나올 수 있는 것인지 (요구 글자가 코드에 있고, 점수가 있으면 강도도 맞는지)
  function plausible(entry, code, sim) {
    const req = entry.requires || {};
    const levelsOk = Object.keys(req.minLevels || {}).every(function (l) {
      const i = code.indexOf(l);
      if (i === -1) return false;
      if (!sim) return true;
      const a = sim.axes[i];
      return a.letter === l && a.level > 0 && a.level >= req.minLevels[l];
    });
    if (!levelsOk) return false;
    if (sim && req.anyBoundary && !sim.axes.some(function (a) { return a.level <= 1; })) return false;
    if (sim && entry.id === 'generic.allNeutral' && !sim.axes.every(function (a) { return a.D === 0; })) return false;
    return true;
  }

  function encodeShare(view, result, tagIds, includeScores) {
    const ids = view.shareTags.map(function (t) { return t.id; }).filter(function (id) { return tagIds.indexOf(id) !== -1; });
    return view.code + '~' + view.headline.id + '~' + ids.join(',') + '~' +
      (includeScores ? result.axes.map(function (a) { return a.D; }).join(',') : 'x');
  }

  // 공유 링크 → content.js buildSharePayload(kind 'type')와 같은 모양. 맞지 않으면 null.
  function decodeShare(cat, str) {
    const m = SHARE_RE.exec(str || '');
    if (!m || !cat) return null;
    const code = m[1];
    if (!cat.types[code]) return null;
    let sim = null;
    if (m[4] !== 'x') {
      sim = scoresFor(code, m[4].split(',').map(Number));
      if (!sim) return null;
    }
    const head = headlineCandidates(cat, code).find(function (e) { return e.id === m[2]; });
    if (!head || !plausible(head, code, sim)) return null;
    const pool = shareTagCandidates(cat, code);
    const tagIds = m[3] ? m[3].split(',') : [];
    if (tagIds.length > cat.rules.limits.shareTags || new Set(tagIds).size !== tagIds.length) return null;
    const tags = [];
    for (let i = 0; i < tagIds.length; i++) {
      const e = pool.find(function (x) { return x.id === tagIds[i]; });
      if (!e || !plausible(e, code, sim)) return null;
      tags.push(e.text);
    }
    return {
      kind: 'type', code: code, name: cat.types[code].name, character: PC.characterFor(code, cat), contentVersion: cat.rules.version,
      headline: head.text, tags: tags,
      axisDisplay: sim ? sim.axes.map(function (a) { return { axis: a.axis, left: a.left, right: a.right, leftDisplay: a.leftDisplay, rightDisplay: a.rightDisplay }; }) : []
    };
  }

  /* ───────── 친구 비교 링크 (#c=) ───────── */

  function encodeCompare(profile) {
    return profile.typeCode + '.' + profile.levels.join('') + '.' + (profile.eligibleWith.length ? profile.eligibleWith.join(',') : '-');
  }

  function decodeCompare(cat, str) {
    const m = COMPARE_RE.exec(str || '');
    if (!m || !cat || !cat.types[m[1]]) return null;
    const code = m[1];
    const partners = m[3] === '-' ? [] : m[3].split(',');
    const sorted = partners.slice().sort();
    if (new Set(partners).size !== partners.length || partners.join() !== sorted.join()) return null;
    const valid = partners.every(function (p) {
      return p !== code && Object.prototype.hasOwnProperty.call(cat.relationships.pairs, [code, p].sort().join('|'));
    });
    if (!valid) return null;
    return { typeCode: code, levels: m[2].split('').map(Number), eligibleWith: partners };
  }

  window.PTApp = {
    checkData: checkData, encodeResult: encodeResult, decodeResult: decodeResult,
    encodeShare: encodeShare, decodeShare: decodeShare, encodeCompare: encodeCompare, decodeCompare: decodeCompare,
    convertLegacyCode: convertLegacyCode, convertLegacyTies: convertLegacyTies, normalizeTies: normalizeTies,
    convertLegacyResultLink: convertLegacyResultLink
  };

  if (!document.getElementById('app')) return;

  /* ───────── 공통 도구 ───────── */

  let CAT = null;
  let dataErrors = [];
  const DEFAULT_TITLE = document.title;
  const state = { index: 0, answers: {}, ties: {}, tieIndex: 0, tieAxis: null, timer: null, view: null, result: null };
  let toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function makeButton(label, className, onClick) {
    const b = el('button', className, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  // 체크박스 한 줄. onChange(checked)
  function checkRow(label, checked, onChange, extraClass) {
    const row = el('label', 'check-row' + (extraClass ? ' ' + extraClass : ''));
    const box = el('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.addEventListener('change', function () { onChange(box.checked); });
    row.appendChild(box);
    row.appendChild(el('span', null, label));
    return row;
  }

  function load(key) {
    try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function save(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장 불가 환경이면 무시 */ }
  }
  function drop(key) {
    try { sessionStorage.removeItem(key); } catch (e) { /* 무시 */ }
  }

  // 저장소에서 읽은 값은 알려진 키·허용된 값만 남긴다.
  function cleanAnswers(obj) {
    const out = {};
    if (obj && typeof obj === 'object') {
      E.QUESTION_ORDER.forEach(function (id) {
        const v = obj[id];
        if (Number.isInteger(v) && v >= 1 && v <= 5) out[id] = v;
      });
    }
    return out;
  }
  function cleanTies(obj) {
    const out = {};
    if (obj && typeof obj === 'object') {
      E.AXES.forEach(function (a) {
        if (obj[a.axis] === a.left || obj[a.axis] === a.right) out[a.axis] = obj[a.axis];
      });
    }
    return out;
  }

  function showScreen(name) {
    ['start', 'quiz', 'tie', 'result', 'compare'].forEach(function (n) { $('screen-' + n).hidden = n !== name; });
    window.scrollTo(0, 0);
  }

  function go(hash) {
    if (location.hash.slice(1) === hash) route();
    else location.hash = hash;
  }

  function siteUrl() { return location.href.split('#')[0]; }

  function toast(message) {
    const t = $('toast');
    t.textContent = message;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  function stopTimer() {
    clearTimeout(state.timer);
    state.timer = null;
  }

  function typeName(code) { return E.TYPE_NAMES[code]; }
  function axisDef(axis) { return E.AXES.find(function (a) { return a.axis === axis; }); }

  function traitsOf(code) {
    return E.AXES.map(function (a, i) {
      return code.charAt(i) === a.left ? a.leftName : a.rightName;
    }).join(' / ');
  }

  // 캐릭터 그림: characters.json에서 이미지가 준비된(ready) 경우에만 이미지를 요청하고, 아니면 대체 이모지.
  // 경로가 '/characters/X.webp'처럼 /로 시작해도 사이트 폴더 기준 상대 경로로 읽는다 (GitHub Pages 하위 주소 대응).
  // 이미지는 512×512 정사각형·투명 배경 그대로 보여 준다 (CSS .char-img: object-fit contain, 자르거나 늘리지 않음).
  // 로딩에 실패하면 대체 이모지로 바꾸고 이미지를 지워서 다시 요청하지 않는다.
  // lazy: 16유형 목록·인접 유형처럼 화면 아래쪽 작은 그림은 스크롤해서 보일 때 불러온다 (첫 화면 로딩 속도).
  function characterSrc(character) { return String(character.imagePath).replace(/^\/+/, ''); }
  function renderVisual(box, character, lazy) {
    clear(box);
    box.removeAttribute('role');
    box.removeAttribute('aria-label');
    box.classList.remove('has-img');
    const fallback = function () {
      clear(box);
      box.classList.remove('has-img');
      box.setAttribute('data-visual', 'emoji');
      box.textContent = character.fallbackEmoji;
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', character.alt);
    };
    if (character.imagePath) {
      const img = el('img', 'char-img');
      img.alt = character.alt;
      img.width = 512;
      img.height = 512;
      img.decoding = 'async';
      if (lazy) img.loading = 'lazy';
      img.addEventListener('error', fallback, { once: true });
      img.src = characterSrc(character);
      box.classList.add('has-img');
      box.setAttribute('data-visual', 'image');
      box.appendChild(img);
    } else {
      fallback();
    }
  }
  function characterOf(code) { return PC.characterFor(code, CAT); }

  /* ───────── 진행 상태 ───────── */

  // 옛 형식으로 저장된 진행 상태·내 결과를 새 형식으로 바꿔 다시 저장한다. 응답(문항 ID별 점수)은 그대로.
  //  - 진행 상태: 계산 버전(sv)이 없거나 다르면 옛 형식 → 추가 선택의 옛 축 이름만 바꾼다
  //  - 내 결과: scoring-v1.0 → 옛 결과 주소·추가 선택을 새 알파벳으로
  function migrateLegacyStorage() {
    const p = load(PROGRESS_KEY);
    if (p && p.qv === E.QUESTIONNAIRE_VERSION && p.sv !== E.SCORING_VERSION) {
      save(PROGRESS_KEY, { qv: E.QUESTIONNAIRE_VERSION, sv: E.SCORING_VERSION, index: p.index, answers: p.answers, ties: normalizeTies(p.ties) });
    }
    const own = load(OWN_KEY);
    if (own && own.sv === LEGACY.scoringVersion) {
      const r = convertLegacyResultLink(own.r);
      if (r) {
        save(OWN_KEY, {
          qv: E.QUESTIONNAIRE_VERSION, sv: E.SCORING_VERSION, cv: own.cv || null,
          r: r, answers: own.answers, ties: convertLegacyTies(own.ties), migratedFrom: own.r
        });
      } else {
        drop(OWN_KEY);
      }
    }
  }

  function restoreProgress() {
    const p = load(PROGRESS_KEY);
    if (!p || p.qv !== E.QUESTIONNAIRE_VERSION || p.sv !== E.SCORING_VERSION) return;
    state.answers = cleanAnswers(p.answers);
    state.ties = cleanTies(p.ties);
    state.index = Number.isInteger(p.index) && p.index >= 0 && p.index < E.QUESTION_ORDER.length ? p.index : 0;
  }

  function saveProgress() {
    save(PROGRESS_KEY, { qv: E.QUESTIONNAIRE_VERSION, sv: E.SCORING_VERSION, index: state.index, answers: state.answers, ties: state.ties });
  }

  function answeredCount() {
    return E.QUESTION_ORDER.filter(function (id) { return state.answers[id] !== undefined; }).length;
  }

  // 갈 수 있는 가장 뒤 문항: 아직 답하지 않은 첫 문항(다 답했으면 마지막 문항)과 지금 진행 위치 중 뒤쪽.
  // 진행 위치까지는 언제나 돌아갈 수 있고, 그보다 뒤로는 답하지 않은 문항을 건너뛸 수 없다.
  function lastReachableIndex() {
    const missing = E.QUESTION_ORDER.findIndex(function (id) { return state.answers[id] === undefined; });
    return Math.max(missing === -1 ? E.QUESTION_ORDER.length - 1 : missing, state.index);
  }

  function questionHash(index) { return 'q=' + (index + 1); }

  // 문항을 앞으로 넘길 때만 방문 기록을 하나 쌓고, 그 기록에 "몇 번째 문항에서 왔는지"를 적어 둔다.
  // 그러면 '이전' 버튼은 브라우저 뒤로가기와 똑같이 움직여서, 버튼과 뒤로가기를 섞어 써도 기록이 꼬이지 않는다.
  function pushStep(hash, fromIndex) {
    location.hash = hash;
    history.replaceState({ ptFrom: fromIndex }, '');
  }
  function cameFrom(index) {
    const st = history.state;
    return Boolean(st) && st.ptFrom === index;
  }
  function replaceHash(hash) { location.replace(siteUrl() + '#' + hash); }

  function resetQuiz() {
    stopTimer();
    state.index = 0;
    state.answers = {};
    state.ties = {};
    state.tieIndex = 0;
    drop(PROGRESS_KEY);
  }

  /* ───────── 시작 화면 ───────── */

  function renderStart() {
    const chips = $('axis-chips');
    clear(chips);
    E.AXES.forEach(function (a) {
      const li = el('li');
      li.appendChild(el('span', 'axis-name', a.name));
      li.appendChild(el('span', 'axis-poles', a.leftName + ' ↔ ' + a.rightName));
      chips.appendChild(li);
    });

    if (dataErrors.length) {
      $('data-error').textContent = '데이터 파일을 확인해 주세요.\n' + dataErrors.join('\n');
      $('data-error').hidden = false;
    }
    $('btn-start').disabled = dataErrors.length > 0;

    const done = answeredCount();
    $('btn-resume').hidden = dataErrors.length > 0 || done === 0;
    $('btn-resume').textContent = '이어서 하기 (' + done + ' / ' + E.QUESTION_ORDER.length + ')';
    $('btn-start').textContent = done > 0 ? '처음부터 다시 하기' : '검사 시작하기';
    $('start-meta').textContent = '총 ' + E.QUESTION_ORDER.length + '문항 · 약 3~5분';

    renderTypeGrid($('start-type-grid'), null);
  }

  function renderTypeGrid(container, currentCode) {
    clear(container);
    if (!CAT) return;
    GROUP_ORDER.forEach(function (g) {
      const wrap = el('div', 'type-group');
      wrap.setAttribute('data-group', g);
      wrap.appendChild(el('p', 'type-group-label', g + ' · ' + GROUPS[g].name));
      const grid = el('div', 'type-grid');
      COLUMN_ORDER.forEach(function (col) {
        const code = col[0] + g + col[1];
        const tile = makeButton('', 'type-tile' + (code === currentCode ? ' current' : ''), function () { go('t=' + code); });
        tile.setAttribute('aria-label', code + ' ' + typeName(code));
        const v = el('span', 't-emoji');
        renderVisual(v, characterOf(code), true);
        tile.appendChild(v);
        tile.appendChild(el('span', 't-code', code));
        tile.appendChild(el('span', 't-name', typeName(code)));
        grid.appendChild(tile);
      });
      wrap.appendChild(grid);
      container.appendChild(wrap);
    });
  }

  /* ───────── 기본 문항 ───────── */

  function renderQuestion() {
    const total = E.QUESTION_ORDER.length;
    const id = E.QUESTION_ORDER[state.index];
    const q = byId[id];
    const current = state.answers[id];

    $('quiz-label').textContent = 'QUESTION ' + String(state.index + 1).padStart(2, '0');
    $('quiz-count').textContent = (state.index + 1) + ' / ' + total;
    $('progress-fill').style.width = (state.index / total * 100) + '%';
    $('question-text').textContent = q.text;
    $('question-hint').hidden = q.text.indexOf('또래') === -1;
    $('btn-prev').disabled = state.index === 0;
    $('btn-next').disabled = current === undefined;
    $('btn-next').textContent = state.index === total - 1 ? '결과 보기' : '다음';

    const box = $('options');
    clear(box);
    E.ANSWER_OPTIONS.forEach(function (opt, i) {
      const b = makeButton('', 'option', function () { answer(opt.value); });
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', current === opt.value ? 'true' : 'false');
      b.appendChild(el('span', 'num', String(i + 1)));
      b.appendChild(el('span', null, opt.label));
      box.appendChild(b);
    });
  }

  function answer(value) {
    if (state.timer) return; // 넘어가는 중 연타 방지
    const id = E.QUESTION_ORDER[state.index];
    // 답이 바뀌면 그 축의 이전 추가 선택은 updateAnswer가 지운다 (명세 2.4, 9.1)
    const next = E.updateAnswer(state.answers, state.ties, id, value);
    state.answers = next.answers;
    state.ties = next.tieBreakers;
    saveProgress();
    Array.prototype.forEach.call($('options').children, function (b, i) {
      b.setAttribute('aria-checked', E.ANSWER_OPTIONS[i].value === value ? 'true' : 'false');
    });
    $('btn-next').disabled = false;
    state.timer = setTimeout(function () { state.timer = null; nextQuestion(); }, CONFIG.advanceDelay);
  }

  function nextQuestion() {
    stopTimer();
    if (state.answers[E.QUESTION_ORDER[state.index]] === undefined) return;
    if (state.index < E.QUESTION_ORDER.length - 1) {
      const from = state.index;
      state.index += 1;
      saveProgress();
      renderQuestion();
      pushStep(questionHash(state.index), from);
    } else {
      finishQuestions();
    }
  }

  // 이전 문항으로. 바로 앞 방문 기록이 그 문항이면 뒤로가기와 같게(history.back), 아니면 주소만 바꾼다.
  // 답은 그대로 남아 있고, 다른 답을 고르면 그 답으로 바뀐다 (그 축의 추가 선택은 updateAnswer가 지움).
  function prevQuestion() {
    stopTimer();
    if (state.index === 0) return;
    if (cameFrom(state.index - 1)) {
      history.back();
      return;
    }
    state.index -= 1;
    saveProgress();
    renderQuestion();
    replaceHash(questionHash(state.index));
  }

  function finishQuestions() {
    const missing = E.QUESTION_ORDER.findIndex(function (id) { return state.answers[id] === undefined; });
    if (missing !== -1) {
      state.index = missing;
      saveProgress();
      renderQuestion();
      replaceHash(questionHash(missing));
      toast('아직 답하지 않은 문항이 있어요');
      return;
    }
    const result = E.scoreTest(state.answers, state.ties);
    if (result.pending.length) {
      state.tieIndex = tieAxesOf(result).indexOf(result.pending[0]);
      pushStep('tie', state.index);
    } else {
      showOwnResult(result);
    }
  }

  /* ───────── 50:50 추가 선택 (명세 9장) ───────── */

  function tieAxesOf(result) {
    return result.axes.filter(function (a) { return a.D === 0; }).map(function (a) { return a.axis; });
  }

  function renderTie(result) {
    const tieAxes = tieAxesOf(result);
    if (state.tieIndex < 0 || state.tieIndex >= tieAxes.length) state.tieIndex = 0;
    const axis = tieAxes[state.tieIndex];
    state.tieAxis = axis;
    $('tie-count').textContent = '추가 확인 ' + (state.tieIndex + 1) + ' / ' + tieAxes.length;

    const box = $('tie-options');
    clear(box);
    // 선택지 문장만 보여준다. 성향 글자(G/L 등)는 보여주지 않는다.
    E.TIE_QUESTIONS[axis].options.forEach(function (opt, i) {
      const b = makeButton('', 'option option-card', function () { chooseTie(axis, opt.value); });
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', state.ties[axis] === opt.value ? 'true' : 'false');
      b.appendChild(el('span', 'num', String(i + 1)));
      b.appendChild(el('span', null, opt.text));
      box.appendChild(b);
    });
  }

  function chooseTie(axis, value) {
    if (state.timer) return;
    const next = Object.assign({}, state.ties);
    next[axis] = value;
    state.ties = next;
    saveProgress();
    const opts = E.TIE_QUESTIONS[axis].options;
    Array.prototype.forEach.call($('tie-options').children, function (b, i) {
      b.setAttribute('aria-checked', opts[i].value === value ? 'true' : 'false');
    });
    state.timer = setTimeout(function () {
      state.timer = null;
      const result = E.scoreTest(state.answers, state.ties);
      const tieAxes = tieAxesOf(result);
      if (state.tieIndex < tieAxes.length - 1) {
        state.tieIndex += 1;
        renderTie(result);
        window.scrollTo(0, 0);
      } else if (result.pending.length) {
        state.tieIndex = tieAxes.indexOf(result.pending[0]);
        renderTie(result);
        window.scrollTo(0, 0);
      } else {
        showOwnResult(result);
      }
    }, CONFIG.advanceDelay);
  }

  function prevTie() {
    stopTimer();
    if (state.tieIndex > 0) {
      state.tieIndex -= 1;
      renderTie(E.scoreTest(state.answers, state.ties));
    } else if (cameFrom(E.QUESTION_ORDER.length - 1)) {
      history.back();
    } else {
      state.index = E.QUESTION_ORDER.length - 1;
      saveProgress();
      replaceHash(questionHash(state.index));
    }
  }

  /* ───────── 결과 ───────── */

  function showOwnResult(result) {
    const encoded = encodeResult(result);
    save(OWN_KEY, {
      qv: E.QUESTIONNAIRE_VERSION, sv: E.SCORING_VERSION, cv: CAT.rules.version,
      r: encoded, answers: state.answers, ties: state.ties
    });
    drop(PROGRESS_KEY);
    go('r=' + encoded);
  }

  // 이 브라우저에서 방금 검사한 결과면 저장된 답변으로 다시 채점한다 (문항별 공감 문구·응답 패턴 포함).
  function ownResultFor(raw) {
    const own = load(OWN_KEY);
    if (!own || own.r !== raw || own.qv !== E.QUESTIONNAIRE_VERSION || own.sv !== E.SCORING_VERSION) return null;
    try {
      const result = E.scoreTest(cleanAnswers(own.answers), cleanTies(own.ties));
      return result.typeCode && encodeResult(result) === raw ? result : null;
    } catch (e) {
      return null;
    }
  }
  function currentOwnResult() {
    const own = load(OWN_KEY);
    return own && typeof own.r === 'string' ? ownResultFor(own.r) : null;
  }

  function reviewAnswers() {
    const own = load(OWN_KEY);
    stopTimer();
    state.answers = cleanAnswers(own && own.answers);
    state.ties = cleanTies(own && own.ties);
    state.index = 0;
    saveProgress();
    go('quiz');
  }

  // 결과 카드 (1~3): 캐릭터, 코드, 이름, 성향, 캐치프레이즈(헤드라인), 해시태그
  function renderCard(code, eyebrow, headlineText, tagTexts) {
    $('screen-result').setAttribute('data-group', groupOf(code));
    $('screen-result').setAttribute('data-code', code);
    document.title = code + ' ' + typeName(code) + ' — 사람 유형 검사';
    $('result-eyebrow').textContent = eyebrow;
    renderVisual($('result-visual'), characterOf(code));
    $('result-code').textContent = code;
    $('result-name').textContent = typeName(code);
    $('result-traits').textContent = traitsOf(code);

    $('result-catch').hidden = !headlineText;
    $('result-catch').textContent = headlineText ? '“' + headlineText + '”' : '';

    const tags = $('result-hashtags');
    clear(tags);
    (tagTexts || []).forEach(function (h) { tags.appendChild(el('span', null, h)); });
    tags.hidden = tags.children.length === 0;
  }

  function hideDetailSections() {
    ['sec-bars', 'sec-pairs', 'sec-moments', 'sec-points', 'sec-fact', 'sec-archetype', 'story-note', 'sec-adjacent', 'sec-compare', 'share-panel']
      .forEach(function (id) { $(id).hidden = true; });
    clear($('share-panel'));
    clear($('result-notices'));
  }

  // 내 결과: content.js buildResultContent가 고른 콘텐츠만 그린다. 비어 있는 섹션은 숨긴다.
  function renderOwn(result) {
    const view = PC.buildResultContent(result, CAT);
    const L = CAT.rules.labels;
    state.view = view;
    state.result = result;
    hideDetailSections();

    renderCard(view.code, '당신의 사람 유형은?', view.headline.text, view.tags.map(function (t) { return t.text; }));
    renderOwnNotices(view);
    renderActions($('result-actions'), 'own');

    renderBars(view.axisDisplay, view.highlightAxes, true);
    $('bars-title').textContent = '나의 성향 분석';

    renderList($('sec-pairs'), $('result-pairs'), view.pairs);
    $('pairs-label').textContent = L.interpretation;
    renderList($('sec-moments'), $('result-moments'), view.resonance);
    $('moments-title').textContent = L.directEvidence;
    renderPoints(view.charmPoints, view.misunderstandingPoints, L.interpretation);
    renderFact(view.realityCheck, L.characterJoke);
    renderArchetype(view.archetypeExamples, L);

    $('story-note').hidden = Boolean(view.archetypeExamples);
    if (!view.archetypeExamples) {
      $('story-note-text').textContent = '이 유형의 대표 캐릭터 설명은 네 가지 축이 모두 뚜렷하게 나타날 때 결과에 함께 보여 드려요. 유형 소개에서 대표 캐릭터 예시를 볼 수 있어요.';
      $('story-note-link').textContent = view.code + ' 유형 소개 보기 →';
    }

    renderGroup(view.code);
    renderAdjacent(result, view.adjacentTypes);
    $('sec-compare').hidden = false;
    renderInviteBox($('compare-invite'), result);
    renderActions($('result-actions-bottom'), 'own');
    renderTypeGrid($('result-type-grid'), view.code);
  }

  // 공유받은 결과: 공유 링크에 담긴 필드(payload)만 그린다.
  function renderShared(payload) {
    hideDetailSections();
    renderCard(payload.code, '공유받은 결과', payload.headline, payload.tags);
    $('result-notices').appendChild(el('div', 'notice', '공유한 사람이 고른 내용만 보여요. 문항별 응답과 세부 분석은 담겨 있지 않아요.'));
    renderActions($('result-actions'), 'shared');
    if (payload.axisDisplay.length) {
      renderBars(payload.axisDisplay.map(function (a) {
        const d = axisDef(a.axis);
        return { axis: a.axis, name: d.name, left: a.left, right: a.right, leftName: d.leftName, rightName: d.rightName, leftDisplay: a.leftDisplay, rightDisplay: a.rightDisplay };
      }), [], false);
      $('bars-title').textContent = '성향 지수';
    }
    renderGroup(payload.code);
    renderActions($('result-actions-bottom'), 'shared');
    renderTypeGrid($('result-type-grid'), payload.code);
  }

  // 유형 소개 화면: 유형의 대표 캐릭터 예시. 개인 결과가 아니라는 표시를 붙인다.
  function renderTypePage(code) {
    const t = CAT.types[code];
    const L = CAT.rules.labels;
    state.view = null;
    hideDetailSections();
    renderCard(code, '16가지 사람 유형', t.catchphrase.strong.text, (CAT.hashtags[code] || []).map(function (h) { return h.text; }));
    $('result-notices').appendChild(el('div', 'notice', L.archetypeExample));
    renderActions($('result-actions'), 'type');
    renderPoints(t.charmPoints, t.misunderstandingPoints, L.interpretation);
    renderFact(t.realityCheck, L.characterJoke);
    renderArchetype({
      label: L.archetypeExample, paragraphs: t.baseDescription.paragraphs, sceneCandidates: t.sceneCandidates,
      situations: t.situations, possibleQuotes: t.possibleQuotes, flavorTags: []
    }, L);
    renderGroup(code);
    renderActions($('result-actions-bottom'), 'type');
    renderTypeGrid($('result-type-grid'), code);
  }

  function renderOwnNotices(view) {
    const box = $('result-notices');
    view.notes.forEach(function (note) {
      const n = el('div', 'notice');
      n.appendChild(el('p', null, note));
      if (note === CAT.rules.reviewNote) n.appendChild(makeButton('응답 다시 확인하기', 'btn-text btn-link', reviewAnswers));
      box.appendChild(n);
    });
    const invite = decodeCompare(CAT, load(INVITE_KEY));
    if (invite) {
      const n = el('div', 'notice');
      n.appendChild(el('p', null, '친구가 보낸 비교 요청이 있어요 (' + invite.typeCode + ' ' + typeName(invite.typeCode) + ').'));
      n.appendChild(makeButton('비교 보러 가기', 'btn-text btn-link', function () { go('c=' + load(INVITE_KEY)); }));
      box.appendChild(n);
    }
  }

  // 축별 막대. full = 내 결과(강도 배지·설명·패턴 안내 포함), 아니면 공유받은 성향 지수만.
  function renderBars(axes, highlightAxes, full) {
    $('sec-bars').hidden = false;
    const box = $('result-bars');
    clear(box);
    axes.forEach(function (a) { box.appendChild(axisRow(a, highlightAxes.indexOf(a.axis) !== -1, full)); });
    const line = $('highlight-line');
    line.hidden = !full;
    if (full) {
      const top = axes.filter(function (a) { return highlightAxes.indexOf(a.axis) !== -1; });
      line.textContent = top.length
        ? '가장 두드러지는 성향: ' + top.map(function (a) {
          return (a.letter === a.left ? a.leftName : a.rightName) + ' ' + Math.max(a.leftDisplay, a.rightDisplay) + '%';
        }).join(', ')
        : '75% 이상으로 두드러지는 대표 성향은 없어요. 축마다 기운 정도를 확인해 보세요.';
    }
    $('bars-fine').textContent = CAT.rules.labels.percentage;
  }

  function axisRow(a, isTop, full) {
    const row = el('div', 'bar-row' + (isTop ? ' top' : ''));
    row.setAttribute('data-axis', a.axis);

    const head = el('div', 'bar-head');
    head.appendChild(el('span', 'bar-axis', a.name));
    const badges = el('span', 'badges');
    if (isTop) badges.appendChild(el('span', 'badge badge-top', '대표 성향'));
    if (full) badges.appendChild(el('span', 'badge badge-level', a.levelName));
    head.appendChild(badges);
    row.appendChild(head);

    const leftWins = a.leftDisplay > a.rightDisplay;
    const rightWins = a.rightDisplay > a.leftDisplay;
    const labels = el('div', 'bar-labels');
    labels.appendChild(el('span', leftWins ? 'win' : null, a.left + ' ' + a.leftName + ' ' + a.leftDisplay + '%'));
    labels.appendChild(el('span', rightWins ? 'win' : null, a.right + ' ' + a.rightName + ' ' + a.rightDisplay + '%'));
    row.appendChild(labels);

    const track = el('div', 'bar-track');
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', a.leftName + ' ' + a.leftDisplay + '%, ' + a.rightName + ' ' + a.rightDisplay + '%' + (full ? ', ' + a.levelName : ''));
    const fromRight = full ? a.letter === a.right : rightWins;
    const fill = el('div', 'bar-fill ' + (fromRight ? 'from-right' : 'from-left') + (leftWins || rightWins ? '' : ' even'));
    fill.style.width = (fromRight ? a.rightDisplay : a.leftDisplay) + '%';
    track.appendChild(fill);
    track.appendChild(el('div', 'bar-mid'));
    row.appendChild(track);

    if (full) {
      if (a.text) row.appendChild(el('p', 'axis-msg', a.text));
      [a.patternNote, a.tieNote].filter(Boolean).forEach(function (n) { row.appendChild(el('p', 'axis-note', n)); });
    }
    return row;
  }

  // items: [{text}] 또는 문자열 배열. 비어 있으면 섹션을 숨긴다.
  function renderList(section, list, items) {
    clear(list);
    (items || []).forEach(function (it) {
      const text = typeof it === 'string' ? it : it && it.text;
      if (typeof text === 'string' && text.trim()) list.appendChild(el('li', null, text));
    });
    section.hidden = list.children.length === 0;
  }

  function renderPoints(charms, misunderstandings, label) {
    const c = (charms || [])[0];
    const m = (misunderstandings || [])[0];
    $('result-charm').textContent = c ? c.text : '';
    $('result-misunderstood').textContent = m ? m.text : '';
    $('charm-card').hidden = !c;
    $('mis-card').hidden = !m;
    $('points-label').textContent = label;
    $('sec-points').hidden = !(c || m);
  }

  function renderFact(entry, label) {
    $('result-factbomb').textContent = entry ? entry.text : '';
    $('fact-label').textContent = label;
    $('sec-fact').hidden = !entry;
  }

  function renderArchetype(ax, L) {
    $('sec-archetype').hidden = !ax;
    if (!ax) return;
    $('archetype-label').textContent = ax.label;
    const desc = $('archetype-desc');
    clear(desc);
    (ax.paragraphs || []).forEach(function (p) { desc.appendChild(el('p', null, p)); });

    renderList($('archetype-scenes-wrap'), $('archetype-scenes'), ax.sceneCandidates);

    const dl = $('archetype-situations');
    clear(dl);
    Object.keys(ax.situations || {}).forEach(function (k) {
      const e = ax.situations[k];
      if (!e || !e.text) return;
      dl.appendChild(el('dt', null, k));
      dl.appendChild(el('dd', null, e.text));
    });
    $('archetype-situations-wrap').hidden = dl.children.length === 0;

    const quotes = $('archetype-quotes');
    clear(quotes);
    (ax.possibleQuotes || []).forEach(function (q) { quotes.appendChild(el('li', null, '“' + q.text + '”')); });
    $('archetype-quotes-wrap').hidden = quotes.children.length === 0;

    const tags = $('archetype-tags');
    clear(tags);
    (ax.flavorTags || []).forEach(function (t) { tags.appendChild(el('span', null, t.text)); });
    $('flavor-label').textContent = L.characterFlavor;
    $('archetype-tags-wrap').hidden = tags.children.length === 0;
  }

  function renderGroup(code) {
    const g = groupOf(code);
    $('group-title').textContent = g + ' · ' + GROUPS[g].name;
    $('group-desc').textContent = GROUPS[g].desc;
  }

  function renderAdjacent(result, adjacent) {
    const box = $('result-adjacent');
    clear(box);
    adjacent.forEach(function (adj) {
      const code = adj.code;
      let i = 0;
      while (i < 4 && code.charAt(i) === result.typeCode.charAt(i)) i += 1;
      const a = result.axes[i];
      const tile = makeButton('', 'adjacent-tile', function () { go('t=' + code); });
      tile.setAttribute('data-group', groupOf(code));
      const v = el('span', 't-emoji');
      renderVisual(v, characterOf(code), true);
      tile.appendChild(v);
      const textBox = el('span', 'adj-text');
      textBox.appendChild(el('span', 't-code', code));
      textBox.appendChild(el('span', 't-name', adj.name));
      textBox.appendChild(el('span', 'adj-why', a.name + '이 경계에 가까워요'));
      tile.appendChild(textBox);
      box.appendChild(tile);
    });
    $('sec-adjacent').hidden = adjacent.length === 0;
  }

  function startQuizButton(label, wide) {
    const b = makeButton(label, 'btn btn-primary' + (wide ? ' btn-wide' : ''), function () {
      resetQuiz();
      go('quiz');
    });
    b.disabled = dataErrors.length > 0;
    return b;
  }

  function renderActions(container, mode) {
    clear(container);
    if (mode === 'own') {
      container.appendChild(makeButton('결과 공유하기', 'btn btn-primary', openSharePanel));
      container.appendChild(makeButton('친구와 비교하기', 'btn btn-secondary', function () {
        $('sec-compare').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }));
      container.appendChild(makeButton('다시 검사하기', 'btn btn-secondary btn-wide', function () {
        resetQuiz();
        go('quiz');
      }));
    } else if (mode === 'shared') {
      container.appendChild(startQuizButton('나도 검사하기', false));
      const code = $('screen-result').getAttribute('data-code');
      container.appendChild(makeButton('유형 소개 보기', 'btn btn-secondary', function () { go('t=' + code); }));
    } else {
      container.appendChild(startQuizButton('검사하러 가기', true));
    }
  }

  /* ───────── 공유 (사용자가 직접 고르고 동의한 내용만) ───────── */

  function shareCardTitle(id) {
    const card = CAT.rules.shareCards.find(function (c) { return c.id === id; });
    return card ? card.title : id;
  }

  function scoreSummary(axisDisplay) {
    return axisDisplay.map(function (a) {
      const d = axisDef(a.axis);
      if (a.leftDisplay === a.rightDisplay) return d.leftName + '·' + d.rightName + ' 50%';
      return a.leftDisplay > a.rightDisplay ? d.leftName + ' ' + a.leftDisplay + '%' : d.rightName + ' ' + a.rightDisplay + '%';
    }).join(' · ');
  }

  // 공유 문구: buildSharePayload가 돌려준 필드만 쓴다.
  function shareMessage(payload) {
    const lines = [];
    if (payload.kind === 'type') {
      lines.push(payload.character.fallbackEmoji + ' 나의 사람 유형은 ' + payload.code + ' — ' + payload.name + '!');
      if (payload.headline) lines.push('“' + payload.headline + '”');
      if (payload.tags.length) lines.push(payload.tags.join(' '));
      if (payload.axisDisplay.length) lines.push(scoreSummary(payload.axisDisplay));
    } else {
      lines.push(payload.code + ' ' + payload.name + ' — ' + shareCardTitle('facts'));
      payload.resonanceTexts.forEach(function (t) { lines.push('· ' + t); });
    }
    lines.push(CAT.rules.shareCTA);
    return lines.join('\n');
  }

  /* ───────── 공유 카드 이미지 (SNS용 PNG) ─────────
   * 캔버스에 1080×1920 카드를 그린다. 글은 공유 payload(buildSharePayload)나 비교 결과(compareWithProfile)에 담긴
   * contentRules.shareCards 필드만 쓰고, 그림은 유형 코드로 정해지는 캐릭터 이미지다 (응답·문항·패턴·추가 선택은 넣지 않는다).
   * 캐릭터 이미지를 다 불러온 뒤에 그린다. 불러오지 못하면 그 자리에 대체 이모지를 그린다.
   * 이미지는 사이트와 같은 출처 파일이라 캔버스를 PNG로 내보낼 수 있다. 색은 style.css의 유형군 색(--accent 등)을 그대로 쓴다.
   */
  const CARD = { w: 1080, h: 1920, pad: 72, minArt: 400, maxArt: 720 };
  const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  // 카드에 들어갈 내용. type: code·name·headline·tags·axisDisplay / facts: code·name·resonanceTexts / friends: codes·names·headline·axisComparisons
  function shareCardSpec(kind, data) {
    const blank = { kind: kind, title: shareCardTitle(kind), codes: [], names: [], headline: null, tags: [], bars: [], lines: [], rows: [] };
    if (kind === 'type') {
      return Object.assign(blank, {
        codes: [data.code], names: [data.name], headline: data.headline, tags: data.tags.slice(),
        bars: data.axisDisplay.map(function (a) {
          const d = axisDef(a.axis);
          return { leftLabel: a.left + ' ' + d.leftName + ' ' + a.leftDisplay + '%', rightLabel: a.right + ' ' + d.rightName + ' ' + a.rightDisplay + '%', leftDisplay: a.leftDisplay, rightDisplay: a.rightDisplay };
        })
      });
    }
    if (kind === 'facts') return Object.assign(blank, { codes: [data.code], names: [data.name], lines: data.resonanceTexts.slice() });
    if (kind === 'friends') {
      return Object.assign(blank, {
        codes: data.codes.slice(), names: data.names.slice(), headline: data.headline,
        rows: data.axisComparisons.map(function (c) { return { label: axisDef(c.axis).name, value: COMPARE_MODE[c.mode] }; })
      });
    }
    return null;
  }

  function loadCharacterImage(character) {
    return new Promise(function (resolve) {
      if (!character.imagePath) { resolve(null); return; }
      const img = new Image();
      img.onload = function () { resolve(img.naturalWidth > 0 ? img : null); };
      img.onerror = function () { resolve(null); };
      img.src = characterSrc(character);
    });
  }

  function cardColors(code) {
    const probe = el('div');
    if (code) probe.setAttribute('data-group', groupOf(code));
    document.body.appendChild(probe);
    const cs = getComputedStyle(probe);
    const v = function (name) { return cs.getPropertyValue(name).trim(); };
    const colors = { accent: v('--accent'), soft: v('--accent-soft'), ink: v('--ink'), muted: v('--muted'), line: v('--line'), navySoft: v('--navy-soft') };
    document.body.removeChild(probe);
    return colors;
  }

  function cardAddress() {
    return siteUrl().replace(/^https?:\/\//, '').replace(/index\.html$/, '').replace(/\/$/, '');
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // 글자 폭에 맞춰 줄바꿈 (띄어쓰기에서 먼저 끊고, 한 단어가 너무 길면 글자 단위로). maxLines를 넘으면 마지막 줄 끝을 …로.
  function wrapText(ctx, str, maxW, maxLines) {
    const lines = [];
    let line = '';
    (String(str).match(/\S+\s*/g) || []).forEach(function (tok) {
      if (ctx.measureText((line + tok).trimEnd()).width <= maxW) { line += tok; return; }
      if (line.trim()) lines.push(line.trimEnd());
      line = '';
      Array.from(tok).forEach(function (ch) {
        if (line && ctx.measureText((line + ch).trimEnd()).width > maxW) { lines.push(line.trimEnd()); line = ''; }
        line += ch;
      });
    });
    if (line.trim()) lines.push(line.trimEnd());
    if (maxLines && lines.length > maxLines) {
      let last = lines[maxLines - 1];
      while (last && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines.length = maxLines;
      lines[maxLines - 1] = last + '…';
    }
    return lines;
  }

  // 정사각형 칸 안에 캐릭터를 비율 그대로(contain) 그린다. 이미지가 없으면 대체 이모지.
  function drawCharacter(ctx, img, character, x, y, size) {
    if (img) {
      const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
      const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x + (size - w) / 2, y + (size - h) / 2, w, h);
    } else {
      ctx.save();
      ctx.font = Math.round(size * 0.5) + 'px ' + EMOJI_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(character.fallbackEmoji, x + size / 2, y + size / 2);
      ctx.restore();
    }
  }

  // characters: 테스트에서 이미지 로딩 실패를 확인할 때만 넘긴다 (기본은 유형 코드의 캐릭터)
  function drawShareCard(spec, characters) {
    const chars = characters || spec.codes.map(characterOf);
    const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready.catch(function () {}) : Promise.resolve();
    return fontsReady.then(function () {
      return Promise.all(chars.map(loadCharacterImage));
    }).then(function (imgs) {
      const canvas = document.createElement('canvas');
      canvas.width = CARD.w;
      canvas.height = CARD.h;
      const ctx = canvas.getContext('2d');
      const family = getComputedStyle(document.body).fontFamily;
      const col = cardColors(spec.kind === 'friends' ? null : spec.codes[0]);
      const texts = [];
      const W = CARD.w, P = CARD.pad, inner = W - P * 2;
      const font = function (size, weight) { ctx.font = weight + ' ' + size + 'px ' + family; };
      ctx.textBaseline = 'top';
      const write = function (lines, x, y, lh, align, color) {
        ctx.fillStyle = color;
        ctx.textAlign = align;
        lines.forEach(function (l, i) { ctx.fillText(l, x, y + i * lh); });
      };
      const spaced = function (px) { if ('letterSpacing' in ctx) ctx.letterSpacing = px + 'px'; };

      // 위에서 아래로 쌓을 블록 (높이를 먼저 재고, 남는 높이로 캐릭터 크기를 정한다)
      const blocks = [];
      const add = function (h, gap, paint) { blocks.push({ h: h, gap: gap, paint: paint }); };

      font(36, 700);
      add(44, 28, function (y) { write([spec.title], W / 2, y, 44, 'center', spec.kind === 'friends' ? col.ink : col.accent); });
      texts.push(spec.title);

      let art = null;   // 캐릭터 블록 (크기는 나중에 정함)
      if (spec.kind === 'friends') {
        const gapX = 56, cell = (inner - gapX) / 2;
        font(44, 800);
        const nameLines = spec.names.map(function (n) { return wrapText(ctx, n, cell, 2); });
        const nameH = Math.max(nameLines[0].length, nameLines[1].length) * 56;
        add(cell + 16 + 34 + 50 + nameH, 40, function (y) {
          spec.codes.forEach(function (code, i) {
            const x = P + i * (cell + gapX);
            const c = cardColors(code);
            ctx.fillStyle = c.soft;
            roundRect(ctx, x, y, cell, cell, 36);
            ctx.fill();
            drawCharacter(ctx, imgs[i], chars[i], x + 16, y + 16, cell - 32);
            font(26, 700); write([i === 0 ? '나' : '친구'], x + cell / 2, y + cell + 16, 34, 'center', col.muted);
            font(40, 800); spaced(6); write([code], x + cell / 2, y + cell + 50, 50, 'center', c.accent); spaced(0);
            font(44, 800); write(nameLines[i], x + cell / 2, y + cell + 100, 56, 'center', col.ink);
          });
          font(64, 700); write(['×'], W / 2, y + cell / 2 - 36, 72, 'center', col.muted);
        });
        texts.push.apply(texts, spec.codes.concat(spec.names));
      } else {
        art = { h: 0 };
        add(0, 32, function (y) { drawCharacter(ctx, imgs[0], chars[0], (W - art.h) / 2, y, art.h); });
        art.block = blocks[blocks.length - 1];
        font(44, 800);
        add(52, 6, function (y) { font(44, 800); spaced(8); write([spec.codes[0]], W / 2, y, 52, 'center', col.accent); spaced(0); });
        font(76, 800);
        const nameLines = wrapText(ctx, spec.names[0], inner, 2);
        add(nameLines.length * 92, 32, function (y) { font(76, 800); write(nameLines, W / 2, y, 92, 'center', col.ink); });
        texts.push(spec.codes[0], spec.names[0]);
      }

      if (spec.headline) {
        font(40, 700);
        const hl = wrapText(ctx, '“' + spec.headline + '”', inner - 64, 4);
        add(hl.length * 58 + 60, 28, function (y) {
          ctx.fillStyle = 'rgba(255, 255, 255, .72)';
          roundRect(ctx, P, y, inner, hl.length * 58 + 60, 32);
          ctx.fill();
          font(40, 700); write(hl, W / 2, y + 30, 58, 'center', col.ink);
        });
        texts.push(spec.headline);
      }

      if (spec.tags.length) {
        font(34, 700);
        const tl = wrapText(ctx, spec.tags.join('   '), inner, 2);
        add(tl.length * 48, 32, function (y) { font(34, 700); write(tl, W / 2, y, 48, 'center', col.accent); });
        texts.push.apply(texts, spec.tags);
      }

      if (spec.bars.length) {
        const rowH = 62, rowGap = 22, boxPad = 32;
        const boxH = spec.bars.length * rowH + (spec.bars.length - 1) * rowGap + boxPad * 2;
        add(boxH, 36, function (y) {
          ctx.fillStyle = '#ffffff';
          roundRect(ctx, P, y, inner, boxH, 32);
          ctx.fill();
          spec.bars.forEach(function (b, i) {
            const ry = y + boxPad + i * (rowH + rowGap), x0 = P + boxPad, tw = inner - boxPad * 2;
            const leftWins = b.leftDisplay > b.rightDisplay, rightWins = b.rightDisplay > b.leftDisplay;
            font(28, leftWins ? 800 : 500); write([b.leftLabel], x0, ry, 36, 'left', leftWins ? col.ink : col.muted);
            font(28, rightWins ? 800 : 500); write([b.rightLabel], x0 + tw, ry, 36, 'right', rightWins ? col.ink : col.muted);
            const ty = ry + 46;
            ctx.fillStyle = col.line;
            roundRect(ctx, x0, ty, tw, 16, 8);
            ctx.fill();
            const pct = rightWins ? b.rightDisplay : b.leftDisplay;
            const fw = Math.max(16, tw * pct / 100);
            ctx.save();
            ctx.globalAlpha = leftWins || rightWins ? 1 : 0.35;
            ctx.fillStyle = col.accent;
            roundRect(ctx, rightWins ? x0 + tw - fw : x0, ty, fw, 16, 8);
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = 'rgba(255, 255, 255, .9)';
            ctx.fillRect(x0 + tw / 2 - 1.5, ty, 3, 16);
          });
        });
        spec.bars.forEach(function (b) { texts.push(b.leftLabel, b.rightLabel); });
      }

      if (spec.lines.length) {
        font(34, 600);
        const wrapped = spec.lines.map(function (l) { return wrapText(ctx, l, inner - 112, 4); });
        const itemH = wrapped.map(function (w) { return w.length * 50 + 48; });
        const total = itemH.reduce(function (s, h) { return s + h; }, 0) + (itemH.length - 1) * 16;
        add(total, 36, function (y) {
          let cy = y;
          wrapped.forEach(function (w, i) {
            ctx.fillStyle = '#ffffff';
            roundRect(ctx, P, cy, inner, itemH[i], 28);
            ctx.fill();
            font(34, 800); write(['✓'], P + 32, cy + 24, 50, 'left', col.accent);
            font(34, 600); write(w, P + 80, cy + 24, 50, 'left', col.ink);
            cy += itemH[i] + 16;
          });
        });
        texts.push.apply(texts, spec.lines);
      }

      if (spec.rows.length) {
        const rowH = 72, boxPad = 20;
        const boxH = spec.rows.length * rowH + boxPad * 2;
        add(boxH, 36, function (y) {
          ctx.fillStyle = '#ffffff';
          roundRect(ctx, P, y, inner, boxH, 32);
          ctx.fill();
          spec.rows.forEach(function (r, i) {
            const ry = y + boxPad + i * rowH;
            if (i) { ctx.fillStyle = col.line; ctx.fillRect(P + 32, ry, inner - 64, 2); }
            font(32, 700); write([r.label], P + 36, ry + 18, 40, 'left', col.ink);
            font(30, 700); write([r.value], P + inner - 36, ry + 20, 40, 'right', col.muted);
          });
        });
        spec.rows.forEach(function (r) { texts.push(r.label, r.value); });
      }

      const cta = CAT.rules.shareCTA, foot = '사람 유형 검사 · ' + cardAddress();
      add(90, 0, function (y) {
        font(38, 800); write([cta], W / 2, y, 48, 'center', col.ink);
        font(26, 500); write([foot], W / 2, y + 58, 32, 'center', col.muted);
      });
      texts.push(cta, foot);

      // 캐릭터 크기 = 남는 높이 (최소·최대 사이). 그래도 남으면 블록 사이를 조금씩 벌리고 위아래 가운데 정렬.
      const used = blocks.reduce(function (s, b) { return s + b.h + b.gap; }, 0);
      if (art) {
        art.h = Math.max(CARD.minArt, Math.min(CARD.maxArt, CARD.h - P * 2 - used));
        art.block.h = art.h;
      }
      const total = blocks.reduce(function (s, b) { return s + b.h + b.gap; }, 0);
      const spread = Math.max(0, Math.min(56, (CARD.h - P * 2 - total) / (blocks.length + 1)));
      ctx.fillStyle = spec.kind === 'friends' ? col.navySoft : col.soft;
      ctx.fillRect(0, 0, W, CARD.h);
      let y = Math.max(P, (CARD.h - total - spread * (blocks.length - 1)) / 2);
      blocks.forEach(function (b) { b.paint(y); y += b.h + b.gap + spread; });
      return { canvas: canvas, visuals: imgs.map(function (i) { return i ? 'image' : 'emoji'; }), texts: texts };
    });
  }

  function makeCardImage(spec) {
    return drawShareCard(spec).then(function (res) {
      return new Promise(function (resolve) {
        const done = function (blob) {
          resolve({ blob: blob, url: blob ? URL.createObjectURL(blob) : null, visuals: res.visuals, texts: res.texts, width: res.canvas.width, height: res.canvas.height });
        };
        try { res.canvas.toBlob(done, 'image/png'); } catch (e) { done(null); }
      });
    }).catch(function () { return { blob: null, url: null, visuals: [], texts: [], width: 0, height: 0 }; });
  }

  // 미리보기 카드: 내용(spec)이 바뀔 때만 다시 그린다. 다 그리기 전에 내용이 또 바뀌면 앞의 결과는 버린다.
  function cardController(onReady) {
    let key = null, ready = null;
    return {
      update: function (spec) {
        const k = JSON.stringify(spec);
        if (k === key) return;
        key = k;
        if (ready && ready.url) URL.revokeObjectURL(ready.url);
        ready = null;
        makeCardImage(spec).then(function (res) {
          if (k !== key) { if (res.url) URL.revokeObjectURL(res.url); return; }
          ready = res;
          onReady();
        });
      },
      get: function () { return ready; },
      dispose: function () { if (ready && ready.url) URL.revokeObjectURL(ready.url); ready = null; key = null; }
    };
  }

  function cardPreview(ctrl) {
    const box = el('div', 'share-card');
    const ready = ctrl.get();
    if (!ready) {
      box.setAttribute('data-state', 'loading');
      box.appendChild(el('p', 'fine', '카드 이미지를 만드는 중…'));
    } else if (!ready.url) {
      box.setAttribute('data-state', 'error');
      box.appendChild(el('p', 'fine', '카드 이미지를 만들지 못했어요. 문구·링크 공유는 그대로 쓸 수 있어요.'));
    } else {
      box.setAttribute('data-state', 'ready');
      box.setAttribute('data-visuals', ready.visuals.join(','));
      const img = el('img', 'share-card-img');
      img.alt = '공유 카드 이미지 미리보기';
      img.width = ready.width;
      img.height = ready.height;
      img.src = ready.url;
      box.appendChild(img);
    }
    return box;
  }
  function cardReady(ctrl) { const r = ctrl.get(); return Boolean(r && r.url); }

  function canShareFiles() {
    try {
      return typeof File === 'function' && typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [new File([''], 'card.png', { type: 'image/png' })] });
    } catch (e) { return false; }
  }
  function cardButtonLabel() { return canShareFiles() ? '카드 이미지 공유' : '카드 이미지 저장'; }

  // 파일 공유를 지원하는 휴대폰에서는 공유 창으로, 아니면 PNG 파일로 저장한다.
  function shareCardImage(ready, filename) {
    if (!ready || !ready.blob) return;
    if (canShareFiles()) {
      const file = new File([ready.blob], filename, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: document.title }).catch(function (e) {
          if (!e || e.name !== 'AbortError') saveCardImage(ready, filename);
        });
        return;
      }
    }
    saveCardImage(ready, filename);
  }
  function saveCardImage(ready, filename) {
    const a = el('a');
    a.href = ready.url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('카드 이미지를 저장했어요');
  }

  window.PTApp.shareCardSpec = shareCardSpec;
  window.PTApp.drawShareCard = drawShareCard;

  let shareCard = null;     // 결과 공유 패널의 미리보기 카드
  let compareShareCard = null;   // 친구 비교 결과 공유의 미리보기 카드

  function openSharePanel() {
    const view = state.view, result = state.result;
    if (!view) return;
    const panel = $('share-panel');
    const maxFacts = CAT.rules.limits.factShare;
    const sel = {
      kind: 'type',
      tags: view.shareTags.map(function (t) { return t.id; }),
      scores: true,
      facts: view.resonance.slice(0, maxFacts).map(function (r) { return r.id; }),
      consent: false
    };
    const options = function () {
      return { selectedTags: sel.tags, selectedIds: sel.facts, includeScores: sel.scores };
    };
    // 실제로 나갈 내용. consent는 사용자가 체크한 값을 그대로 넘긴다 (체크 전에는 null).
    const outgoing = function (consent) {
      const payload = PC.buildSharePayload(view, sel.kind, Object.assign(options(), { consent: consent }));
      if (!payload) return null;
      return {
        payload: payload,
        text: shareMessage(payload),
        url: sel.kind === 'type' ? siteUrl() + '#s=' + encodeShare(view, result, sel.tags, sel.scores) : siteUrl()
      };
    };

    if (shareCard) shareCard.dispose();
    const card = shareCard = cardController(function () {
      const old = panel.querySelector('.share-card');
      if (old) old.replaceWith(cardPreview(card));
      const b = panel.querySelector('.btn-card');
      if (b) b.disabled = !sel.consent || !cardReady(card);
    });

    const draw = function () {
      clear(panel);
      panel.hidden = false;
      panel.appendChild(el('h2', 'panel-title', '결과 공유하기'));
      panel.appendChild(el('p', 'section-label', '공유할 내용을 고르세요. 문항별 응답, 추가 선택, 세부 분석은 공유되지 않아요.'));

      const kinds = el('div', 'seg');
      ['type', 'facts'].forEach(function (k) {
        if (k === 'facts' && !view.resonance.length) return;
        const b = makeButton(shareCardTitle(k), 'seg-btn', function () { sel.kind = k; sel.consent = false; draw(); });
        b.setAttribute('aria-pressed', sel.kind === k ? 'true' : 'false');
        kinds.appendChild(b);
      });
      panel.appendChild(kinds);

      const opts = el('div', 'share-options');
      if (sel.kind === 'type') {
        view.shareTags.forEach(function (t) {
          opts.appendChild(checkRow(t.text, sel.tags.indexOf(t.id) !== -1, function (on) {
            sel.tags = view.shareTags.map(function (x) { return x.id; }).filter(function (id) { return id === t.id ? on : sel.tags.indexOf(id) !== -1; });
            sel.consent = false;
            draw();
          }));
        });
        opts.appendChild(checkRow('성향 지수(%) 함께 공유', sel.scores, function (on) { sel.scores = on; sel.consent = false; draw(); }));
      } else {
        view.resonance.forEach(function (r) {
          const checked = sel.facts.indexOf(r.id) !== -1;
          const row = checkRow(r.text, checked, function (on) {
            sel.facts = view.resonance.map(function (x) { return x.id; }).filter(function (id) { return id === r.id ? on : sel.facts.indexOf(id) !== -1; });
            sel.consent = false;
            draw();
          });
          if (!checked && sel.facts.length >= maxFacts) row.querySelector('input').disabled = true;
          opts.appendChild(row);
        });
        opts.appendChild(el('p', 'fine', '최대 ' + maxFacts + '개까지 고를 수 있어요.'));
      }
      panel.appendChild(opts);

      const preview = outgoing(true);
      panel.appendChild(el('p', 'section-label', '미리보기'));
      if (preview) card.update(shareCardSpec(sel.kind, preview.payload));
      panel.appendChild(cardPreview(card));
      panel.appendChild(el('pre', 'share-preview', preview ? preview.text + '\n' + preview.url : ''));

      panel.appendChild(checkRow('미리보기에 보이는 내용만 공유된다는 것을 확인했어요.', sel.consent, function (on) { sel.consent = on; draw(); }, 'consent'));

      const acts = el('div', 'result-actions panel-actions');
      const shareBtn = makeButton('공유하기', 'btn btn-primary', function () {
        const out = outgoing(sel.consent);
        if (!out) return;
        if (navigator.share) {
          navigator.share({ title: document.title, text: out.text, url: out.url }).catch(function (e) {
            if (!e || e.name !== 'AbortError') copyText(out.text + '\n' + out.url, '공유 문구와 링크를 복사했어요');
          });
        } else {
          copyText(out.text + '\n' + out.url, '공유 문구와 링크를 복사했어요');
        }
      });
      const copyBtn = makeButton('문구·링크 복사', 'btn btn-secondary', function () {
        const out = outgoing(sel.consent);
        if (out) copyText(out.text + '\n' + out.url, '공유 문구와 링크를 복사했어요');
      });
      const cardBtn = makeButton(cardButtonLabel(), 'btn btn-secondary btn-wide btn-card', function () {
        const out = outgoing(sel.consent);
        if (out && cardReady(card)) shareCardImage(card.get(), out.payload.code + '-' + sel.kind + '-card.png');
      });
      shareBtn.disabled = copyBtn.disabled = !sel.consent || !preview;
      cardBtn.disabled = !sel.consent || !preview || !cardReady(card);
      acts.appendChild(shareBtn);
      acts.appendChild(copyBtn);
      acts.appendChild(cardBtn);
      acts.appendChild(makeButton('닫기', 'btn-text btn-wide', function () { panel.hidden = true; clear(panel); card.dispose(); }));
      panel.appendChild(acts);
    };
    draw();
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function copyText(str, okMessage) {
    const done = function (ok) {
      toast(ok ? okMessage : '복사하지 못했어요. 주소창의 링크를 직접 복사해 주세요.');
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(str).then(function () { done(true); }, function () { done(legacyCopy(str)); });
    } else {
      done(legacyCopy(str));
    }
  }

  // https가 아닌 환경(파일로 직접 열었을 때 등)용 복사
  function legacyCopy(str) {
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function shareOrCopy(text, url, okMessage) {
    if (navigator.share) {
      navigator.share({ title: document.title, text: text, url: url }).catch(function (e) {
        if (!e || e.name !== 'AbortError') copyText(text + '\n' + url, okMessage);
      });
    } else {
      copyText(text + '\n' + url, okMessage);
    }
  }

  /* ───────── 친구 비교 (두 사람 모두 동의) ───────── */

  // 비교 링크 만들기: 내가 동의해야 링크가 만들어진다. 링크에는 응답이 담기지 않는다.
  function renderInviteBox(container, result) {
    let consent = false;
    const draw = function () {
      clear(container);
      container.appendChild(el('p', 'muted', '비교 링크를 친구에게 보내면, 친구가 자기 검사 결과로 동의한 뒤 두 사람의 성향 차이를 볼 수 있어요. 궁합 점수나 최고·최악의 궁합은 보여 주지 않아요.'));
      container.appendChild(checkRow('비교 링크에 내 유형 코드, 축별 성향 강도(5단계), 캐릭터 조합 문구를 보여 줄 수 있는지 여부가 담기는 것에 동의해요. 문항별 응답은 담기지 않아요.', consent, function (on) { consent = on; draw(); }, 'consent'));
      const acts = el('div', 'result-actions panel-actions');
      const link = function () {
        if (!consent) return null;
        const profile = PC.comparisonProfile(result, CAT);
        return profile ? siteUrl() + '#c=' + encodeCompare(profile) : null;
      };
      const text = '나랑 성향 비교해 볼래? 나는 ' + result.typeCode + ' ' + typeName(result.typeCode) + '!';
      const shareBtn = makeButton('비교 링크 보내기', 'btn btn-primary', function () {
        const url = link();
        if (url) shareOrCopy(text, url, '비교 링크를 복사했어요');
      });
      const copyBtn = makeButton('비교 링크 복사', 'btn btn-secondary', function () {
        const url = link();
        if (url) copyText(url, '비교 링크를 복사했어요');
      });
      shareBtn.disabled = copyBtn.disabled = !consent;
      acts.appendChild(shareBtn);
      acts.appendChild(copyBtn);
      container.appendChild(acts);
    };
    draw();
  }

  function compareCard(code, who) {
    const card = el('div', 'compare-card');
    card.setAttribute('data-group', groupOf(code));
    card.appendChild(el('span', 'compare-who', who));
    const v = el('span', 'compare-emoji');
    renderVisual(v, characterOf(code));
    card.appendChild(v);
    card.appendChild(el('span', 't-code', code));
    card.appendChild(el('span', 't-name', typeName(code)));
    return card;
  }

  function renderCompare(profile, token) {
    const own = currentOwnResult();
    document.title = '친구 비교 — 사람 유형 검사';
    const cards = $('compare-cards');
    clear(cards);
    if (own) cards.appendChild(compareCard(own.typeCode, '나'));
    cards.appendChild(compareCard(profile.typeCode, '친구'));
    $('compare-result').hidden = true;

    const gate = $('compare-gate');
    clear(gate);
    const bottom = $('compare-bottom');
    clear(bottom);
    if (!own) {
      gate.appendChild(el('p', 'muted', '친구(' + profile.typeCode + ' ' + typeName(profile.typeCode) + ')가 성향 비교를 요청했어요. 비교하려면 먼저 내 검사 결과가 필요해요. 검사를 마치면 이 비교로 돌아올 수 있어요.'));
      const b = makeButton('검사하고 비교하기', 'btn btn-primary btn-block', function () {
        save(INVITE_KEY, token);
        resetQuiz();
        go('quiz');
      });
      b.disabled = dataErrors.length > 0;
      gate.appendChild(b);
      return;
    }
    let consent = false;
    const draw = function () {
      clear(gate);
      gate.appendChild(el('p', 'muted', '친구가 동의해서 보낸 비교 링크예요. 내 결과를 쓰는 데 동의하면 이 화면에서만 비교 결과가 보여요. 어디로도 전송되지 않아요.'));
      gate.appendChild(checkRow('이 비교에 내 검사 결과를 사용하는 데 동의해요.', consent, function (on) { consent = on; draw(); }, 'consent'));
      const b = makeButton('비교 보기', 'btn btn-primary btn-block', function () {
        const cmp = PC.compareWithProfile(own, profile, CAT, { consentOwn: consent, consentFriend: true });
        if (cmp) { drop(INVITE_KEY); renderComparison(cmp, own); }
      });
      b.disabled = !consent;
      gate.appendChild(b);
    };
    draw();
    bottom.appendChild(makeButton('내 결과 보기', 'btn btn-secondary btn-wide', function () { go('r=' + encodeResult(own)); }));
  }

  function renderComparison(cmp, own) {
    const L = CAT.rules.labels;
    $('compare-gate').hidden = false;
    clear($('compare-gate'));
    $('compare-result').hidden = false;
    $('compare-label').textContent = cmp.displayMode === 'characterJoke' ? L.characterJoke : L.interpretation;
    $('compare-headline').textContent = '“' + cmp.headline + '”';
    $('compare-desc').textContent = cmp.description || '';
    $('compare-desc').hidden = !cmp.description;
    $('compare-fact').textContent = cmp.realityCheck || '';
    $('compare-fact').hidden = !cmp.realityCheck;
    const list = $('compare-axes');
    clear(list);
    cmp.axisComparisons.forEach(function (c) {
      const li = el('li');
      li.setAttribute('data-mode', c.mode);
      const head = el('div', 'axis-compare-head');
      head.appendChild(el('span', 'bar-axis', axisDef(c.axis).name));
      head.appendChild(el('span', 'badge badge-level', COMPARE_MODE[c.mode]));
      li.appendChild(head);
      li.appendChild(el('p', null, c.text));
      list.appendChild(li);
    });
    $('compare-note').textContent = cmp.note;

    // 친구도 같은 비교를 보려면 내 비교 링크가 필요하다. 비교 결과 공유는 친구 유형이 함께 나가므로 따로 확인받는다.
    const more = $('compare-more');
    clear(more);
    more.appendChild(el('h2', 'panel-title', '친구에게도 보여 주기'));
    const invite = el('div');
    renderInviteBox(invite, own);
    more.appendChild(invite);
    let ok = false;
    const shareBox = el('div', 'sub-block');
    // 비교 카드 이미지: 두 사람의 캐릭터 + contentRules.shareCards 'friends' 필드
    if (compareShareCard) compareShareCard.dispose();
    const card = compareShareCard = cardController(function () {
      const old = shareBox.querySelector('.share-card');
      if (old) old.replaceWith(cardPreview(card));
      const b = shareBox.querySelector('.btn-card');
      if (b) b.disabled = !ok || !cardReady(card);
    });
    const drawShare = function () {
      clear(shareBox);
      shareBox.appendChild(el('p', 'section-label', shareCardTitle('friends') + ' 공유'));
      card.update(shareCardSpec('friends', cmp));
      shareBox.appendChild(cardPreview(card));
      shareBox.appendChild(checkRow('친구의 유형도 함께 공유된다는 것을 확인했어요.', ok, function (on) { ok = on; drawShare(); }, 'consent'));
      const b = makeButton('비교 결과 공유하기', 'btn btn-secondary btn-block', function () {
        if (!ok) return;
        // contentRules.shareCards 'friends' 필드: codes, names, headline, axisComparisons (축별로는 방향 비교만)
        const axes = cmp.axisComparisons.map(function (c) { return axisDef(c.axis).name + ' ' + COMPARE_MODE[c.mode]; }).join(' · ');
        const text = [shareCardTitle('friends'), cmp.codes[0] + ' ' + cmp.names[0] + ' × ' + cmp.codes[1] + ' ' + cmp.names[1], '“' + cmp.headline + '”', axes, CAT.rules.shareCTA].join('\n');
        shareOrCopy(text, siteUrl(), '비교 결과 문구를 복사했어요');
      });
      b.disabled = !ok;
      shareBox.appendChild(b);
      const cb = makeButton(cardButtonLabel(), 'btn btn-secondary btn-block btn-card', function () {
        if (ok && cardReady(card)) shareCardImage(card.get(), cmp.codes.join('-') + '-friends-card.png');
      });
      cb.disabled = !ok || !cardReady(card);
      shareBox.appendChild(cb);
    };
    drawShare();
    more.appendChild(shareBox);
  }

  /* ───────── 키보드 ───────── */

  function onKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const onQuiz = !$('screen-quiz').hidden;
    const onTie = !$('screen-tie').hidden;
    if (!onQuiz && !onTie) return;
    const n = parseInt(e.key, 10);
    if (onQuiz && n >= 1 && n <= 5) {
      e.preventDefault();
      answer(n);
    } else if (onTie && (n === 1 || n === 2) && state.tieAxis) {
      e.preventDefault();
      chooseTie(state.tieAxis, E.TIE_QUESTIONS[state.tieAxis].options[n - 1].value);
    } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
      e.preventDefault();
      if (onQuiz) prevQuestion(); else prevTie();
    } else if (onQuiz && e.key === 'ArrowRight') {
      e.preventDefault();
      nextQuestion();
    }
  }

  /* ───────── 라우팅 ───────── */

  function route() {
    stopTimer();
    if (!CAT) return;
    const params = new URLSearchParams(location.hash.slice(1));

    // 옛 알파벳 주소는 새 주소로 바꿔서 다시 연다 (기록을 남기지 않는 replace).
    // '#…'만 넘기면 <base>가 있는 환경에서 다른 주소로 풀릴 수 있어 현재 주소 전체를 기준으로 만든다.
    if (params.has('r') && convertLegacyResultLink(params.get('r'))) {
      location.replace(siteUrl() + '#r=' + convertLegacyResultLink(params.get('r')));
      return;
    }
    if (params.has('t') && convertLegacyCode(params.get('t'))) {
      location.replace(siteUrl() + '#t=' + convertLegacyCode(params.get('t')));
      return;
    }

    if (params.has('r')) {
      const raw = params.get('r');
      const own = ownResultFor(raw);
      if (own) {
        renderOwn(own);
        showScreen('result');
        return;
      }
      const scored = decodeResult(raw);
      if (scored) {
        renderShared({
          kind: 'type', code: scored.typeCode, name: CAT.types[scored.typeCode].name, headline: null, tags: [],
          axisDisplay: scored.axes.map(function (a) { return { axis: a.axis, left: a.left, right: a.right, leftDisplay: a.leftDisplay, rightDisplay: a.rightDisplay }; })
        });
        showScreen('result');
        return;
      }
    }

    if (params.has('s')) {
      const payload = decodeShare(CAT, params.get('s'));
      if (payload) {
        renderShared(payload);
        showScreen('result');
        return;
      }
    }

    if (params.has('c')) {
      const token = params.get('c');
      const profile = decodeCompare(CAT, token);
      if (profile) {
        renderCompare(profile, token);
        showScreen('compare');
        return;
      }
    }

    if (params.has('t')) {
      const code = params.get('t');
      if (CODE_RE.test(code) && CAT.types[code]) {
        renderTypePage(code);
        showScreen('result');
        return;
      }
    }

    // 문항: #q=번호. 범위를 벗어나거나 아직 답하지 않은 문항을 건너뛴 주소, #quiz는 갈 수 있는 문항 주소로 바꿔 연다.
    if (!dataErrors.length && (params.has('q') || params.has('quiz'))) {
      const last = lastReachableIndex();
      const raw = params.get('q') || '';
      const n = /^[1-9]\d?$/.test(raw) ? Number(raw) - 1 : -1;
      if (n < 0 || n > last) {
        replaceHash(questionHash(state.index));
        return;
      }
      if (state.index !== n) {
        state.index = n;
        saveProgress();
      }
      document.title = DEFAULT_TITLE;
      renderQuestion();
      showScreen('quiz');
      return;
    }

    if (!dataErrors.length && params.has('tie')) {
      if (answeredCount() < E.QUESTION_ORDER.length) {
        replaceHash('quiz');
        return;
      }
      const result = E.scoreTest(state.answers, state.ties);
      if (!tieAxesOf(result).length) {
        showOwnResult(result);
        return;
      }
      document.title = DEFAULT_TITLE;
      renderTie(result);
      showScreen('tie');
      return;
    }

    document.title = DEFAULT_TITLE;
    renderStart();
    showScreen('start');
  }

  function loadFailed(err) {
    dataErrors = checkData(null);
    const local = location.protocol === 'file:';
    $('data-error').textContent = '결과 콘텐츠를 불러오지 못했어요.' +
      (local ? '\n파일을 직접 열면 브라우저가 콘텐츠 파일(JSON) 읽기를 막아요. 공개된 사이트 주소로 열거나, 로컬 미리보기 서버로 열어 주세요.' : '\n잠시 후 새로고침해 주세요.') +
      (err && err.message ? '\n(' + err.message + ')' : '');
    $('data-error').hidden = false;
    $('btn-start').disabled = true;
    $('start-meta').textContent = '';
    showScreen('start');
    document.documentElement.setAttribute('data-ready', 'error');
  }

  $('btn-start').addEventListener('click', function () { resetQuiz(); go('quiz'); });
  $('btn-resume').addEventListener('click', function () { go('quiz'); });
  $('btn-prev').addEventListener('click', prevQuestion);
  $('btn-next').addEventListener('click', nextQuestion);
  $('btn-tie-prev').addEventListener('click', prevTie);
  $('story-note-link').addEventListener('click', function () {
    const code = $('screen-result').getAttribute('data-code');
    if (CODE_RE.test(code || '')) go('t=' + code);
  });
  document.addEventListener('keydown', onKeyDown);

  if (!E || !PC || !window.PTLoadCatalog) {
    loadFailed(new Error('스크립트 파일 누락'));
    return;
  }
  migrateLegacyStorage();
  restoreProgress();
  window.PTLoadCatalog(CONFIG.contentBase).then(function (cat) {
    CAT = cat;
    dataErrors = checkData(cat);
    $('versions').textContent = [E.QUESTIONNAIRE_VERSION, E.SCORING_VERSION, cat.rules.version].join(' · ');
    window.addEventListener('hashchange', route);
    route();
    document.documentElement.setAttribute('data-ready', '1');
  }, loadFailed);
})();
