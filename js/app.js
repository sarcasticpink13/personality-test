/*
 * 결 테스트 — 화면 흐름.
 * 계산은 js/scoring.js(window.PTScoring), 결과 콘텐츠 선택은 js/content.js(window.PTContent),
 * 우리 둘의 결·친구의 결 맞히기 계산은 js/social.js(window.PTSocial)만 쓴다.
 * 여기서는 점수나 콘텐츠 조건을 따로 판정하지 않고, 받은 결과를 화면에 그린다.
 * 문항: data/questions.js · 결과 콘텐츠: data/content/*.json · 친구 비교·맞히기 콘텐츠: data/social/*.json (js/load-catalog.js로 읽음)
 * 브랜드명·슬로건·기능 이름·새 화면 문구·축 표시 이름: data/brand.json · 유형군 설명: content/groups.js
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
 *   #c=2.LUMR.12.14.-12.-13.0.0a10
 *                              우리 둘의 결(친구 비교) 링크 형식 2. 유형 코드, 축별 원점수 4개, 판단 근거 부족(전 문항 중립) 축 표시(16진 1자리),
 *                              고유 캐치프레이즈의 자기 쪽 조건을 충족하는 상대 유형(16진 4자리, PTSocial.CODES 순서 비트)만 담는다.
 *                              옛 형식(#c=LUMR.3333.GUMR)은 결 유사도를 계산할 수 없어 새 링크를 받으라는 안내만 보인다.
 *   #t=GUOR                    유형 소개 화면 (대표 캐릭터 예시)
 *   #guess                     친구의 결 맞히기 첫 화면 (모드 선택, 내가 만든 예상 목록)
 *   #gq=1 ~ #gq=12, #gt, #gd, #gc
 *                              상황 문항 12개 / 추가 예상(단서가 반반인 축) / 네 가지 결 직접 고르기 / 예상 확정
 *   #gr=<예상 ID>              내가 만든 예상 (초대 링크 보내기, 결과가 오면 맞히기 결과)
 *   #gi=<예상 ID>              친구에게 보내는 초대 링크. 예상 ID만 담고 예상 유형은 담지 않는다.
 *   #ga=1.<예상 ID>.LUMR.12.14.-12.-13.0
 *                              친구가 검사 후 보내는 결과 링크 (유형 코드, 축별 원점수, 판단 근거 부족 축). 예상을 만든 기기에서만 열린다.
 *   옛 알파벳 주소(#r=1.PUMF..., #t=SUNF)는 새 주소로 바꿔서 연다. 화면에는 새 글자만 나온다.
 *
 * 답변은 이 브라우저 탭의 sessionStorage에만 둔다 (탭을 닫으면 사라짐). 서버로 보내지 않는다.
 * 친구의 결 맞히기의 확정한 예상과 받은 결과만 이 브라우저의 localStorage에 둔다 (친구가 며칠 뒤 결과를 보내도 볼 수 있게). 예상 문항 답은 저장하지 않는다.
 */
(function () {
  'use strict';

  const E = window.PTScoring;
  const PC = window.PTContent;
  const PS = window.PTSocial;
  const QUESTIONS = window.PT_QUESTIONS || [];
  const GROUPS = window.PT_GROUPS || {};

  // advanceDelay: 답을 고른 뒤 다음 화면까지 (ms)
  const CONFIG = { advanceDelay: 220, contentBase: 'data/content/', socialBase: 'data/social/', brandFile: 'data/brand.json' };
  const LINK_VERSION = '2';               // 결과 주소 형식. 식별자가 바뀌면 새 번호를 쓰고 옛 번호도 계속 읽게 한다
  const COMPARE_LINK_VERSION = '2';       // 우리 둘의 결 링크 형식 (옛 형식 1에는 번호가 없었음)
  const GUESS_REPLY_VERSION = '1';        // 친구의 결 맞히기 결과 링크 형식
  const PROGRESS_KEY = 'pt-progress';
  const OWN_KEY = 'pt-own-result';
  const INVITE_KEY = 'pt-compare-invite';   // 검사 전에 열었던 친구 비교 링크 (검사 뒤 돌아가기용)
  const GUESS_PROGRESS_KEY = 'pt-guess-progress';   // 예상 문항 진행 중인 답 (sessionStorage, 확정하면 지움)
  const GUESS_INVITE_KEY = 'pt-guess-invite';       // 검사 전에 열었던 맞히기 초대 (검사 뒤 돌아가기용, sessionStorage)
  const GUESSES_KEY = 'pt-guesses';                 // 확정한 예상·받은 결과 (localStorage)
  const GUESS_LIMIT = 30;                           // 이 기기에 남겨 두는 예상 수
  const GROUP_ORDER = ['CM', 'CO', 'UM', 'UO'];
  const COLUMN_ORDER = [['G', 'R'], ['G', 'A'], ['L', 'R'], ['L', 'A']];
  const CODE_RE = /^[GL][CU][MO][RA]$/;
  const D_RE = '(0|-?[1-9]|-?1[0-6])';
  const D_NC = '(?:0|-?[1-9]|-?1[0-6])';
  const DS_RE = [D_RE, D_RE, D_RE, D_RE].join('\\.');
  const RESULT_RE = new RegExp('^' + LINK_VERSION + '\\.([GL][CU][MO][RA])\\.' + DS_RE + '$');
  const ID_RE = '[A-Za-z0-9._]{1,60}';
  const SHARE_RE = new RegExp('^([GL][CU][MO][RA])~(' + ID_RE + ')~((?:' + ID_RE + ')(?:,' + ID_RE + '){0,5})?~(x|' + [D_NC, D_NC, D_NC, D_NC].join(',') + ')$');
  const COMPARE_RE = new RegExp('^' + COMPARE_LINK_VERSION + '\\.([GL][CU][MO][RA])\\.' + DS_RE + '\\.([0-9a-f])\\.([0-9a-f]{4})$');
  const OLD_COMPARE_RE = /^([GL][CU][MO][RA])\.([0-4]{4})\.(-|[GL][CU][MO][RA](?:,[GL][CU][MO][RA]){0,15})$/;
  const GUESS_ID_RE = /^[a-z0-9]{10}$/;
  const GUESS_REPLY_RE = new RegExp('^' + GUESS_REPLY_VERSION + '\\.([a-z0-9]{10})\\.([GL][CU][MO][RA])\\.' + DS_RE + '\\.([0-9a-f])$');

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

  // soc(친구 비교·맞히기 콘텐츠)는 넘겼을 때만 점검한다.
  function checkData(cat, soc) {
    if (!E || !PC) return ['계산 엔진(js/scoring.js) 또는 콘텐츠 엔진(js/content.js)을 불러오지 못했어요.'];
    const socialErrors = soc === undefined ? [] : checkSocial(soc);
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
    return errors.concat(socialErrors);
  }

  // 친구 비교·맞히기 콘텐츠 점검: 버전 호환, 136개 조합·16개 유형 후보·12문항(축당 3개)·추가 예상 4개가 모두 있는지
  function checkSocial(soc) {
    if (!PS) return ['친구 비교 계산(js/social.js)을 불러오지 못했어요.'];
    if (!soc || !soc.relationship || !soc.guess || !soc.manifest) return ['친구 비교·맞히기 콘텐츠(data/social/*.json)를 불러오지 못했어요.'];
    const errors = [];
    const r = soc.relationship, g = soc.guess, m = soc.manifest;
    if (m.requiredScoringVersion !== E.SCORING_VERSION || m.requiredQuestionnaireVersion !== E.QUESTIONNAIRE_VERSION) errors.push('친구 비교 콘텐츠가 지금 계산 버전과 맞지 않아요 (data/social/manifest.json).');
    PS.CODES.forEach(function (a) {
      if (r.typeNames[a] !== E.TYPE_NAMES[a]) errors.push(a + ' 유형 이름이 계산 엔진과 달라요 (relationshipContent.json).');
      if (!r.typeNeighbors[a]) errors.push(a + ' 유사 유형 후보가 없어요 (relationshipContent.json).');
      PS.CODES.forEach(function (b) { if (!r.pairCatalog[PS.pairId(a, b)]) errors.push(PS.pairId(a, b) + ' 관계 문구가 없어요 (relationshipContent.json).'); });
    });
    PS.AXES.forEach(function (axis) {
      if (g.questions.filter(function (q) { return q.axis === axis; }).length !== 3) errors.push(axis + ' 축 예상 문항이 3개가 아니에요 (guessContent.json).');
      if (!g.tieQuestions[axis]) errors.push(axis + ' 추가 예상 문항이 없어요 (guessContent.json).');
    });
    g.questionOrder.forEach(function (id) {
      const q = g.questions.find(function (x) { return x.id === id; });
      if (!q) errors.push(id + ' 예상 문항이 없어요 (guessContent.json).');
      else if (q.options.filter(function (o) { return o.direction === null; }).length !== 1 || q.options.length !== 3) errors.push(id + ': 선택지는 A·B와 "모름" 하나여야 해요.');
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

  // 링크 요약(PTSocial.linkProfile) ↔ 문자열. 축 표시·상대 유형 목록은 비트를 16진수로 적는다.
  function bitsToHex(flags, width) {
    const n = flags.reduce(function (acc, on, i) { return on ? acc | (1 << i) : acc; }, 0);
    return n.toString(16).padStart(width, '0');
  }
  function hexToBits(hex, count) {
    const n = parseInt(hex, 16);
    const out = [];
    for (let i = 0; i < count; i++) out.push(Boolean(n & (1 << i)));
    return out;
  }
  function profileToken(link) {
    return link.typeCode + '.' + link.D.join('.') + '.' + bitsToHex(link.noEvidence, 1);
  }
  // 코드·원점수·근거 부족 표시가 서로 맞는지 (D>0이면 오른쪽 글자, D<0이면 왼쪽 글자, 근거 부족 축은 D=0)
  function consistentProfile(code, ds, noEvidence) {
    return E.AXES.every(function (a, i) {
      const letter = code.charAt(i);
      if (letter !== a.left && letter !== a.right) return false;
      if (ds[i] > 0 && letter !== a.right) return false;
      if (ds[i] < 0 && letter !== a.left) return false;
      return !noEvidence[i] || ds[i] === 0;
    });
  }

  function encodeCompare(link) {
    return COMPARE_LINK_VERSION + '.' + profileToken(link) + '.' + bitsToHex(PS.CODES.map(function (c) { return link.eligibleWith.indexOf(c) !== -1; }), 4);
  }

  // soc: 친구 비교 콘텐츠 (relationshipContent.json). 고친 링크(코드와 맞지 않는 점수, 원점수로 불가능한 조건 충족 표시)는 거부한다.
  function decodeCompare(soc, str) {
    const m = COMPARE_RE.exec(str || '');
    if (!m || !soc || !PS) return null;
    const code = m[1], ds = m.slice(2, 6).map(Number), noEvidence = hexToBits(m[6], 4);
    if (parseInt(m[6], 16) > 15 || !consistentProfile(code, ds, noEvidence)) return null;
    const link = { typeCode: code, D: ds, noEvidence: noEvidence, eligibleWith: [] };
    const bits = hexToBits(m[7], 16);
    for (let i = 0; i < PS.CODES.length; i++) {
      if (!bits[i]) continue;
      if (!PS.plausibleEligible(link, PS.CODES[i], soc)) return null;
      link.eligibleWith.push(PS.CODES[i]);
    }
    return link;
  }
  function isOldCompareLink(str) { return OLD_COMPARE_RE.test(str || ''); }

  function encodeGuessReply(id, link) {
    return GUESS_REPLY_VERSION + '.' + id + '.' + profileToken(link);
  }
  function decodeGuessReply(str) {
    const m = GUESS_REPLY_RE.exec(str || '');
    if (!m || !PS) return null;
    const code = m[2], ds = m.slice(3, 7).map(Number), noEvidence = hexToBits(m[7], 4);
    if (parseInt(m[7], 16) > 15 || !consistentProfile(code, ds, noEvidence)) return null;
    return { id: m[1], link: { typeCode: code, D: ds, noEvidence: noEvidence } };
  }

  window.PTApp = {
    checkData: checkData, encodeResult: encodeResult, decodeResult: decodeResult,
    encodeShare: encodeShare, decodeShare: decodeShare, encodeCompare: encodeCompare, decodeCompare: decodeCompare,
    isOldCompareLink: isOldCompareLink, encodeGuessReply: encodeGuessReply, decodeGuessReply: decodeGuessReply,
    convertLegacyCode: convertLegacyCode, convertLegacyTies: convertLegacyTies, normalizeTies: normalizeTies,
    convertLegacyResultLink: convertLegacyResultLink
  };

  if (!document.getElementById('app')) return;

  /* ───────── 공통 도구 ───────── */

  let CAT = null;
  let SOC = null;     // data/social/*.json (relationship, guess, manifest)
  let BRAND = null;   // data/brand.json
  let dataErrors = [];
  let DEFAULT_TITLE = document.title;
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
    ['start', 'quiz', 'tie', 'result', 'compare', 'guess'].forEach(function (n) { $('screen-' + n).hidden = n !== name; });
    window.scrollTo(0, 0);
  }

  /* ───────── 브랜드 문구 (data/brand.json) ───────── */

  // 'features.compare.name' 같은 경로로 brand.json 값을 찾는다.
  function brandText(path) {
    return path.split('.').reduce(function (o, k) { return o && typeof o === 'object' ? o[k] : undefined; }, BRAND);
  }
  // '{code} {name}' 자리 채우기
  function fill(template, vars) {
    return String(template).replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m; });
  }
  const UI = function () { return BRAND.ui; };
  // 화면에 [data-brand] 표시가 있는 글자를 brand.json 값으로 채운다 (index.html에 쓴 글자는 스크립트가 돌기 전 기본값).
  function applyBrand() {
    document.querySelectorAll('[data-brand]').forEach(function (node) {
      const v = brandText(node.getAttribute('data-brand'));
      if (typeof v === 'string') node.textContent = v;
    });
    DEFAULT_TITLE = BRAND.meta.title;
  }
  function pageTitle(prefix) { return prefix ? prefix + ' — ' + BRAND.serviceName : DEFAULT_TITLE; }
  // 사용자에게 보이는 축 이름. 계산 엔진의 이름(예: C/U '사람의 결')은 그대로 두고 화면에서만 brand.json axisDisplayNames로 바꾼다.
  function axisName(axis) {
    const names = (BRAND && BRAND.axisDisplayNames) || {};
    return names[axis] || axisDef(axis).name;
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
      li.appendChild(el('span', 'axis-name', axisName(a.axis)));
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
    $('btn-start').textContent = done > 0 ? '처음부터 다시 하기' : BRAND.startButton;
    $('start-meta').textContent = '총 ' + E.QUESTION_ORDER.length + '문항 · 약 3~5분';

    const links = $('feature-links');
    clear(links);
    links.appendChild(featureLink('guess', function () { go('guess'); }));

    renderTypeGrid($('start-type-grid'), null);
  }

  // 기능 바로가기 카드: brand.json features의 이름 + 대표 카피
  function featureLink(key, onClick) {
    const f = BRAND.features[key];
    const b = makeButton('', 'feature-link', onClick);
    b.setAttribute('data-feature', key);
    b.appendChild(el('span', 'feature-name', f.name));
    if (f.copy) b.appendChild(el('span', 'feature-copy', f.copy));
    b.disabled = dataErrors.length > 0;
    return b;
  }

  // onPick이 있으면 타일을 누를 때 유형 페이지 대신 onPick(code) (친구의 결 맞히기 · 직접 고르기)
  function renderTypeGrid(container, currentCode, onPick) {
    clear(container);
    if (!CAT) return;
    GROUP_ORDER.forEach(function (g) {
      const wrap = el('div', 'type-group');
      wrap.setAttribute('data-group', g);
      wrap.appendChild(el('p', 'type-group-label', g + ' · ' + GROUPS[g].name));
      const grid = el('div', 'type-grid');
      COLUMN_ORDER.forEach(function (col) {
        const code = col[0] + g + col[1];
        const tile = makeButton('', 'type-tile' + (code === currentCode ? ' current' : ''), function () {
          if (onPick) onPick(code); else go('t=' + code);
        });
        tile.setAttribute('data-code', code);
        if (onPick) tile.setAttribute('aria-pressed', code === currentCode ? 'true' : 'false');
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
    document.title = pageTitle(code + ' ' + typeName(code));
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

    renderCard(view.code, UI().resultEyebrow, view.headline.text, view.tags.map(function (t) { return t.text; }));
    renderOwnNotices(view);
    renderActions($('result-actions'), 'own');

    renderBars(view.axisDisplay, view.highlightAxes, true);
    $('bars-title').textContent = BRAND.terms.myResult;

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
    renderNeighbors($('result-neighbors'), view.code);
    const guessLink = $('result-guess-link');
    clear(guessLink);
    guessLink.appendChild(featureLink('guess', function () { go('guess'); }));
    renderActions($('result-actions-bottom'), 'own');
    renderTypeGrid($('result-type-grid'), view.code);
  }

  // 공유받은 결과: 공유 링크에 담긴 필드(payload)만 그린다.
  function renderShared(payload) {
    hideDetailSections();
    renderCard(payload.code, UI().sharedEyebrow, payload.headline, payload.tags);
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
    renderCard(code, BRAND.features.gallery.name, t.catchphrase.strong.text, (CAT.hashtags[code] || []).map(function (h) { return h.text; }));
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
    const invite = decodeCompare(SOC.relationship, load(INVITE_KEY));
    if (invite) {
      const n = el('div', 'notice');
      n.appendChild(el('p', null, '친구가 보낸 비교 요청이 있어요 (' + invite.typeCode + ' ' + typeName(invite.typeCode) + ').'));
      n.appendChild(makeButton('비교 보러 가기', 'btn-text btn-link', function () { go('c=' + load(INVITE_KEY)); }));
      box.appendChild(n);
    }
    const guessInvite = load(GUESS_INVITE_KEY);
    if (typeof guessInvite === 'string' && GUESS_ID_RE.test(guessInvite)) {
      const n = el('div', 'notice');
      n.appendChild(el('p', null, '친구가 예상한 결이 맞았는지 확인하는 요청이 있어요 (' + BRAND.features.guess.name + ').'));
      n.appendChild(makeButton('결과 보내러 가기', 'btn-text btn-link', function () { go('gi=' + guessInvite); }));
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
    head.appendChild(el('span', 'bar-axis', axisName(a.axis)));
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
      textBox.appendChild(el('span', 'adj-why', axisName(a.axis) + '이 경계에 가까워요'));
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
      container.appendChild(makeButton(BRAND.features.compare.name, 'btn btn-secondary', function () {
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
      lines.push(payload.character.fallbackEmoji + ' ' + UI().shareHeadline + ' ' + payload.code + ' — ' + payload.name + '!');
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
   * 캔버스에 1080×1920 카드를 그린다. 글은 공유 payload(buildSharePayload), 비교 결과(PTSocial.compareWithLink: 유형·한 줄·축별 같은/다른 방향),
   * 맞히기 결과(PTSocial.evaluateGuess: 예상·실제 유형, 축별 해석)만 쓰고, 그림은 유형 코드로 정해지는 캐릭터 이미지다
   * (응답·문항·패턴·추가 선택·점수·결 유사도는 넣지 않는다).
   * 캐릭터 이미지를 다 불러온 뒤에 그린다. 불러오지 못하면 그 자리에 대체 이모지를 그린다.
   * 이미지는 사이트와 같은 출처 파일이라 캔버스를 PNG로 내보낼 수 있다. 색은 style.css의 유형군 색(--accent 등)을 그대로 쓴다.
   */
  const CARD = { w: 1080, h: 1920, pad: 72, minArt: 400, maxArt: 720 };
  const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  // 카드에 들어갈 내용. type: code·name·headline·tags·axisDisplay / facts: code·name·resonanceTexts /
  // friends: 두 사람의 codes·names·headline·축별 비교(방향만) / guess: 예상·실제 codes·names·맞히기 제목·축별 일치 여부
  function shareCardSpec(kind, data) {
    const blank = { kind: kind, title: shareCardTitle(kind), codes: [], names: [], who: [], headline: null, tags: [], bars: [], lines: [], rows: [] };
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
    if (kind === 'friends') {   // data = PTSocial.compareWithLink 결과 (점수·결 유사도는 넣지 않는다)
      return Object.assign(blank, {
        codes: data.types.slice(), names: data.types.map(typeName), who: [UI().compare.you, UI().compare.friend], headline: data.headline,
        rows: data.comparisons.map(function (c) { return { label: axisName(c.axis), value: UI().compare.kinds[c.kind] }; })
      });
    }
    if (kind === 'guess') {     // data = PTSocial.evaluateGuess 결과
      const g = UI().guess;
      return Object.assign(blank, {
        title: g.shareTitle, codes: [data.predictedTypeCode, data.actualTypeCode], names: [typeName(data.predictedTypeCode), typeName(data.actualTypeCode)],
        who: [g.predicted, g.actual], headline: guessHeadline(data),
        rows: data.axes.map(function (a) { return { label: axisName(a.axis), value: a.predicted + ' → ' + a.actualLetter + ' · ' + g.interpretations[a.interpretation] }; })
      });
    }
    return null;
  }
  // 맞히기 결과 제목 + 일치 개수 (경계·근거 부족 축이 있으면 제목이 이미 "n/4개 유형 코드 일치"라서 개수를 붙이지 않는다)
  function guessHeadline(ev) {
    const weak = ev.axes.some(function (a) { return a.interpretation !== 'match' && a.interpretation !== 'mismatch'; });
    return weak ? ev.title : ev.title + ' · ' + fill(UI().guess.matchedCount, { n: ev.matchedCount });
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
      const pair = spec.codes.length === 2;   // 두 캐릭터 카드 (우리 둘의 결, 친구의 결 맞히기)
      const col = cardColors(pair ? null : spec.codes[0]);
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
      add(44, 28, function (y) { write([spec.title], W / 2, y, 44, 'center', pair ? col.ink : col.accent); });
      texts.push(spec.title);

      let art = null;   // 캐릭터 블록 (크기는 나중에 정함)
      if (pair) {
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
            font(26, 700); write([spec.who[i] || ''], x + cell / 2, y + cell + 16, 34, 'center', col.muted);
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

      const cta = CAT.rules.shareCTA, foot = BRAND.serviceName + ' · ' + cardAddress();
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
      ctx.fillStyle = pair ? col.navySoft : col.soft;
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

  /* ───────── 우리 둘의 결 (친구 비교, 두 사람 모두 동의) ───────── */

  // 내 결과의 링크 요약 (실제 32문항 결과에서만)
  function myLinkProfile(result) {
    return PS.linkProfile(result, SOC.relationship, PC.matchesRequirements);
  }

  // 비교 링크 만들기: 내가 동의해야 링크가 만들어진다. 링크에는 응답이 담기지 않는다.
  function renderInviteBox(container, result) {
    let consent = false;
    const ui = UI().compare;
    const draw = function () {
      clear(container);
      container.appendChild(el('p', 'muted', ui.inviteIntro));
      container.appendChild(checkRow(ui.inviteConsent, consent, function (on) { consent = on; draw(); }, 'consent'));
      const acts = el('div', 'result-actions panel-actions');
      const link = function () {
        if (!consent) return null;
        const profile = myLinkProfile(result);
        return profile ? siteUrl() + '#c=' + encodeCompare(profile) : null;
      };
      const text = fill(ui.inviteText, { code: result.typeCode, name: typeName(result.typeCode) });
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

  // 결이 비슷한 유형 후보 (relationshipContent.json typeNeighbors): 같은 결 + 한 글자 차이 4개. 실제 궁합 추천이 아니라는 안내를 함께 보인다.
  function renderNeighbors(container, code) {
    clear(container);
    const n = SOC.relationship.typeNeighbors[code];
    const ui = UI().compare;
    if (!n) return;
    container.appendChild(el('p', 'section-label', ui.neighborsTitle));
    const box = el('div', 'adjacent-list neighbor-list');
    const add = function (c, why) {
      const tile = makeButton('', 'adjacent-tile', function () { go('t=' + c); });
      tile.setAttribute('data-group', groupOf(c));
      tile.setAttribute('data-code', c);
      const v = el('span', 't-emoji');
      renderVisual(v, characterOf(c), true);
      tile.appendChild(v);
      const textBox = el('span', 'adj-text');
      textBox.appendChild(el('span', 't-code', c));
      textBox.appendChild(el('span', 't-name', typeName(c)));
      textBox.appendChild(el('span', 'adj-why', why));
      tile.appendChild(textBox);
      box.appendChild(tile);
    };
    add(n.sameType, ui.neighborsSame);
    n.sameGroupCandidates.forEach(function (c) { add(c, ui.neighborsSameGroup); });
    n.adjacentGroupCandidates.forEach(function (c) { add(c, ui.neighborsOtherGroup); });
    container.appendChild(box);
    container.appendChild(el('p', 'fine', n.note));
  }

  // 결 유사도 표시: 반올림 전 점수로 구간을 정하고, 반올림하면 구간이 달라 보이는 경계에서는 소수 1자리로 적는다 (패키지 README 2항).
  function similarityText(score) {
    const bands = SOC.relationship.similarityRule.bands;
    const band = function (v) { return bands.find(function (b) { return v >= b.min; }); };
    const r = Math.round(score);
    return Number.isInteger(score) || band(r) === band(score) ? String(r) : score.toFixed(1);
  }
  // 한 축의 성향 지수 표시 (결과 화면과 같은 반올림): 우세한 쪽 이름 + %, 0이면 50:50
  function axisPctLabel(axis, D) {
    const d = axisDef(axis);
    if (D === 0) return d.leftName + '·' + d.rightName + ' 50%';
    const lead = Math.round(50 + Math.abs(D) * 100 / 32);
    return (D > 0 ? d.rightName : d.leftName) + ' ' + lead + '%';
  }

  // 옛 형식 비교 링크: 원점수가 없어 결 유사도를 계산할 수 없다. 친구 카드와 안내만 보인다.
  function renderOldCompare(str) {
    const m = OLD_COMPARE_RE.exec(str);
    document.title = pageTitle(BRAND.features.compare.name);
    const cards = $('compare-cards');
    clear(cards);
    cards.appendChild(compareCard(m[1], UI().compare.friend));
    $('compare-result').hidden = true;
    const gate = $('compare-gate');
    clear(gate);
    gate.appendChild(el('div', 'notice', UI().compare.legacyLink));
    const bottom = $('compare-bottom');
    clear(bottom);
    const own = currentOwnResult();
    if (own) bottom.appendChild(makeButton('내 결과 보기', 'btn btn-secondary btn-wide', function () { go('r=' + encodeResult(own)); }));
    else bottom.appendChild(startQuizButton(BRAND.startButton, true));
  }

  function renderCompare(link, token) {
    const own = currentOwnResult();
    const ui = UI().compare;
    document.title = pageTitle(BRAND.features.compare.name);
    const cards = $('compare-cards');
    clear(cards);
    if (own) cards.appendChild(compareCard(own.typeCode, ui.you));
    cards.appendChild(compareCard(link.typeCode, ui.friend));
    $('compare-result').hidden = true;

    const gate = $('compare-gate');
    clear(gate);
    const bottom = $('compare-bottom');
    clear(bottom);
    if (!own) {
      gate.appendChild(el('p', 'muted', fill(ui.gateNoResult, { code: link.typeCode, name: typeName(link.typeCode) })));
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
      gate.appendChild(el('p', 'muted', ui.gateIntro));
      gate.appendChild(checkRow(ui.gateConsent, consent, function (on) { consent = on; draw(); }, 'consent'));
      const b = makeButton('비교 보기', 'btn btn-primary btn-block', function () {
        const cmp = PS.compareWithLink(own, link, SOC.relationship, PC.matchesRequirements, { consentOwn: consent, consentFriend: true });
        if (cmp) { drop(INVITE_KEY); renderComparison(cmp, own); }
      });
      b.disabled = !consent;
      gate.appendChild(b);
    };
    draw();
    bottom.appendChild(makeButton('내 결과 보기', 'btn btn-secondary btn-wide', function () { go('r=' + encodeResult(own)); }));
  }

  // 비교 결과 (PTSocial.compareWithLink): 결 유사도, 캐치프레이즈(조건 충족 시 고유 문구, 아니면 실제 점수 기반 대체 문구),
  // 가상 장면, 공통점·차이 최대 2개씩, 축별 비교(두 사람의 성향 지수 위치와 방향·강도 구분)
  function renderComparison(cmp, own) {
    const L = CAT.rules.labels;
    const ui = UI().compare;
    $('compare-gate').hidden = false;
    clear($('compare-gate'));
    $('compare-result').hidden = false;

    const sim = $('compare-similarity');
    clear(sim);
    sim.setAttribute('data-state', cmp.similarity === null ? 'withheld' : 'shown');
    sim.appendChild(el('p', 'similarity-title', BRAND.terms.similarity));
    if (cmp.similarity === null) {
      sim.appendChild(el('p', 'similarity-score withheld', ui.similarityWithheld));
      sim.appendChild(el('p', 'similarity-label', fill(ui.similarityAxes, { n: cmp.usableAxes })));
    } else {
      const score = el('p', 'similarity-score');
      score.appendChild(el('span', 'similarity-num', similarityText(cmp.similarity)));
      score.appendChild(el('span', 'similarity-unit', ui.similarityUnit));
      sim.appendChild(score);
      sim.appendChild(el('p', 'similarity-label', cmp.similarityLabel));
    }
    sim.appendChild(el('p', 'fine', cmp.similarityNote));

    $('compare-label').textContent = cmp.headlineMode === 'characterJoke' ? L.characterJoke : ui.measuredLabel;
    $('compare-headline').textContent = '“' + cmp.headline + '”';
    const scene = $('compare-scene');
    clear(scene);
    scene.hidden = !cmp.scene;
    if (cmp.scene) {
      scene.appendChild(el('p', 'section-label', ui.sceneLabel));
      scene.appendChild(el('p', null, cmp.scene));
    }

    const points = $('compare-points');
    clear(points);
    [[ui.commonTitle, cmp.commonPoints, 'common'], [ui.differenceTitle, cmp.differencePoints, 'difference']].forEach(function (g) {
      if (!g[1].length) return;
      const block = el('div', 'point-group');
      block.setAttribute('data-kind', g[2]);
      block.appendChild(el('h3', 'sub-title', g[0]));
      const ul = el('ul', 'point-list');
      g[1].forEach(function (p) {
        const li = el('li');
        const head = el('div', 'axis-compare-head');
        head.appendChild(el('span', 'bar-axis', axisName(p.axis)));
        if (p.gapPct !== undefined) head.appendChild(el('span', 'badge badge-level', fill(ui.gapLabel, { gap: String(p.gapPct) })));
        li.appendChild(head);
        if (p.text) li.appendChild(el('p', null, p.text));
        if (p.caution) li.appendChild(el('p', 'fine', p.caution));
        ul.appendChild(li);
      });
      block.appendChild(ul);
      points.appendChild(block);
    });

    $('compare-axes-title').textContent = ui.axesTitle;
    const list = $('compare-axes');
    clear(list);
    cmp.comparisons.forEach(function (c) {
      const li = el('li');
      li.setAttribute('data-kind', c.kind);
      li.setAttribute('data-axis', c.axis);
      const d = axisDef(c.axis);
      const head = el('div', 'axis-compare-head');
      head.appendChild(el('span', 'bar-axis', axisName(c.axis)));
      head.appendChild(el('span', 'badge badge-level', ui.kinds[c.kind]));
      li.appendChild(head);
      if (c.kind !== 'insufficient') {
        // 두 사람의 위치 (오른쪽 성향 지수 0~100). 정확한 궁합이 아니라 응답 점수의 위치.
        const track = el('div', 'pair-track');
        track.setAttribute('role', 'img');
        track.setAttribute('aria-label', ui.you + ' ' + axisPctLabel(c.axis, c.a.D) + ', ' + ui.friend + ' ' + axisPctLabel(c.axis, c.b.D));
        [['me', c.a], ['friend', c.b]].forEach(function (p) {
          const dot = el('span', 'pair-dot ' + p[0]);
          dot.style.left = p[1].rightPct + '%';
          track.appendChild(dot);
        });
        track.appendChild(el('span', 'bar-mid'));
        li.appendChild(track);
        const poles = el('div', 'bar-labels');
        poles.appendChild(el('span', null, d.left + ' ' + d.leftName));
        poles.appendChild(el('span', null, d.right + ' ' + d.rightName));
        li.appendChild(poles);
        li.appendChild(el('p', 'pair-values', ui.you + ' ' + axisPctLabel(c.axis, c.a.D) + ' · ' + ui.friend + ' ' + axisPctLabel(c.axis, c.b.D)));
      }
      const text = c.kind === 'boundary' ? PS.MODULE_TEXT.boundaryDifference : c.kind === 'insufficient' ? SOC.relationship.fallbacks.insufficient : c.copy && c.copy.description;
      if (text) li.appendChild(el('p', null, text));
      list.appendChild(li);
    });
    $('compare-note').textContent = CAT.relationships.note;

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
      shareBox.appendChild(checkRow(ui.shareConsent, ok, function (on) { ok = on; drawShare(); }, 'consent'));
      const b = makeButton('비교 결과 공유하기', 'btn btn-secondary btn-block', function () {
        if (!ok) return;
        // contentRules.shareCards 'friends' 필드: codes, names, headline, axisComparisons (축별로는 방향 구분만, 점수·결 유사도는 넣지 않음)
        shareOrCopy(compareShareText(cmp), siteUrl(), '비교 결과 문구를 복사했어요');
      });
      b.disabled = !ok;
      shareBox.appendChild(b);
      const cb = makeButton(cardButtonLabel(), 'btn btn-secondary btn-block btn-card', function () {
        if (ok && cardReady(card)) shareCardImage(card.get(), cmp.types.join('-') + '-friends-card.png');
      });
      cb.disabled = !ok || !cardReady(card);
      shareBox.appendChild(cb);
    };
    drawShare();
    more.appendChild(shareBox);
  }

  /* ───────── 친구의 결 맞히기 ─────────
   * 예상 문항(guessContent.json, GQ01~GQ12)의 답은 이 탭의 sessionStorage(pt-guess-progress)에만 두고, 확정하면 예상 결과
   * (예상 유형·축별 관찰 단서 수·단서 구분)만 이 브라우저의 localStorage(pt-guesses)에 남긴다. 기존 32문항 응답·결과와 섞지 않는다.
   * 친구에게 보내는 초대 링크(#gi=)에는 예상 ID만 담고, 친구가 보내는 결과 링크(#ga=)는 예상을 만든 브라우저에서만 열린다.
   * 받은 결과는 처음 받은 것을 저장해 두고 다시 바꾸지 않는다 (친구가 다시 검사해도 그대로).
   */
  const guessState = { timer: null, notice: null };
  let guessShareCard = null;

  function guessQuestions() {
    return SOC.guess.questionOrder.map(function (id) { return SOC.guess.questions.find(function (q) { return q.id === id; }); });
  }

  // 진행 중인 예상: 알려진 문항·선택지·축·글자만 남긴다
  function loadGuessProgress() {
    const p = load(GUESS_PROGRESS_KEY);
    if (!p || p.v !== SOC.guess.version || (p.mode !== 'scenario12' && p.mode !== 'direct')) return null;
    const answers = {};
    guessQuestions().forEach(function (q) {
      const v = p.answers && p.answers[q.id];
      if (q.options.some(function (o) { return o.id === v; })) answers[q.id] = v;
    });
    const ties = {};
    PS.AXES.forEach(function (axis) {
      const v = p.ties && p.ties[axis];
      if (typeof v === 'string' && axis.split('/').indexOf(v) !== -1) ties[axis] = v;
    });
    const direct = PS.AXES.map(function (axis, i) {
      const v = Array.isArray(p.direct) ? p.direct[i] : null;
      return typeof v === 'string' && axis.split('/').indexOf(v) !== -1 ? v : null;
    });
    return { v: p.v, mode: p.mode, answers: answers, ties: ties, direct: direct,
      label: typeof p.label === 'string' ? p.label.slice(0, 20) : '', tieIndex: Number.isInteger(p.tieIndex) ? p.tieIndex : 0 };
  }
  function saveGuessProgress(p) { save(GUESS_PROGRESS_KEY, p); }
  function newGuessProgress(mode, label) {
    return { v: SOC.guess.version, mode: mode, answers: {}, ties: {}, direct: [null, null, null, null], label: label, tieIndex: 0 };
  }

  // 확정한 예상 목록 (localStorage). 형식이 맞지 않는 항목은 버린다.
  function validGuess(x) {
    const okOutcome = x && (x.outcome === null || (x.outcome && x.outcome.actual && CODE_RE.test(x.outcome.actual.typeCode) &&
      Array.isArray(x.outcome.actual.D) && x.outcome.actual.D.length === 4 && Array.isArray(x.outcome.actual.noEvidence) && x.outcome.actual.noEvidence.length === 4 &&
      consistentProfile(x.outcome.actual.typeCode, x.outcome.actual.D, x.outcome.actual.noEvidence)));
    return Boolean(x && okOutcome && GUESS_ID_RE.test(x.id) && CODE_RE.test(x.predicted) && (x.mode === 'scenario12' || x.mode === 'direct') &&
      Array.isArray(x.axes) && x.axes.length === 4 && typeof x.label === 'string');
  }
  function loadGuesses() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(GUESSES_KEY) || 'null'); } catch (e) { raw = null; }
    return raw && Array.isArray(raw.items) ? raw.items.filter(validGuess) : [];
  }
  function saveGuesses(items) {
    try { localStorage.setItem(GUESSES_KEY, JSON.stringify({ v: 1, items: items.slice(0, GUESS_LIMIT) })); return true; } catch (e) { return false; }
  }
  function findGuess(id) { return loadGuesses().find(function (g) { return g.id === id; }) || null; }
  function newGuessId() {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const buf = new Uint8Array(10);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
    else for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
    let id = '';
    for (let i = 0; i < buf.length; i++) id += chars.charAt(buf[i] % chars.length);
    return id;
  }
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // 진행 상태 → 예상 (상황 문항은 12개를 다 답해야, 직접 고르기는 네 글자를 다 골라야 만들어진다)
  function predictionOf(p) {
    if (!p) return null;
    if (p.mode === 'direct') {
      const code = p.direct.join('');
      return CODE_RE.test(code) ? PS.directPrediction(code) : null;
    }
    if (guessQuestions().some(function (q) { return p.answers[q.id] === undefined; })) return null;
    return PS.predictFriend(p.answers, p.ties, SOC.guess);
  }
  // 단서가 반반이거나 모두 "모름"인 축 (추가 예상 대상, 문항 순서대로)
  function tiedAxes(p) {
    return PS.predictFriend(p.answers, {}, SOC.guess).axes.filter(function (a) { return a.tied; }).map(function (a) { return a.axis; });
  }
  // 갈 수 있는 가장 뒤 문항 = 아직 답하지 않은 첫 문항 (다 답했으면 마지막 문항)
  function guessReachable(p) {
    const i = guessQuestions().findIndex(function (q) { return p.answers[q.id] === undefined; });
    return i === -1 ? guessQuestions().length - 1 : i;
  }
  function stopGuessTimer() { clearTimeout(guessState.timer); guessState.timer = null; }
  function guessRoot() { const r = $('guess-root'); clear(r); return r; }
  function guessTitle() { document.title = pageTitle(BRAND.features.guess.name); }
  function poleName(axis, letter) { const d = axisDef(axis); return letter === d.left ? d.leftName : d.rightName; }

  // 첫 화면: 안내, 이름표(선택), 모드 선택, 내가 만든 예상 목록
  function renderGuessHome() {
    guessTitle();
    const g = UI().guess, root = guessRoot();
    root.appendChild(el('h1', 'compare-title', BRAND.features.guess.copy));
    root.appendChild(el('p', 'muted', g.intro));
    root.appendChild(el('div', 'notice', g.notEvaluation));
    const field = el('label', 'field');
    field.appendChild(el('span', 'field-label', g.labelPrompt));
    const input = el('input', 'field-input');
    input.type = 'text';
    input.id = 'guess-label';
    input.maxLength = 20;
    input.placeholder = g.labelPlaceholder;
    input.autocomplete = 'off';
    field.appendChild(input);
    root.appendChild(field);
    const modes = el('div', 'mode-list');
    ['scenario12', 'direct'].forEach(function (mode) {
      const b = makeButton('', 'feature-link mode-link', function () {
        stopGuessTimer();
        saveGuessProgress(newGuessProgress(mode, input.value.trim().slice(0, 20)));
        go(mode === 'direct' ? 'gd' : 'gq=1');
      });
      b.setAttribute('data-mode', mode);
      b.appendChild(el('span', 'feature-name', g.modes[mode].title));
      b.appendChild(el('span', 'feature-copy', g.modes[mode].desc));
      modes.appendChild(b);
    });
    root.appendChild(modes);
    const p = loadGuessProgress();
    if (p && (p.mode === 'direct' ? p.direct.some(Boolean) : Object.keys(p.answers).length > 0)) {
      root.appendChild(makeButton(g.resumeButton, 'btn btn-secondary btn-block', function () {
        go(p.mode === 'direct' ? 'gd' : 'gq=' + (guessReachable(p) + 1));
      }));
    }
    const items = loadGuesses();
    if (items.length) {
      root.appendChild(el('h2', 'section-title', g.listTitle));
      const list = el('div', 'guess-list');
      items.forEach(function (it) {
        const b = makeButton('', 'guess-item', function () { go('gr=' + it.id); });
        b.setAttribute('data-id', it.id);
        b.appendChild(el('span', 'guess-item-label', it.label || g.unnamed));
        b.appendChild(el('span', 'guess-item-meta', it.createdAt + ' · ' + (it.outcome ? g.listDone : g.listWaiting)));
        list.appendChild(b);
      });
      root.appendChild(list);
    }
    root.appendChild(el('p', 'fine', g.storageNote));
  }

  // 상황 문항 (index 0~11). 답을 고르면 다음 문항으로. 아직 답하지 않은 문항을 건너뛸 수 없다.
  function renderGuessQuestion(index) {
    const p = loadGuessProgress();
    if (!p || p.mode !== 'scenario12') { replaceHash('guess'); return; }
    const qs = guessQuestions(), last = guessReachable(p);
    if (!(index >= 0 && index <= last)) { replaceHash('gq=' + (last + 1)); return; }
    guessTitle();
    const g = UI().guess, q = qs[index], root = guessRoot();
    const top = el('div', 'quiz-top');
    top.appendChild(el('span', 'quiz-count', (index + 1) + ' / ' + qs.length));
    top.id = 'guess-count';
    root.appendChild(top);
    const bar = el('div', 'progress');
    bar.setAttribute('aria-hidden', 'true');
    const barFill = el('div', 'progress-fill');
    barFill.style.width = (index / qs.length * 100) + '%';
    bar.appendChild(barFill);
    root.appendChild(bar);
    root.appendChild(el('p', 'quiz-label', g.questionLabel + ' · ' + String(index + 1).padStart(2, '0')));
    const h = el('h2', 'question', q.text);
    h.id = 'guess-question';
    root.appendChild(h);
    const box = el('div', 'options');
    box.id = 'guess-options';
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-labelledby', 'guess-question');
    q.options.forEach(function (o, i) {
      const b = makeButton('', 'option option-card' + (o.direction === null ? ' option-unknown' : ''), function () { chooseGuessAnswer(index, o.id); });
      b.setAttribute('role', 'radio');
      b.setAttribute('data-option', o.id);
      b.setAttribute('aria-checked', p.answers[q.id] === o.id ? 'true' : 'false');
      b.appendChild(el('span', 'num', String(i + 1)));
      b.appendChild(el('span', null, o.text));
      box.appendChild(b);
    });
    root.appendChild(box);
    const nav = el('div', 'quiz-nav');
    const prev = makeButton('← 이전', 'btn btn-secondary', function () { prevGuess(index); });
    prev.id = 'guess-prev';
    prev.disabled = index === 0;
    const next = makeButton(index === qs.length - 1 ? '예상 보기' : '다음', 'btn btn-primary', function () { nextGuess(index); });
    next.id = 'guess-next';
    next.disabled = p.answers[q.id] === undefined;
    nav.appendChild(prev);
    nav.appendChild(next);
    root.appendChild(nav);
    root.appendChild(el('p', 'hint', '숫자 키 1~3으로 고르고, ← 키로 이전 문항에 갈 수 있어요.'));
  }
  function chooseGuessAnswer(index, optionId) {
    if (guessState.timer) return;
    const p = loadGuessProgress();
    if (!p) return;
    const q = guessQuestions()[index];
    if (p.answers[q.id] !== optionId) delete p.ties[q.axis];   // 답을 바꾸면 그 축의 추가 예상은 지운다 (패키지 README 3항)
    p.answers[q.id] = optionId;
    saveGuessProgress(p);
    Array.prototype.forEach.call($('guess-options').children, function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-option') === optionId ? 'true' : 'false');
    });
    $('guess-next').disabled = false;
    guessState.timer = setTimeout(function () { guessState.timer = null; nextGuess(index); }, CONFIG.advanceDelay);
  }
  function nextGuess(index) {
    stopGuessTimer();
    const p = loadGuessProgress();
    const qs = guessQuestions();
    if (!p || p.answers[qs[index].id] === undefined) return;
    if (index < qs.length - 1) { pushStep('gq=' + (index + 2), 'g' + index); return; }
    const pred = predictionOf(p);
    if (pred.pending.length) {
      p.tieIndex = tiedAxes(p).indexOf(pred.pending[0]);
      saveGuessProgress(p);
      pushStep('gt', 'g' + index);
    } else {
      pushStep('gc', 'g' + index);
    }
  }
  function prevGuess(index) {
    stopGuessTimer();
    if (index === 0) return;
    if (cameFrom('g' + (index - 1))) { history.back(); return; }
    replaceHash('gq=' + index);
  }

  // 추가 예상: 단서가 반반(1:1)이거나 모두 "모름"(0:0)인 축마다 GT 문항 하나. 추가 예상은 관찰 단서로 세지 않는다.
  function renderGuessTie() {
    const p = loadGuessProgress();
    if (!p || p.mode !== 'scenario12' || guessQuestions().some(function (q) { return p.answers[q.id] === undefined; })) { replaceHash('guess'); return; }
    const axes = tiedAxes(p);
    if (!axes.length) { replaceHash('gc'); return; }
    if (p.tieIndex < 0 || p.tieIndex >= axes.length) p.tieIndex = 0;
    const axis = axes[p.tieIndex], tq = SOC.guess.tieQuestions[axis];
    guessTitle();
    const g = UI().guess, root = guessRoot();
    const top = el('div', 'quiz-top');
    top.appendChild(el('span', 'quiz-count', fill(g.tieCount, { n: p.tieIndex + 1, total: axes.length })));
    top.id = 'guess-count';
    root.appendChild(top);
    const bar = el('div', 'progress');
    bar.setAttribute('aria-hidden', 'true');
    const barFill = el('div', 'progress-fill');
    barFill.style.width = '100%';
    bar.appendChild(barFill);
    root.appendChild(bar);
    root.appendChild(el('p', 'quiz-label', axisName(axis)));
    const h = el('h2', 'question tie-title', g.tieTitle);
    h.id = 'guess-question';
    root.appendChild(h);
    root.appendChild(el('p', 'tie-guide', tq.text));
    const box = el('div', 'options');
    box.id = 'guess-options';
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-labelledby', 'guess-question');
    tq.options.forEach(function (o, i) {
      const b = makeButton('', 'option option-card', function () { chooseGuessTie(axis, o.id); });
      b.setAttribute('role', 'radio');
      b.setAttribute('data-option', o.id);
      b.setAttribute('aria-checked', p.ties[axis] === o.id ? 'true' : 'false');
      b.appendChild(el('span', 'num', String(i + 1)));
      b.appendChild(el('span', null, o.text));
      box.appendChild(b);
    });
    root.appendChild(box);
    const nav = el('div', 'quiz-nav');
    const prev = makeButton('← 이전', 'btn btn-secondary', prevGuessTie);
    prev.id = 'guess-prev';
    nav.appendChild(prev);
    root.appendChild(nav);
  }
  function chooseGuessTie(axis, letter) {
    if (guessState.timer) return;
    const p = loadGuessProgress();
    if (!p) return;
    p.ties[axis] = letter;
    saveGuessProgress(p);
    Array.prototype.forEach.call($('guess-options').children, function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-option') === letter ? 'true' : 'false');
    });
    guessState.timer = setTimeout(function () {
      guessState.timer = null;
      const q = loadGuessProgress();
      const axes = tiedAxes(q), pred = predictionOf(q);
      if (q.tieIndex < axes.length - 1) {
        q.tieIndex += 1;
        saveGuessProgress(q);
        renderGuessTie();
        window.scrollTo(0, 0);
      } else if (pred.pending.length) {
        q.tieIndex = axes.indexOf(pred.pending[0]);
        saveGuessProgress(q);
        renderGuessTie();
        window.scrollTo(0, 0);
      } else {
        pushStep('gc', 'gt');
      }
    }, CONFIG.advanceDelay);
  }
  function prevGuessTie() {
    stopGuessTimer();
    const p = loadGuessProgress();
    if (p && p.tieIndex > 0) {
      p.tieIndex -= 1;
      saveGuessProgress(p);
      renderGuessTie();
      return;
    }
    const last = guessQuestions().length - 1;
    if (cameFrom('g' + last)) { history.back(); return; }
    replaceHash('gq=' + (last + 1));
  }

  // 직접 고르기: 축마다 한 글자, 또는 16가지 결에서 바로 고르기
  function renderGuessDirect() {
    const p = loadGuessProgress();
    if (!p || p.mode !== 'direct') { replaceHash('guess'); return; }
    guessTitle();
    const g = UI().guess, root = guessRoot();
    root.appendChild(el('h1', 'compare-title', g.directTitle));
    const rows = el('div', 'direct-axes');
    E.AXES.forEach(function (a, i) {
      const row = el('div', 'direct-row');
      row.setAttribute('data-axis', a.axis);
      row.appendChild(el('p', 'direct-axis', axisName(a.axis)));
      const seg = el('div', 'seg');
      [[a.left, a.leftName], [a.right, a.rightName]].forEach(function (pole) {
        const b = makeButton(pole[0] + ' ' + pole[1], 'seg-btn', function () {
          const q = loadGuessProgress();
          q.direct[i] = pole[0];
          saveGuessProgress(q);
          renderGuessDirect();
        });
        b.setAttribute('data-letter', pole[0]);
        b.setAttribute('aria-pressed', p.direct[i] === pole[0] ? 'true' : 'false');
        seg.appendChild(b);
      });
      row.appendChild(seg);
      rows.appendChild(row);
    });
    root.appendChild(rows);
    const code = p.direct.join('');
    const ready = CODE_RE.test(code);
    if (ready) {
      const cards = el('div', 'compare-cards guess-preview');
      cards.appendChild(compareCard(code, g.predicted));
      root.appendChild(cards);
    }
    const nav = el('div', 'quiz-nav');
    const back = makeButton('← 처음으로', 'btn btn-secondary', function () { go('guess'); });
    back.id = 'guess-prev';
    const next = makeButton('다음', 'btn btn-primary', function () {
      const q = loadGuessProgress();
      if (q && CODE_RE.test(q.direct.join(''))) pushStep('gc', 'gd');
    });
    next.id = 'guess-next';
    next.disabled = !ready;
    nav.appendChild(back);
    nav.appendChild(next);
    root.appendChild(nav);
    root.appendChild(el('p', 'section-label guess-grid-label', g.directGrid));
    const grid = el('div', 'guess-grid');
    renderTypeGrid(grid, ready ? code : null, function (c) {
      const q = loadGuessProgress();
      q.direct = c.split('');
      saveGuessProgress(q);
      renderGuessDirect();
    });
    root.appendChild(grid);
  }

  // 축별 예상 근거: 예상 글자, 관찰 단서 수(상황 문항), 단서 구분. 확률이나 타인 평가 점수로 보이지 않게 개수·구분만.
  function guessEvidenceList(axes) {
    const g = UI().guess;
    const ul = el('ul', 'axis-compare guess-evidence');
    axes.forEach(function (a) {
      const li = el('li');
      li.setAttribute('data-axis', a.axis);
      li.setAttribute('data-evidence', a.evidence);
      const head = el('div', 'axis-compare-head');
      head.appendChild(el('span', 'bar-axis', axisName(a.axis)));
      head.appendChild(el('span', 'badge badge-level', a.letter + ' ' + poleName(a.axis, a.letter)));
      li.appendChild(head);
      const bits = [g.evidence[a.evidence]];
      if (a.known !== undefined && a.known !== null) bits.unshift(fill(g.observationCount, { n: a.known }));
      li.appendChild(el('p', null, bits.join(' · ')));
      ul.appendChild(li);
    });
    return ul;
  }

  function renderGuessConfirm() {
    const p = loadGuessProgress();
    const pred = predictionOf(p);
    if (!pred || pred.status !== 'complete') {
      replaceHash(!p ? 'guess' : p.mode === 'direct' ? 'gd' : 'gq=' + (guessReachable(p) + 1));
      return;
    }
    guessTitle();
    const g = UI().guess, root = guessRoot();
    root.appendChild(el('h1', 'compare-title', g.confirmTitle));
    if (p.label) root.appendChild(el('p', 'guess-label-line', p.label));
    const cards = el('div', 'compare-cards');
    cards.appendChild(compareCard(pred.predictedTypeCode, g.predicted));
    root.appendChild(cards);
    root.appendChild(guessEvidenceList(pred.axes));
    if (pred.note) root.appendChild(el('p', 'fine', pred.note));
    root.appendChild(el('div', 'notice', g.confirmNote));
    const acts = el('div', 'result-actions');
    const ok = makeButton(g.confirmButton, 'btn btn-primary btn-wide', confirmGuess);
    ok.id = 'guess-confirm';
    acts.appendChild(ok);
    acts.appendChild(makeButton(g.editButton, 'btn btn-secondary btn-wide', function () { go(p.mode === 'direct' ? 'gd' : 'gq=1'); }));
    root.appendChild(acts);
  }
  function confirmGuess() {
    const p = loadGuessProgress();
    const pred = predictionOf(p);
    if (!pred || pred.status !== 'complete') return;
    const items = loadGuesses();
    let id = newGuessId();
    while (items.some(function (x) { return x.id === id; })) id = newGuessId();
    const entry = {
      id: id, label: p.label, mode: pred.mode, predicted: pred.predictedTypeCode,
      axes: pred.axes.map(function (a) { return { axis: a.axis, letter: a.letter, known: a.known === undefined ? null : a.known, evidence: a.evidence, extraChoiceUsed: Boolean(a.extraChoiceUsed) }; }),
      guessVersion: SOC.guess.version, createdAt: today(), outcome: null
    };
    if (!saveGuesses([entry].concat(items))) { toast('이 브라우저에서는 예상을 저장할 수 없어요'); return; }
    drop(GUESS_PROGRESS_KEY);
    replaceHash('gr=' + id);
  }

  // 내가 만든 예상: 결과 전이면 초대 링크, 결과가 왔으면 맞히기 결과
  function renderGuessDetail(id) {
    guessTitle();
    const g = UI().guess, root = guessRoot();
    const it = findGuess(id);
    if (!it) {
      root.appendChild(el('div', 'notice', g.missing));
      root.appendChild(makeButton(BRAND.features.guess.name, 'btn btn-primary btn-block', function () { go('guess'); }));
      return;
    }
    if (guessState.notice) {
      root.appendChild(el('div', 'notice', guessState.notice));
      guessState.notice = null;
    }
    if (it.outcome) renderGuessResult(root, it);
    else renderGuessWaiting(root, it);
    const del = makeButton(g.deleteButton, 'btn-text btn-wide', function () {
      if (!window.confirm(g.deleteConfirm)) return;
      saveGuesses(loadGuesses().filter(function (x) { return x.id !== id; }));
      replaceHash('guess');
    });
    del.id = 'guess-delete';
    root.appendChild(del);
    root.appendChild(el('p', 'fine', g.storageNote));
  }
  function renderGuessWaiting(root, it) {
    const g = UI().guess;
    root.appendChild(el('h1', 'compare-title', g.waitingTitle));
    if (it.label) root.appendChild(el('p', 'guess-label-line', it.label));
    const cards = el('div', 'compare-cards');
    cards.appendChild(compareCard(it.predicted, g.predicted));
    root.appendChild(cards);
    root.appendChild(guessEvidenceList(it.axes));
    root.appendChild(el('p', 'muted', g.inviteNote));
    const url = siteUrl() + '#gi=' + it.id;
    const acts = el('div', 'result-actions panel-actions');
    const s = makeButton('초대 링크 보내기', 'btn btn-primary', function () { shareOrCopy(g.inviteText, url, '초대 링크를 복사했어요'); });
    s.id = 'guess-invite-share';
    const c = makeButton('초대 링크 복사', 'btn btn-secondary', function () { copyText(url, '초대 링크를 복사했어요'); });
    c.id = 'guess-invite-copy';
    acts.appendChild(s);
    acts.appendChild(c);
    root.appendChild(acts);
  }
  function evaluateStored(it) {
    try { return PS.evaluateGuess(it.predicted, PS.profileFromLink(it.outcome.actual), SOC.guess); } catch (e) { return null; }
  }
  function renderGuessResult(root, it) {
    const g = UI().guess;
    const ev = evaluateStored(it);
    if (!ev) { root.appendChild(el('div', 'notice notice-error', '받은 결과를 읽지 못했어요.')); return; }
    const title = el('h1', 'compare-title guess-title', ev.title);
    title.id = 'guess-result-title';
    root.appendChild(title);
    if (it.label) root.appendChild(el('p', 'guess-label-line', it.label));
    const cards = el('div', 'compare-cards');
    cards.appendChild(compareCard(ev.predictedTypeCode, g.predicted));
    cards.appendChild(compareCard(ev.actualTypeCode, g.actual));
    root.appendChild(cards);
    const count = el('p', 'guess-count', fill(g.matchedCount, { n: ev.matchedCount }));
    count.id = 'guess-count-line';
    root.appendChild(count);
    const head = el('p', 'guess-headline', ev.headline);
    head.id = 'guess-headline';
    root.appendChild(head);
    const ul = el('ul', 'axis-compare guess-axes');
    ul.id = 'guess-axes';
    ev.axes.forEach(function (a) {
      const li = el('li');
      li.setAttribute('data-axis', a.axis);
      li.setAttribute('data-interpretation', a.interpretation);
      const h = el('div', 'axis-compare-head');
      h.appendChild(el('span', 'bar-axis', axisName(a.axis)));
      h.appendChild(el('span', 'badge badge-level', g.interpretations[a.interpretation]));
      li.appendChild(h);
      const level = a.interpretation === 'insufficient' ? '' : ' (' + E.LEVEL_NAMES[a.actualLevel] + ')';
      li.appendChild(el('p', 'pair-values', g.predicted + ' ' + a.predicted + ' ' + poleName(a.axis, a.predicted) + ' → ' + g.actual + ' ' + a.actualLetter + ' ' + poleName(a.axis, a.actualLetter) + level));
      li.appendChild(el('p', null, a.text));
      ul.appendChild(li);
    });
    root.appendChild(ul);
    root.appendChild(el('p', 'fine', ev.note));
    root.appendChild(guessShareBox(ev));
  }
  function guessShareText(ev) {
    const g = UI().guess;
    return [g.shareTitle, g.predicted + ' ' + ev.predictedTypeCode + ' ' + typeName(ev.predictedTypeCode) + ' → ' + g.actual + ' ' + ev.actualTypeCode + ' ' + typeName(ev.actualTypeCode),
      guessHeadline(ev), CAT.rules.shareCTA].join('\n');
  }
  // 맞히기 결과 공유: 친구 유형이 함께 나가므로 확인을 받는다. 링크는 사이트 주소만 (예상·점수는 담지 않음).
  function guessShareBox(ev) {
    const g = UI().guess;
    const box = el('div', 'panel guess-share');
    let ok = false;
    if (guessShareCard) guessShareCard.dispose();
    const card = guessShareCard = cardController(function () {
      const old = box.querySelector('.share-card');
      if (old) old.replaceWith(cardPreview(card));
      const b = box.querySelector('.btn-card');
      if (b) b.disabled = !ok || !cardReady(card);
    });
    const draw = function () {
      clear(box);
      box.appendChild(el('h2', 'panel-title', g.shareTitle + ' 공유'));
      card.update(shareCardSpec('guess', ev));
      box.appendChild(cardPreview(card));
      box.appendChild(checkRow(g.shareConsent, ok, function (on) { ok = on; draw(); }, 'consent'));
      const b = makeButton('결과 공유하기', 'btn btn-secondary btn-block', function () {
        if (ok) shareOrCopy(guessShareText(ev), siteUrl(), '결과 문구를 복사했어요');
      });
      b.disabled = !ok;
      box.appendChild(b);
      const cb = makeButton(cardButtonLabel(), 'btn btn-secondary btn-block btn-card', function () {
        if (ok && cardReady(card)) shareCardImage(card.get(), ev.predictedTypeCode + '-' + ev.actualTypeCode + '-guess-card.png');
      });
      cb.disabled = !ok || !cardReady(card);
      box.appendChild(cb);
    };
    draw();
    return box;
  }

  // 친구가 연 초대 링크: 예상은 보이지 않는다. 검사 결과가 있으면 동의 후 결과 링크를 보낸다.
  function renderGuessInvite(id) {
    guessTitle();
    const g = UI().guess, root = guessRoot();
    if (findGuess(id)) {
      root.appendChild(el('div', 'notice', g.ownInvite));
      root.appendChild(makeButton('내 예상 보기', 'btn btn-primary btn-block', function () { go('gr=' + id); }));
      return;
    }
    root.appendChild(el('h1', 'compare-title', BRAND.features.guess.copy));
    root.appendChild(el('p', 'muted', g.friendIntro));
    root.appendChild(el('div', 'notice', g.notEvaluation));
    const own = currentOwnResult();
    if (!own) {
      root.appendChild(el('p', 'muted', g.friendNoResult));
      const b = makeButton('검사하고 결과 보내기', 'btn btn-primary btn-block', function () {
        save(GUESS_INVITE_KEY, id);
        resetQuiz();
        go('quiz');
      });
      b.id = 'guess-take-test';
      b.disabled = dataErrors.length > 0;
      root.appendChild(b);
      return;
    }
    const cards = el('div', 'compare-cards');
    cards.appendChild(compareCard(own.typeCode, UI().compare.you));
    root.appendChild(cards);
    let consent = false;
    const box = el('div', 'guess-reply');
    const draw = function () {
      clear(box);
      box.appendChild(checkRow(g.friendConsent, consent, function (on) { consent = on; draw(); }, 'consent'));
      const link = function () {
        const prof = consent ? myLinkProfile(own) : null;
        return prof ? siteUrl() + '#ga=' + encodeGuessReply(id, prof) : null;
      };
      const acts = el('div', 'result-actions panel-actions');
      const s = makeButton('결과 보내기', 'btn btn-primary', function () {
        const url = link();
        if (url) { drop(GUESS_INVITE_KEY); shareOrCopy(g.replyText, url, '결과 링크를 복사했어요'); }
      });
      s.id = 'guess-reply-share';
      const c = makeButton('결과 링크 복사', 'btn btn-secondary', function () {
        const url = link();
        if (url) { drop(GUESS_INVITE_KEY); copyText(url, '결과 링크를 복사했어요'); }
      });
      c.id = 'guess-reply-copy';
      s.disabled = c.disabled = !consent;
      acts.appendChild(s);
      acts.appendChild(c);
      box.appendChild(acts);
    };
    draw();
    root.appendChild(box);
    root.appendChild(makeButton('내 결과 보기', 'btn btn-secondary btn-wide', function () { go('r=' + encodeResult(own)); }));
  }

  // 친구가 보낸 결과 링크: 예상을 만든 브라우저에서만 처리한다. 처음 받은 결과만 저장하고 내 예상 화면(#gr=)으로 바꿔 연다.
  function receiveGuessReply(token) {
    const rep = decodeGuessReply(token);
    if (!rep) return false;
    const items = loadGuesses();
    const it = items.find(function (x) { return x.id === rep.id; });
    if (!it) {
      guessTitle();
      const root = guessRoot();
      root.appendChild(el('div', 'notice', UI().guess.notFound));
      root.appendChild(makeButton(BRAND.features.guess.name, 'btn btn-primary btn-block', function () { go('guess'); }));
      showScreen('guess');
      return true;
    }
    const actual = { typeCode: rep.link.typeCode, D: rep.link.D, noEvidence: rep.link.noEvidence };
    if (!it.outcome) {
      it.outcome = { actual: actual, receivedAt: today(), guessVersion: SOC.guess.version, contentVersion: SOC.manifest.version };
      saveGuesses(items);
    } else if (JSON.stringify(it.outcome.actual) !== JSON.stringify(actual)) {
      guessState.notice = UI().guess.alreadyAnswered;
    }
    replaceHash('gr=' + it.id);
    return true;
  }

  function compareShareText(cmp) {
    const kinds = UI().compare.kinds;
    const axes = cmp.comparisons.map(function (c) { return axisName(c.axis) + ' ' + kinds[c.kind]; }).join(' · ');
    return [shareCardTitle('friends'), cmp.types[0] + ' ' + typeName(cmp.types[0]) + ' × ' + cmp.types[1] + ' ' + typeName(cmp.types[1]), '“' + cmp.headline + '”', axes, CAT.rules.shareCTA].join('\n');
  }

  /* ───────── 키보드 ───────── */

  function onKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!$('screen-guess').hidden) { onGuessKey(e); return; }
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

  // 맞히기 문항·추가 예상 화면에서만: 숫자 키로 고르기, ← 키로 이전 (입력칸에 쓰는 중에는 무시)
  function onGuessKey(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const box = $('guess-options');
    if (!box || !(params.has('gq') || params.has('gt'))) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= box.children.length) {
      e.preventDefault();
      box.children[n - 1].click();
    } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
      e.preventDefault();
      const prev = $('guess-prev');
      if (prev && !prev.disabled) prev.click();
    }
  }

  /* ───────── 라우팅 ───────── */

  // 맞히기 주소 → 그릴 함수 (없으면 null). 그릴 수 없는 주소는 각 함수가 replaceHash로 맞는 주소로 바꾼다.
  function guessRouteOf(params) {
    if (params.has('guess')) return renderGuessHome;
    if (params.has('gq')) {
      const raw = params.get('gq') || '';
      const n = /^[1-9]\d?$/.test(raw) ? Number(raw) - 1 : -1;
      return function () { renderGuessQuestion(n); };
    }
    if (params.has('gt')) return renderGuessTie;
    if (params.has('gd')) return renderGuessDirect;
    if (params.has('gc')) return renderGuessConfirm;
    const id = params.get('gr') || params.get('gi');
    if (id !== null && GUESS_ID_RE.test(id)) {
      return params.has('gr') ? function () { renderGuessDetail(id); } : function () { renderGuessInvite(id); };
    }
    return null;
  }

  function route() {
    stopTimer();
    stopGuessTimer();
    if (!CAT || !SOC || !BRAND) return;
    clear($('guess-root'));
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
      const link = decodeCompare(SOC.relationship, token);
      if (link) {
        renderCompare(link, token);
        showScreen('compare');
        return;
      }
      if (isOldCompareLink(token)) {
        renderOldCompare(token);
        showScreen('compare');
        return;
      }
    }

    // 친구의 결 맞히기
    if (params.has('ga') && receiveGuessReply(params.get('ga'))) return;
    if (!dataErrors.length) {
      const guessRoute = guessRouteOf(params);
      if (guessRoute) {
        guessRoute();
        if (!$('guess-root').firstChild) return;   // 다른 주소로 바꿔 여는 중
        showScreen('guess');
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
  $('brand-home').addEventListener('click', function () { go(''); });
  document.addEventListener('keydown', onKeyDown);

  if (!E || !PC || !PS || !window.PTLoadCatalog || !window.PTLoadSocial || !window.PTReadJson) {
    loadFailed(new Error('스크립트 파일 누락'));
    return;
  }
  migrateLegacyStorage();
  restoreProgress();
  Promise.all([
    window.PTLoadCatalog(CONFIG.contentBase),
    window.PTLoadSocial(CONFIG.socialBase),
    window.PTReadJson(CONFIG.brandFile)
  ]).then(function (loaded) {
    CAT = loaded[0];
    SOC = loaded[1];
    BRAND = loaded[2];
    applyBrand();
    dataErrors = checkData(CAT, SOC);
    $('versions').textContent = [E.QUESTIONNAIRE_VERSION, E.SCORING_VERSION, CAT.rules.version, SOC.manifest.version].join(' · ');
    window.addEventListener('hashchange', route);
    route();
    document.documentElement.setAttribute('data-ready', '1');
  }, loadFailed);
})();
