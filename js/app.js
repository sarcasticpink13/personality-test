/*
 * 사람 유형 검사 — 화면 흐름과 결과 계산.
 * 데이터는 data/types.js(축·유형)와 data/questions.js(문항·척도)에서 읽는다.
 *
 * 주소(#) 규칙
 *   (없음)               시작 화면
 *   #quiz                문항 화면
 *   #r=PCNA-78-24-89-67  결과 화면. 숫자 4개는 축별 오른쪽 성향(P, U, N, A)의 %
 *   #t=SUNF              유형 상세 화면 (성향 막대 없음)
 */
(function () {
  'use strict';

  var AXES = window.PT_AXES || [];
  var TYPES = window.PT_TYPES || {};
  var GROUPS = window.PT_GROUPS || {};
  var SET = window.PT_QUESTION_SET || { scale: [], questions: [] };

  var CONFIG = {
    tieBreak: 'left',       // 축 합계가 정확히 0일 때: 'left'(S·C·M·F) 또는 'right'(P·U·N·A). 임시 규칙
    advanceDelay: 220,      // 답을 고른 뒤 다음 문항으로 넘어가기까지 (ms)
    secondsPerQuestion: 8   // 시작 화면의 예상 소요 시간 계산용
  };

  // 16유형 그리드 배치 (기획안 4장 표): 행 = 유형군, 열 = 진중/자연, 진중/뚝딱, 장난/자연, 장난/뚝딱
  var GROUP_ORDER = ['CM', 'CN', 'UM', 'UN'];
  var COLUMN_ORDER = [['S', 'F'], ['S', 'A'], ['P', 'F'], ['P', 'A']];
  var CODE_RE = /^[SP][CU][MN][FA]$/;

  /* ───────── 계산 (화면과 무관한 순수 함수) ───────── */

  function scaleRange(scale) {
    var values = scale.map(function (s) { return s.value; });
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    return { mid: (min + max) / 2, span: (max - min) / 2 };
  }

  // answers[i]는 questions[i]에 대한 척도 value (답하지 않았으면 null)
  function computeResult(questions, answers, scale) {
    var range = scaleRange(scale);
    var axes = AXES.map(function (axis) {
      var sum = 0;
      var possible = 0;
      questions.forEach(function (q, i) {
        if (q.axis !== axis.id) return;
        var v = answers[i];
        if (typeof v !== 'number') return;
        var w = typeof q.weight === 'number' ? q.weight : 1;
        var toward = q.pole === axis.right.letter ? 1 : -1;
        sum += (v - range.mid) * toward * w;
        possible += range.span * w;
      });
      sum = Math.round(sum * 1e6) / 1e6; // 소수 가중치의 부동소수점 오차 제거

      var rightPct = possible > 0 ? Math.round((sum + possible) / (2 * possible) * 100) : 50;
      // 반올림 때문에 판정 글자와 % 방향이 어긋나지 않게 보정 (예: 50.4% → 51%)
      if (sum > 0 && rightPct <= 50) rightPct = 51;
      if (sum < 0 && rightPct >= 50) rightPct = 49;

      var letter;
      if (sum > 0) letter = axis.right.letter;
      else if (sum < 0) letter = axis.left.letter;
      else letter = CONFIG.tieBreak === 'right' ? axis.right.letter : axis.left.letter;

      return { id: axis.id, letter: letter, rightPct: rightPct, leftPct: 100 - rightPct };
    });
    return { code: axes.map(function (a) { return a.letter; }).join(''), axes: axes };
  }

  // 문항 파일 점검. 문제가 있으면 사람이 읽을 수 있는 메시지 배열을 돌려준다.
  function validateQuestionSet(set) {
    var errors = [];
    var scale = set && set.scale;
    var questions = set && set.questions;

    if (!Array.isArray(scale) || scale.length < 2) {
      errors.push('응답 척도(scale)는 2개 이상이어야 해요.');
    } else {
      var seen = {};
      scale.forEach(function (s, i) {
        if (!s || typeof s.value !== 'number' || !s.label) {
          errors.push('척도 ' + (i + 1) + '번: value(숫자)와 label(글자)이 필요해요.');
        } else if (seen[s.value]) {
          errors.push('척도 ' + (i + 1) + '번: value ' + s.value + '이(가) 중복돼요.');
        } else {
          seen[s.value] = true;
        }
      });
    }

    if (!Array.isArray(questions) || questions.length === 0) {
      errors.push('문항(questions)이 하나도 없어요.');
      return errors;
    }

    var axisById = {};
    AXES.forEach(function (a) { axisById[a.id] = a; });
    var counts = {};

    questions.forEach(function (q, i) {
      var n = (i + 1) + '번 문항';
      if (!q || typeof q !== 'object') { errors.push(n + ': 형식이 잘못됐어요.'); return; }
      if (typeof q.text !== 'string' || !q.text.trim()) errors.push(n + ': text가 비어 있어요.');
      var axis = axisById[q.axis];
      if (!axis) { errors.push(n + ": axis는 'SP', 'CU', 'MN', 'FA' 중 하나여야 해요."); return; }
      if (q.pole !== axis.left.letter && q.pole !== axis.right.letter) {
        errors.push(n + ": " + q.axis + " 축의 pole은 '" + axis.left.letter + "' 또는 '" + axis.right.letter + "'여야 해요.");
      }
      if (q.weight !== undefined && !(typeof q.weight === 'number' && q.weight > 0)) {
        errors.push(n + ': weight는 0보다 큰 숫자여야 해요.');
      }
      counts[q.axis] = (counts[q.axis] || 0) + 1;
    });

    AXES.forEach(function (a) {
      if (!counts[a.id]) errors.push(a.id + ' 축(' + a.name + ') 문항이 하나도 없어요.');
    });
    return errors;
  }

  function encodeResult(result) {
    return [result.code].concat(result.axes.map(function (a) { return a.rightPct; })).join('-');
  }

  // 주소의 결과 값을 검증해서 읽는다. 형식이 틀리면 null.
  // %가 유형 글자와 맞지 않으면(손으로 고친 링크 등) 막대 없이 유형만 보여준다.
  function decodeResult(str) {
    var m = /^([SP][CU][MN][FA])-(\d{1,3})-(\d{1,3})-(\d{1,3})-(\d{1,3})$/.exec(str || '');
    if (!m || !TYPES[m[1]]) return null;
    var code = m[1];
    var pcts = m.slice(2, 6).map(Number);
    var consistent = pcts.every(function (p, i) {
      if (p > 100) return false;
      return code[i] === AXES[i].right.letter ? p >= 50 : p <= 50;
    });
    return { code: code, rightPcts: consistent ? pcts : null };
  }

  window.PT = {
    CONFIG: CONFIG,
    computeResult: computeResult,
    validateQuestionSet: validateQuestionSet,
    encodeResult: encodeResult,
    decodeResult: decodeResult
  };

  if (!document.getElementById('app')) return;

  /* ───────── 화면 ───────── */

  var questions = SET.questions || [];
  var scale = SET.scale || [];
  var dataErrors = validateQuestionSet(SET);
  var DEFAULT_TITLE = document.title;
  var OWN_KEY = 'pt-own-result';
  var state = { index: 0, answers: [], timer: null };
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function groupOf(code) { return code.charAt(1) + code.charAt(2); }

  function traitsOf(code) {
    return AXES.map(function (a, i) {
      return code.charAt(i) === a.left.letter ? a.left.label : a.right.label;
    }).join(' / ');
  }

  function showScreen(name) {
    ['start', 'quiz', 'result'].forEach(function (n) { $('screen-' + n).hidden = n !== name; });
    window.scrollTo(0, 0);
  }

  function go(hash) {
    if (location.hash.slice(1) === hash) route();
    else location.hash = hash;
  }

  function toast(message) {
    var t = $('toast');
    t.textContent = message;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  function makeButton(label, className, onClick) {
    var b = el('button', className, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  /* 시작 화면 */

  function renderStart() {
    var chips = $('axis-chips');
    clear(chips);
    AXES.forEach(function (a) {
      var li = el('li');
      li.appendChild(el('span', 'axis-name', a.name));
      li.appendChild(el('span', 'axis-poles', a.left.label + ' ↔ ' + a.right.label));
      chips.appendChild(li);
    });

    if (dataErrors.length) {
      $('data-error').textContent = '문항 파일(data/questions.js)을 확인해 주세요.\n' + dataErrors.join('\n');
      $('data-error').hidden = false;
      $('btn-start').disabled = true;
    }
    $('draft-notice').hidden = !SET.draft;

    var minutes = Math.max(1, Math.round(questions.length * CONFIG.secondsPerQuestion / 60));
    $('start-meta').textContent = '총 ' + questions.length + '문항 · 약 ' + minutes + '분';

    renderTypeGrid($('start-type-grid'), null);
  }

  function renderTypeGrid(container, currentCode) {
    clear(container);
    GROUP_ORDER.forEach(function (g) {
      var wrap = el('div', 'type-group');
      wrap.setAttribute('data-group', g);
      wrap.appendChild(el('p', 'type-group-label', g + ' · ' + GROUPS[g].name));
      var grid = el('div', 'type-grid');
      COLUMN_ORDER.forEach(function (col) {
        var code = col[0] + g + col[1];
        var t = TYPES[code];
        var tile = makeButton('', 'type-tile' + (code === currentCode ? ' current' : ''), function () { go('t=' + code); });
        tile.setAttribute('aria-label', code + ' ' + t.name);
        tile.appendChild(el('span', 't-emoji', t.emoji));
        tile.appendChild(el('span', 't-code', code));
        tile.appendChild(el('span', 't-name', t.name));
        grid.appendChild(tile);
      });
      wrap.appendChild(grid);
      container.appendChild(wrap);
    });
  }

  /* 문항 화면 */

  function resetQuiz() {
    clearTimeout(state.timer);
    state.timer = null;
    state.index = 0;
    state.answers = questions.map(function () { return null; });
  }

  function renderQuestion() {
    var q = questions[state.index];
    $('quiz-count').textContent = (state.index + 1) + ' / ' + questions.length;
    $('progress-fill').style.width = (state.index / questions.length * 100) + '%';
    $('question-text').textContent = q.text;
    $('btn-prev').disabled = state.index === 0;

    var box = $('options');
    clear(box);
    scale.forEach(function (s, i) {
      var b = makeButton('', 'option', function () { answer(s.value); });
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', state.answers[state.index] === s.value ? 'true' : 'false');
      b.appendChild(el('span', 'num', String(i + 1)));
      b.appendChild(el('span', null, s.label));
      box.appendChild(b);
    });
  }

  function answer(value) {
    if (state.timer) return; // 넘어가는 중 연타 방지
    state.answers[state.index] = value;
    Array.prototype.forEach.call($('options').children, function (b, i) {
      b.setAttribute('aria-checked', scale[i].value === value ? 'true' : 'false');
    });
    state.timer = setTimeout(function () {
      state.timer = null;
      if (state.index < questions.length - 1) {
        state.index += 1;
        renderQuestion();
      } else {
        finishQuiz();
      }
    }, CONFIG.advanceDelay);
  }

  function prevQuestion() {
    clearTimeout(state.timer);
    state.timer = null;
    if (state.index > 0) {
      state.index -= 1;
      renderQuestion();
    }
  }

  function finishQuiz() {
    $('progress-fill').style.width = '100%';
    var encoded = encodeResult(computeResult(questions, state.answers, scale));
    try { sessionStorage.setItem(OWN_KEY, encoded); } catch (e) { /* 저장 불가 환경이면 무시 */ }
    go('r=' + encoded);
  }

  function onKeyDown(e) {
    if ($('screen-quiz').hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= scale.length && n <= 9) {
      e.preventDefault();
      answer(scale[n - 1].value);
    } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
      e.preventDefault();
      prevQuestion();
    }
  }

  /* 결과 · 유형 상세 화면 */

  // mode: 'own'(방금 검사한 내 결과) | 'shared'(공유받은 링크) | 'type'(유형 둘러보기)
  function renderResult(code, rightPcts, mode) {
    var t = TYPES[code];
    var g = groupOf(code);
    $('screen-result').setAttribute('data-group', g);
    document.title = code + ' ' + t.name + ' — 사람 유형 검사';

    $('result-eyebrow').textContent =
      mode === 'own' ? '당신의 사람 유형은?' : mode === 'shared' ? '공유받은 사람 유형' : '16가지 사람 유형';
    $('result-emoji').textContent = t.emoji;
    $('result-code').textContent = code;
    $('result-name').textContent = t.name;
    $('result-traits').textContent = traitsOf(code);
    $('result-catch').textContent = '“' + (t.catchphrase || t.tagline) + '”';

    var tags = $('result-hashtags');
    clear(tags);
    (t.hashtags || []).forEach(function (h) { tags.appendChild(el('span', null, '#' + h)); });
    tags.hidden = !(t.hashtags && t.hashtags.length);

    $('sec-bars').hidden = !rightPcts;
    if (rightPcts) {
      $('sec-bars').querySelector('.section-title').textContent = mode === 'own' ? '나의 성향 분석' : '성향 분석';
      renderBars($('result-bars'), code, rightPcts);
    }

    var desc = $('result-desc');
    clear(desc);
    t.description.forEach(function (p) { desc.appendChild(el('p', null, p)); });

    var moments = $('result-moments');
    clear(moments);
    (t.moments || []).forEach(function (m) { moments.appendChild(el('li', null, m)); });
    $('sec-moments').hidden = !(t.moments && t.moments.length);

    $('result-charm').textContent = t.charm || '';
    $('result-misunderstood').textContent = t.misunderstood || '';
    $('sec-points').hidden = !(t.charm || t.misunderstood);

    var quotes = $('result-quotes');
    clear(quotes);
    t.quotes.forEach(function (q) { quotes.appendChild(el('li', null, '“' + q + '”')); });

    $('result-factbomb').textContent = t.factBomb;
    $('group-title').textContent = g + ' · ' + GROUPS[g].name;
    $('group-desc').textContent = GROUPS[g].desc;

    renderActions($('result-actions'), code, mode);
    renderActions($('result-actions-bottom'), code, mode);
    renderTypeGrid($('result-type-grid'), code);
  }

  function renderBars(container, code, rightPcts) {
    clear(container);
    AXES.forEach(function (a, i) {
      var right = rightPcts[i];
      var left = 100 - right;
      var rightWins = code.charAt(i) === a.right.letter;

      var row = el('div', 'bar-row');
      row.appendChild(el('div', 'bar-axis', a.name));

      var labels = el('div', 'bar-labels');
      labels.appendChild(el('span', rightWins ? null : 'win', a.left.letter + ' ' + a.left.label + ' ' + left + '%'));
      labels.appendChild(el('span', rightWins ? 'win' : null, a.right.letter + ' ' + a.right.label + ' ' + right + '%'));
      row.appendChild(labels);

      var track = el('div', 'bar-track');
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', a.left.label + ' ' + left + '%, ' + a.right.label + ' ' + right + '%');
      var fill = el('div', 'bar-fill ' + (rightWins ? 'from-right' : 'from-left'));
      fill.style.width = (rightWins ? right : left) + '%';
      track.appendChild(fill);
      track.appendChild(el('div', 'bar-mid'));
      row.appendChild(track);

      container.appendChild(row);
    });
  }

  function renderActions(container, code, mode) {
    clear(container);
    if (mode === 'own') {
      container.appendChild(makeButton('결과 공유하기', 'btn btn-primary', function () { shareResult(code); }));
      container.appendChild(makeButton('링크 복사', 'btn btn-secondary', function () {
        copyText(location.href, '링크를 복사했어요');
      }));
      container.appendChild(makeButton('다시 검사하기', 'btn btn-secondary btn-wide', function () {
        resetQuiz();
        go('quiz');
      }));
    } else {
      var start = makeButton(mode === 'shared' ? '나도 검사하기' : '검사하러 가기', 'btn btn-primary btn-wide', function () {
        resetQuiz();
        go('quiz');
      });
      start.disabled = dataErrors.length > 0;
      container.appendChild(start);
    }
  }

  /* 공유 */

  function shareText(code) {
    var t = TYPES[code];
    var lines = ['나의 사람 유형은 ' + code + ' — ' + t.name + '!', t.catchphrase || t.tagline];
    if (t.hashtags && t.hashtags.length) {
      lines.push(t.hashtags.map(function (h) { return '#' + h; }).join(' '));
    }
    return lines.join('\n');
  }

  function shareResult(code) {
    var text = shareText(code);
    var url = location.href;
    var fallback = function () { copyText(text + '\n' + url, '결과 문구와 링크를 복사했어요'); };
    if (navigator.share) {
      navigator.share({ title: document.title, text: text, url: url }).catch(function (e) {
        if (!e || e.name !== 'AbortError') fallback();
      });
    } else {
      fallback();
    }
  }

  function copyText(str, okMessage) {
    var done = function (ok) {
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
    var ta = document.createElement('textarea');
    ta.value = str;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  /* 라우팅 */

  function route() {
    var params = new URLSearchParams(location.hash.slice(1));

    if (params.has('r')) {
      var raw = params.get('r');
      var r = decodeResult(raw);
      if (r) {
        var own = false;
        try { own = sessionStorage.getItem(OWN_KEY) === raw; } catch (e) { own = false; }
        renderResult(r.code, r.rightPcts, own ? 'own' : 'shared');
        showScreen('result');
        return;
      }
    }

    if (params.has('t')) {
      var code = params.get('t');
      if (CODE_RE.test(code) && TYPES[code]) {
        renderResult(code, null, 'type');
        showScreen('result');
        return;
      }
    }

    if (params.has('quiz') && !dataErrors.length) {
      if (state.answers.length !== questions.length) resetQuiz();
      document.title = DEFAULT_TITLE;
      renderQuestion();
      showScreen('quiz');
      return;
    }

    document.title = DEFAULT_TITLE;
    showScreen('start');
  }

  renderStart();
  $('btn-start').addEventListener('click', function () { resetQuiz(); go('quiz'); });
  $('btn-prev').addEventListener('click', prevQuestion);
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('hashchange', route);
  route();
})();
