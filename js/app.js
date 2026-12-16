/*
 * 사람 유형 검사 — 화면 흐름.
 * 계산은 js/scoring.js(window.PTScoring)만 사용하고, 여기서는 점수를 따로 계산하지 않는다.
 * 문항: data/questions.js · 유형 소개: content/types.js · 개인화 문구: content/result-content.js
 *
 * 주소(#) 규칙
 *   (없음)                     시작 화면
 *   #quiz                      기본 문항 32개 (명세 4장 순서)
 *   #tie                       원점수가 정확히 0인 축의 추가 A/B 선택 (있을 때만)
 *   #r=2.LUMR.12.14.-12.-13    결과. 2 = 결과 주소 형식 v2(scoring-v1.1, 알파벳 G/L·C/U·M/O·R/A), 유형 코드, 축별 원점수 4개(-16~16)
 *                              공유 링크에는 원점수만 담기고 개별 답변은 담기지 않는다.
 *                              답한 사람 본인의 브라우저에서는 저장해 둔 답변으로 다시 채점해 공감 문구까지 보여준다.
 *   #t=GUOR                    유형 소개 화면
 *   옛 알파벳 주소(#r=1.PUMF..., #t=SUNF)는 새 주소로 바꿔서 연다. 화면에는 새 글자만 나온다.
 *
 * 답변은 이 브라우저 탭의 sessionStorage에만 둔다 (탭을 닫으면 사라짐). 서버로 보내지 않는다.
 */
(function () {
  'use strict';

  const E = window.PTScoring;
  const QUESTIONS = window.PT_QUESTIONS || [];
  const TYPES = window.PT_TYPES || {};
  const GROUPS = window.PT_GROUPS || {};
  const CONTENT = window.PT_RESULT_CONTENT || {};

  const CONFIG = { advanceDelay: 220 };   // 답을 고른 뒤 다음 화면으로 넘어가기까지 (ms)
  const LINK_VERSION = '2';               // 결과 주소 형식. 계산 규칙·식별자가 바뀌면 새 번호를 쓰고 옛 번호도 계속 읽게 한다
  const PROGRESS_KEY = 'pt-progress';
  const OWN_KEY = 'pt-own-result';
  // 강한 캐릭터 문구(catchphrase·hashtags)는 네 축이 모두 이 강도 이상일 때만 개인 결과에 보인다 (명세 11.5, 요청서 6장)
  const STRONG_COPY_MIN_LEVEL = 2;
  const GROUP_ORDER = ['CM', 'CO', 'UM', 'UO'];
  const COLUMN_ORDER = [['G', 'R'], ['G', 'A'], ['L', 'R'], ['L', 'A']];
  const CODE_RE = /^[GL][CU][MO][RA]$/;
  const D_RE = '(0|-?[1-9]|-?1[0-6])';
  const DS_RE = [D_RE, D_RE, D_RE, D_RE].join('\\.');
  const RESULT_RE = new RegExp('^' + LINK_VERSION + '\\.([GL][CU][MO][RA])\\.' + DS_RE + '$');

  // 알파벳 변경(v1.1) 이전 식별자 → 새 식별자. 옛 링크·옛 저장 데이터를 바꿀 때만 쓰고, 화면에는 새 글자만 보여준다.
  // 원점수·응답은 그대로 두고 글자만 바꾼다.
  const LEGACY = {
    questionnaireVersion: 'questionnaire-v1.0',
    scoringVersion: 'scoring-v1.0',
    letter: { S: 'G', P: 'L', C: 'C', U: 'U', M: 'M', N: 'O', F: 'R', A: 'A' },
    axis: { 'S/P': 'G/L', 'C/U': 'C/U', 'M/N': 'M/O', 'F/A': 'R/A' },
    codeRe: /^[SP][CU][MN][FA]$/,
    resultRe: new RegExp('^1\\.([SP][CU][MN][FA])\\.' + DS_RE + '$')
  };

  function convertLegacyCode(code) {
    return LEGACY.codeRe.test(code || '') ? code.split('').map(function (c) { return LEGACY.letter[c]; }).join('') : null;
  }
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
  function convertLegacyResultLink(str) {
    const m = LEGACY.resultRe.exec(str || '');
    return m ? LINK_VERSION + '.' + convertLegacyCode(m[1]) + '.' + m.slice(2, 6).join('.') : null;
  }

  const byId = {};
  QUESTIONS.forEach(function (q) { if (q && typeof q.id === 'string') byId[q.id] = q; });

  /* ───────── 데이터 점검 ───────── */

  function checkData() {
    if (!E) return ['계산 엔진(js/scoring.js)을 불러오지 못했어요.'];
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
    Object.keys(E.TYPE_NAMES).forEach(function (code) { if (!TYPES[code]) errors.push(code + ' 유형 소개가 없어요.'); });
    return errors;
  }

  /* ───────── 결과 주소 ───────── */

  function encodeResult(result) {
    return LINK_VERSION + '.' + result.typeCode + '.' + result.axes.map(function (a) { return a.D; }).join('.');
  }

  // 주소의 결과 값을 검증해서 읽는다. 형식이 틀리거나 코드와 점수가 맞지 않으면 null.
  function decodeResult(str) {
    const m = RESULT_RE.exec(str || '');
    if (!m) return null;
    const code = m[1];
    const ds = m.slice(2, 6).map(Number);
    const ties = {};
    E.AXES.forEach(function (a, i) { if (ds[i] === 0) ties[a.axis] = code.charAt(i); });
    let result;
    try { result = E.simulateScores(ds, ties); } catch (e) { return null; }
    return result.typeCode === code ? result : null;
  }

  window.PTApp = {
    checkData: checkData, encodeResult: encodeResult, decodeResult: decodeResult,
    convertLegacyCode: convertLegacyCode, convertLegacyTies: convertLegacyTies, convertLegacyResultLink: convertLegacyResultLink
  };

  if (!document.getElementById('app')) return;

  /* ───────── 공통 도구 ───────── */

  const dataErrors = checkData();
  const DEFAULT_TITLE = document.title;
  const state = { index: 0, answers: {}, ties: {}, tieIndex: 0, tieAxis: null, timer: null };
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

  // 작성된 문구만 돌려준다. null·빈 문자열·문자열이 아닌 값은 null.
  function authored(v) { return typeof v === 'string' && v.trim() ? v.trim() : null; }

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
    ['start', 'quiz', 'tie', 'result'].forEach(function (n) { $('screen-' + n).hidden = n !== name; });
    window.scrollTo(0, 0);
  }

  function go(hash) {
    if (location.hash.slice(1) === hash) route();
    else location.hash = hash;
  }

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
  function groupOf(code) { return code.charAt(1) + code.charAt(2); }
  function sideName(a) { return a.letter === a.left ? a.leftName : a.rightName; }

  function traitsOf(code) {
    return E.AXES.map(function (a, i) {
      return code.charAt(i) === a.left ? a.leftName : a.rightName;
    }).join(' / ');
  }

  /* ───────── 진행 상태 ───────── */

  // 옛 알파벳(v1.0)으로 저장된 진행 상태·내 결과를 새 형식으로 바꿔 다시 저장한다. 응답(문항 ID별 점수)은 그대로.
  function migrateLegacyStorage() {
    const p = load(PROGRESS_KEY);
    if (p && p.qv === LEGACY.questionnaireVersion) {
      save(PROGRESS_KEY, { qv: E.QUESTIONNAIRE_VERSION, index: p.index, answers: p.answers, ties: convertLegacyTies(p.ties) });
    }
    const own = load(OWN_KEY);
    if (own && own.qv === LEGACY.questionnaireVersion && own.sv === LEGACY.scoringVersion) {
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
    if (!p || p.qv !== E.QUESTIONNAIRE_VERSION) return;
    state.answers = cleanAnswers(p.answers);
    state.ties = cleanTies(p.ties);
    state.index = Number.isInteger(p.index) && p.index >= 0 && p.index < E.QUESTION_ORDER.length ? p.index : 0;
  }

  function saveProgress() {
    save(PROGRESS_KEY, { qv: E.QUESTIONNAIRE_VERSION, index: state.index, answers: state.answers, ties: state.ties });
  }

  function answeredCount() {
    return E.QUESTION_ORDER.filter(function (id) { return state.answers[id] !== undefined; }).length;
  }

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
      $('btn-start').disabled = true;
    }

    const done = answeredCount();
    $('btn-resume').hidden = dataErrors.length > 0 || done === 0;
    $('btn-resume').textContent = '이어서 하기 (' + done + ' / ' + E.QUESTION_ORDER.length + ')';
    $('btn-start').textContent = done > 0 ? '처음부터 다시 하기' : '검사 시작하기';
    $('start-meta').textContent = '총 ' + E.QUESTION_ORDER.length + '문항 · 약 3~5분';

    renderTypeGrid($('start-type-grid'), null);
  }

  function renderTypeGrid(container, currentCode) {
    clear(container);
    GROUP_ORDER.forEach(function (g) {
      const wrap = el('div', 'type-group');
      wrap.setAttribute('data-group', g);
      wrap.appendChild(el('p', 'type-group-label', g + ' · ' + GROUPS[g].name));
      const grid = el('div', 'type-grid');
      COLUMN_ORDER.forEach(function (col) {
        const code = col[0] + g + col[1];
        const tile = makeButton('', 'type-tile' + (code === currentCode ? ' current' : ''), function () { go('t=' + code); });
        tile.setAttribute('aria-label', code + ' ' + typeName(code));
        tile.appendChild(el('span', 't-emoji', TYPES[code].emoji));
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
      state.index += 1;
      saveProgress();
      renderQuestion();
    } else {
      finishQuestions();
    }
  }

  function prevQuestion() {
    stopTimer();
    if (state.index > 0) {
      state.index -= 1;
      saveProgress();
      renderQuestion();
    }
  }

  function finishQuestions() {
    const missing = E.QUESTION_ORDER.findIndex(function (id) { return state.answers[id] === undefined; });
    if (missing !== -1) {
      state.index = missing;
      saveProgress();
      renderQuestion();
      toast('아직 답하지 않은 문항이 있어요');
      return;
    }
    const result = E.scoreTest(state.answers, state.ties);
    if (result.pending.length) {
      state.tieIndex = tieAxesOf(result).indexOf(result.pending[0]);
      go('tie');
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
    } else {
      state.index = E.QUESTION_ORDER.length - 1;
      saveProgress();
      go('quiz');
    }
  }

  /* ───────── 결과 ───────── */

  function showOwnResult(result) {
    const encoded = encodeResult(result);
    save(OWN_KEY, {
      qv: E.QUESTIONNAIRE_VERSION, sv: E.SCORING_VERSION, cv: CONTENT.contentVersion || null,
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

  function reviewAnswers() {
    const own = load(OWN_KEY);
    stopTimer();
    state.answers = cleanAnswers(own && own.answers);
    state.ties = cleanTies(own && own.ties);
    state.index = 0;
    saveProgress();
    go('quiz');
  }

  // mode: 'own'(이 브라우저에서 검사한 결과) | 'shared'(공유받은 링크)
  function renderResult(result, mode) {
    const code = result.typeCode;
    // 네 축이 모두 경계(Level 0~1)면 유형 소개 글·캐치프레이즈·해시태그를 내 설명처럼 보여주지 않는다 (명세 11.5)
    const showStory = !result.allBoundary;

    renderCard(code, mode === 'own' ? '당신의 사람 유형은?' : '공유받은 결과', copyModeFor(result));
    renderNotices(result, mode);
    renderActions($('result-actions'), result, mode);

    $('sec-bars').hidden = false;
    renderAnalysis(result, mode);

    renderList($('sec-moments'), $('result-moments'),
      mode === 'own' ? E.selectResonance(result, CONTENT).map(function (c) { return c.text; }) : []);
    renderList($('sec-pairs'), $('result-pairs'),
      E.selectPairContent(result, CONTENT).map(function (p) { return p.text; }));

    $('story-note').hidden = showStory;
    if (!showStory) {
      $('story-note-text').textContent = '네 가지 축이 모두 경계에 가까운 결과예요. 유형 이름은 공유용 기본 캐릭터로 봐 주세요. 한쪽으로 뚜렷하게 기운 사람을 기준으로 쓴 유형 소개 글은 여기서는 생략했어요.';
      $('story-note-link').textContent = code + ' 유형 소개 글 보기 →';
    }
    renderStory(code, showStory, false);

    renderAdjacent(result);
    renderActions($('result-actions-bottom'), result, mode);
    renderTypeGrid($('result-type-grid'), code);
  }

  function renderTypePage(code) {
    renderCard(code, '16가지 사람 유형', 'full');
    clear($('result-notices'));
    renderActions($('result-actions'), null, 'type');
    $('sec-bars').hidden = true;
    renderList($('sec-moments'), $('result-moments'), TYPES[code].moments || []);
    renderList($('sec-pairs'), $('result-pairs'), []);
    $('story-note').hidden = true;
    renderStory(code, true, true);
    $('sec-adjacent').hidden = true;
    renderActions($('result-actions-bottom'), null, 'type');
    renderTypeGrid($('result-type-grid'), code);
  }

  // 결과 카드 문구 수준: 'full' = 캐치프레이즈·해시태그(강한 문구)까지, 'base' = 기본 한 줄(tagline)만, 'none' = 없음
  function copyModeFor(result) {
    if (result.axes.every(function (a) { return a.level >= STRONG_COPY_MIN_LEVEL; })) return 'full';
    return result.allBoundary ? 'none' : 'base';
  }

  function cardCopy(t, copyMode) {
    const line = copyMode === 'full' ? authored(t.catchphrase) || authored(t.tagline)
      : copyMode === 'base' ? authored(t.tagline) : null;
    const tags = copyMode === 'full' && Array.isArray(t.hashtags) ? t.hashtags.filter(authored) : [];
    return { line: line, tags: tags };
  }

  function renderCard(code, eyebrow, copyMode) {
    const t = TYPES[code];
    $('screen-result').setAttribute('data-group', groupOf(code));
    $('screen-result').setAttribute('data-code', code);
    document.title = code + ' ' + typeName(code) + ' — 사람 유형 검사';
    $('result-eyebrow').textContent = eyebrow;
    $('result-emoji').textContent = t.emoji;
    $('result-code').textContent = code;
    $('result-name').textContent = typeName(code);
    $('result-traits').textContent = traitsOf(code);

    const copy = cardCopy(t, copyMode);
    $('result-catch').hidden = !copy.line;
    $('result-catch').textContent = copy.line ? '“' + copy.line + '”' : '';

    const tags = $('result-hashtags');
    clear(tags);
    copy.tags.forEach(function (h) { tags.appendChild(el('span', null, '#' + h)); });
    tags.hidden = copy.tags.length === 0;
  }

  function renderNotices(result, mode) {
    const box = $('result-notices');
    clear(box);
    if (mode === 'own' && result.reviewSuggested) {
      const n = el('div', 'notice');
      n.appendChild(el('p', null, '모든 문항에 같은 답을 선택했어요. 필요하다면 응답을 다시 확인할 수 있어요.'));
      n.appendChild(makeButton('응답 다시 확인하기', 'btn-text btn-link', reviewAnswers));
      box.appendChild(n);
    }
    if (result.allNeutral) {
      box.appendChild(el('div', 'notice', "모든 문항에 '반반이다'를 골라서 구체적인 성향을 판별하기 어려웠어요. 유형 코드는 마지막 추가 선택으로 정해졌어요."));
    }
  }

  function renderAnalysis(result, mode) {
    $('bars-title').textContent = mode === 'own' ? '나의 성향 분석' : '성향 분석';
    const top = result.axes.filter(function (a) { return result.highlightAxes.indexOf(a.axis) !== -1; });
    $('highlight-line').textContent = top.length
      ? '가장 두드러지는 성향: ' + top.map(function (a) { return sideName(a) + ' ' + a.leadingDisplay + '%'; }).join(', ')
      : '75% 이상으로 두드러지는 대표 성향은 없어요. 축마다 기운 정도를 확인해 보세요.';

    const box = $('result-bars');
    clear(box);
    result.axes.forEach(function (a) {
      box.appendChild(axisRow(a, result.highlightAxes.indexOf(a.axis) !== -1));
    });
  }

  function axisRow(a, isTop) {
    const row = el('div', 'bar-row' + (isTop ? ' top' : ''));
    row.setAttribute('data-axis', a.axis);

    const head = el('div', 'bar-head');
    head.appendChild(el('span', 'bar-axis', a.name));
    const badges = el('span', 'badges');
    if (isTop) badges.appendChild(el('span', 'badge badge-top', '대표 성향'));
    badges.appendChild(el('span', 'badge badge-level', a.levelName));
    head.appendChild(badges);
    row.appendChild(head);

    const leftWins = a.D < 0;
    const rightWins = a.D > 0;
    const labels = el('div', 'bar-labels');
    labels.appendChild(el('span', leftWins ? 'win' : null, a.left + ' ' + a.leftName + ' ' + a.leftDisplay + '%'));
    labels.appendChild(el('span', rightWins ? 'win' : null, a.right + ' ' + a.rightName + ' ' + a.rightDisplay + '%'));
    row.appendChild(labels);

    const track = el('div', 'bar-track');
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', a.leftName + ' ' + a.leftDisplay + '%, ' + a.rightName + ' ' + a.rightDisplay + '%, ' + a.levelName);
    const fromRight = a.letter === a.right;
    const fill = el('div', 'bar-fill ' + (fromRight ? 'from-right' : 'from-left') + (a.D === 0 ? ' even' : ''));
    fill.style.width = (fromRight ? a.rightDisplay : a.leftDisplay) + '%';
    track.appendChild(fill);
    track.appendChild(el('div', 'bar-mid'));
    row.appendChild(track);

    const msg = axisMessage(a);
    if (msg) row.appendChild(el('p', 'axis-msg', msg));
    axisNotes(a).forEach(function (n) { row.appendChild(el('p', 'axis-note', n)); });
    return row;
  }

  // 축별 설명: Level 0 → balance, Level 1~4 → 해당 글자·강도 문구. 전 문항 중립이면 행동 설명을 하지 않는다.
  function axisMessage(a) {
    if (a.pattern === 'all_neutral') return null;
    if (a.level === 0) return authored(CONTENT.balance && CONTENT.balance[a.axis]);
    const byLetter = CONTENT.strength && CONTENT.strength[a.letter];
    return authored(byLetter && byLetter[a.level]);
  }

  // 응답 패턴·추가 선택 안내 (명세 9.2, 10.2). 패턴 문구가 작성돼 있으면 그것을 쓴다.
  function axisNotes(a) {
    const notes = [];
    const byAxis = a.pattern && CONTENT.patterns ? CONTENT.patterns[a.axis] : null;
    const written = byAxis ? authored(byAxis[a.pattern]) : null;
    if (written) notes.push(written);
    else if (a.pattern === 'all_neutral') notes.push("이 축의 문항에 모두 '반반이다'를 골라서, 어느 쪽 성향인지 판별하기 어려워요.");
    else if (a.pattern === 'mixed') notes.push('이 축에서는 양쪽 방향의 응답이 함께 나타났어요.');
    else if (a.pattern === 'neutral_heavy') notes.push("이 축은 '반반이다' 응답이 절반 이상이라, 가볍게 참고해 주세요.");
    if (a.tieBreakUsed) {
      // 글자 읽는 소리 끝 받침이 ㄹ이 아닌 받침이면(엠) '으로', 받침 없음·ㄹ받침(엘·알)이면 '로'
      const ro = a.letter === 'M' ? '으로' : '로';
      notes.push(a.leftName + '과 ' + a.rightName + '의 점수가 같아요. 마지막 선택을 반영해 유형 코드에는 ' +
        a.letter + ro + ' 표시했지만, 어느 한쪽 성향이 더 강하다고 해석하지는 않아요.');
    }
    return notes;
  }

  function renderList(section, list, items) {
    clear(list);
    items.filter(authored).forEach(function (text) { list.appendChild(el('li', null, text)); });
    section.hidden = list.children.length === 0;
  }

  function renderStory(code, show, isTypePage) {
    const t = TYPES[code];
    const g = groupOf(code);
    $('type-story').hidden = !show;
    if (!show) return;
    $('story-title').textContent = isTypePage ? '이런 사람이에요' : '이 유형은 이런 사람이에요';

    const desc = $('result-desc');
    clear(desc);
    (t.description || []).filter(authored).forEach(function (p) { desc.appendChild(el('p', null, p)); });

    const charm = authored(t.charm);
    const misunderstood = authored(t.misunderstood);
    $('result-charm').textContent = charm || '';
    $('result-misunderstood').textContent = misunderstood || '';
    $('sec-points').hidden = !(charm || misunderstood);
    $('result-charm').parentNode.hidden = !charm;
    $('result-misunderstood').parentNode.hidden = !misunderstood;

    const quotes = $('result-quotes');
    clear(quotes);
    (t.quotes || []).filter(authored).forEach(function (q) { quotes.appendChild(el('li', null, '“' + q + '”')); });
    quotes.parentNode.hidden = quotes.children.length === 0;

    $('result-factbomb').textContent = authored(t.factBomb) || '';
    $('result-factbomb').parentNode.hidden = !authored(t.factBomb);

    $('group-title').textContent = g + ' · ' + GROUPS[g].name;
    $('group-desc').textContent = GROUPS[g].desc;
  }

  function renderAdjacent(result) {
    const box = $('result-adjacent');
    clear(box);
    result.adjacentTypes.forEach(function (code) {
      let i = 0;
      while (i < 4 && code.charAt(i) === result.typeCode.charAt(i)) i += 1;
      const a = result.axes[i];
      const tile = makeButton('', 'adjacent-tile', function () { go('t=' + code); });
      tile.setAttribute('data-group', groupOf(code));
      tile.appendChild(el('span', 't-emoji', TYPES[code].emoji));
      const textBox = el('span', 'adj-text');
      textBox.appendChild(el('span', 't-code', code));
      textBox.appendChild(el('span', 't-name', typeName(code)));
      textBox.appendChild(el('span', 'adj-why', a.name + '이 경계에 가까워요'));
      tile.appendChild(textBox);
      box.appendChild(tile);
    });
    $('sec-adjacent').hidden = result.adjacentTypes.length === 0;
  }

  function renderActions(container, result, mode) {
    clear(container);
    if (mode === 'own') {
      container.appendChild(makeButton('결과 공유하기', 'btn btn-primary', function () { shareResult(result); }));
      container.appendChild(makeButton('링크 복사', 'btn btn-secondary', function () {
        copyText(location.href, '링크를 복사했어요');
      }));
      container.appendChild(makeButton('다시 검사하기', 'btn btn-secondary btn-wide', function () {
        resetQuiz();
        go('quiz');
      }));
    } else {
      const start = makeButton(mode === 'shared' ? '나도 검사하기' : '검사하러 가기', 'btn btn-primary btn-wide', function () {
        resetQuiz();
        go('quiz');
      });
      start.disabled = dataErrors.length > 0;
      container.appendChild(start);
    }
  }

  /* ───────── 공유 ───────── */

  function shareText(result) {
    const code = result.typeCode;
    const t = TYPES[code];
    const lines = ['나의 사람 유형은 ' + code + ' — ' + typeName(code) + '!'];
    const copy = cardCopy(t, copyModeFor(result));
    if (copy.line) lines.push(copy.line);
    if (copy.tags.length) lines.push(copy.tags.map(function (h) { return '#' + h; }).join(' '));
    return lines.join('\n');
  }

  function shareResult(result) {
    const text = shareText(result);
    const url = location.href;
    const fallback = function () { copyText(text + '\n' + url, '결과 문구와 링크를 복사했어요'); };
    if (navigator.share) {
      navigator.share({ title: document.title, text: text, url: url }).catch(function (e) {
        if (!e || e.name !== 'AbortError') fallback();
      });
    } else {
      fallback();
    }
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
    const params = new URLSearchParams(location.hash.slice(1));

    // 옛 알파벳 주소는 새 주소로 바꿔서 다시 연다 (기록을 남기지 않는 replace).
    // '#…'만 넘기면 <base>가 있는 환경에서 다른 주소로 풀릴 수 있어 현재 주소 전체를 기준으로 만든다.
    const here = location.href.split('#')[0];
    if (params.has('r') && convertLegacyResultLink(params.get('r'))) {
      location.replace(here + '#r=' + convertLegacyResultLink(params.get('r')));
      return;
    }
    if (params.has('t') && convertLegacyCode(params.get('t'))) {
      location.replace(here + '#t=' + convertLegacyCode(params.get('t')));
      return;
    }

    if (params.has('r')) {
      const raw = params.get('r');
      const own = ownResultFor(raw);
      const result = own || decodeResult(raw);
      if (result) {
        renderResult(result, own ? 'own' : 'shared');
        showScreen('result');
        return;
      }
    }

    if (params.has('t')) {
      const code = params.get('t');
      if (CODE_RE.test(code) && TYPES[code]) {
        renderTypePage(code);
        showScreen('result');
        return;
      }
    }

    if (!dataErrors.length && params.has('quiz')) {
      document.title = DEFAULT_TITLE;
      renderQuestion();
      showScreen('quiz');
      return;
    }

    if (!dataErrors.length && params.has('tie')) {
      if (answeredCount() < E.QUESTION_ORDER.length) {
        go('quiz');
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

  if (E) {
    migrateLegacyStorage();
    restoreProgress();
    $('versions').textContent = [E.QUESTIONNAIRE_VERSION, E.SCORING_VERSION, CONTENT.contentVersion].filter(Boolean).join(' · ');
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
  window.addEventListener('hashchange', route);
  if (E) route();
  else { renderStartError(); }

  function renderStartError() {
    $('data-error').textContent = dataErrors.join('\n');
    $('data-error').hidden = false;
    $('btn-start').disabled = true;
    showScreen('start');
  }
})();
