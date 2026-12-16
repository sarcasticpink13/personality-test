/*
 * scoring.js — 결정론적 채점 엔진 (scoring-v1.1). 화면·AI·난수에 의존하지 않는다.
 * 출처: docs/personality_test_development_spec_v1.1.md 13.2절 scoring.mjs.
 * 명세 코드는 ES module이지만, 파일을 더블클릭해도 열리도록 일반 <script>로 옮겼다.
 * 바꾼 것은 export → window.PTScoring 공개 방식뿐이고, 계산 로직·함수 이름·반환 형식은 명세와 같다.
 * 검사 화면(index.html), 시뮬레이터(dev/simulator.html), 테스트(dev/test-scoring.html)가 모두 이 파일 하나를 쓴다.
 *
 * v1.1 (2026-12-16): 성향 알파벳만 변경 — S→G, P→L, N→O, F→R (MBTI 글자와 겹치지 않게).
 * 계산은 v1.0과 같다. 같은 응답이면 원점수·%·강도·패턴이 v1.0과 똑같다 (dev/test-scoring.html에서 v1.0 사본과 비교).
 * 콘텐츠 패키지(docs/personality_json_v1.1/src/scoring.mjs)와 로직·버전 표기가 같다. 문항이 바뀌지 않았으므로
 * 문항 버전은 패키지와 같이 questionnaire-v1.0을 유지한다.
 */
(function (global) {
'use strict';

const SCORING_VERSION = 'scoring-v1.1';
const QUESTIONNAIRE_VERSION = 'questionnaire-v1.0';
const AXES = [
  { axis:'G/L', name:'분위기의 무게감', left:'G', right:'L', leftName:'진중형', rightName:'장난형', plus:[1,3,5,7], minus:[2,4,6,8] },
  { axis:'C/U', name:'사람의 결', left:'C', right:'U', leftName:'보편형', rightName:'독특형', plus:[10,12,14,16], minus:[9,11,13,15] },
  { axis:'M/O', name:'취향의 대중성', left:'M', right:'O', leftName:'대중취향형', rightName:'마이너취향형', plus:[18,20,22,24], minus:[17,19,21,23] },
  { axis:'R/A', name:'표현의 자연스러움', left:'R', right:'A', leftName:'자연형', rightName:'뚝딱형', plus:[26,28,30,32], minus:[25,27,29,31] }
];
const TYPE_NAMES = {
  GCMR:'담백한 정석파', GCMA:'정석파 뚝딱이', LCMR:'생활형 분위기 메이커', LCMA:'엇박자 예능캐',
  GCOR:'생활형 취향 덕후', GCOA:'조용한 덕질 뚝딱이', LCOR:'덕질하는 분위기 메이커', LCOA:'머쓱한 덕후 개그캐',
  GUMR:'태연한 마이웨이', GUMA:'다른 주파수의 진지파', LUMR:'예측불허 드립러', LUMA:'돌발 드립 뚝딱이',
  GUOR:'고요한 독립 행성', GUOA:'자기 세계의 뚝딱이', LUOR:'자체 장르 예능캐', LUOA:'엉뚱한 덕후 뚝딱이'
};
const LEVEL_NAMES = ['균형형','경계형','우세형','뚜렷형','강한형'];
function qid(n) { return 'Q' + String(n).padStart(2,'0'); }
const QUESTION_ORDER = [1,13,22,28,19,26,4,12,30,6,17,16,10,24,25,3,21,14,8,32,27,5,9,20,15,31,23,2,7,18,29,11].map(qid);
const ANSWER_OPTIONS = [
  {value:1,label:'전혀 그렇지 않다'}, {value:2,label:'별로 그렇지 않다'},
  {value:3,label:'반반이다'}, {value:4,label:'대체로 그렇다'}, {value:5,label:'매우 그렇다'}
];
const TIE_QUESTIONS = {
  'G/L': {id:'T01', options:[{value:'G',text:'친한 사람과 대화할 때 장난 없이 담백하게 이야기하는 모습이 내 평소 모습에 더 가깝다.'},{value:'L',text:'별것 아닌 대화에도 농담이나 장난을 섞는 모습이 내 평소 모습에 더 가깝다.'}]},
  'C/U': {id:'T02', options:[{value:'C',text:'다른 사람들과 같은 일을 겪으면 대체로 비슷한 포인트에 주목하고 반응하는 편이다.'},{value:'U',text:'다른 사람들과 같은 일을 겪어도 남들과 다른 포인트에 주목하고 반응하는 편이다.'}]},
  'M/O': {id:'T03', options:[{value:'M',text:'내가 즐기는 취미와 콘텐츠는 주변 또래에게도 익숙한 것들이 더 많다.'},{value:'O',text:'내가 즐기는 취미와 콘텐츠는 주변 또래에게 잘 알려지지 않은 것들이 더 많다.'}]},
  'R/A': {id:'T04', options:[{value:'R',text:'사람들 앞에서 하고 싶은 말이나 행동을 할 때 표현이 비교적 자연스럽게 나오는 편이다.'},{value:'A',text:'사람들 앞에서 하고 싶은 말이나 행동을 할 때 표현이 경직되거나 어색해지는 편이다.'}]}
};
const ids = Array.from({length:32},(_,i)=>qid(i+1));
const axisIndex = Object.fromEntries(AXES.map((a,i)=>[a.axis,i]));
const questionAxis = Object.fromEntries(AXES.flatMap(a=>[...a.plus,...a.minus].map(n=>[qid(n),a.axis])));

function strengthLevel(abs) {
  return abs===0?0:abs<=3?1:abs<=7?2:abs<=11?3:4;
}

// Validate all submitted basic responses. Reject missing, non-integer, out-of-range.
function validateAnswers(answers) {
  const raw = ids.map(id=>answers?.[id]);
  const invalid = ids.filter((id,i)=>!Number.isInteger(raw[i]) || raw[i]<1 || raw[i]>5);
  if (invalid.length) throw new Error('32개 문항의 유효한 1~5점 응답이 필요합니다: '+invalid.join(', '));
  return raw;
}

// UI helper: updating a basic answer clears any old tie-break choice in that axis.
function updateAnswer(answers,tieBreakers,id,value) {
  if (!ids.includes(id) || !Number.isInteger(value) || value<1 || value>5) throw new Error('유효하지 않은 기본 응답입니다.');
  const nextTies = {...tieBreakers};
  if (answers?.[id] !== value) delete nextTies[questionAxis[id]];
  return {answers:{...answers,[id]:value},tieBreakers:nextTies};
}

// Shared raw-axis evaluator for both full test and simulator.
function evaluateAxis(a,D,tieBreakers={}) {
  if (!Number.isInteger(D) || D < -16 || D > 16) throw new Error('축별 원점수는 -16~16 정수여야 합니다.');
  const abs = Math.abs(D);
  const level = strengthLevel(abs);
  const tie = tieBreakers[a.axis];
  if (D===0 && tie!==undefined && tie!==a.left && tie!==a.right) throw new Error('유효하지 않은 추가 판정 응답입니다: '+a.axis);
  const letter = D>0?a.right:D<0?a.left:tie??null;
  const rightPct = 50 + D*100/32;
  const leftPct = 100-rightPct;
  const leadingPct = 50 + abs*100/32;
  const leadingDisplay = Math.round(leadingPct);
  const rightDisplay = D===0?50:D>0?leadingDisplay:100-leadingDisplay;
  return {
    axis:a.axis, name:a.name, left:a.left, right:a.right,
    leftName:a.leftName,rightName:a.rightName,
    D,abs,level,levelName:LEVEL_NAMES[level],letter,
    leftPct,rightPct,leadingPct,leftDisplay:100-rightDisplay,rightDisplay,
    leadingDisplay,tieBreakUsed:D===0&&letter!==null
  };
}

// Analyze distribution of adjusted responses; keep direct evidence separately.
function responsePattern(items,a) {
  const leftCount = items.filter(i=>i.score<0).length;
  const rightCount = items.filter(i=>i.score>0).length;
  const neutralCount = 8-leftCount-rightCount;
  const pattern = neutralCount===8?'all_neutral':
    leftCount>=2&&rightCount>=2?'mixed':
    neutralCount>=4?'neutral_heavy':
    leftCount===0||rightCount===0?'single_direction':'general';
  const evidence = Object.fromEntries([a.left,a.right].map(l=>[l,
    items.filter(i=>i.key===l&&i.raw>=4)
      .sort((x,y)=>y.raw-x.raw||x.id.localeCompare(y.id))
      .map(i=>i.id)
  ]));
  return {leftCount,rightCount,neutralCount,pattern,evidence};
}

// All eligible axis-pair candidates, sorted for content selection.
function pairCandidates(axes) {
  const candidates=[];
  for (let i=0;i<axes.length;i++) for(let j=i+1;j<axes.length;j++) {
    const a=axes[i], b=axes[j];
    const minAbs=Math.min(a.abs,b.abs), maxAbs=Math.max(a.abs,b.abs);
    if (!a.letter||!b.letter||minAbs<4) continue;
    const key=a.letter+'+'+b.letter;
    const mode=minAbs>=8?'strong':'soft';
    candidates.push({key,mode,axes:[a.axis,b.axis],minAbs,maxAbs,pairStrengthPct:50+minAbs*3.125,contentKey:`pairs.${key}.${mode}`,i,j});
  }
  return candidates.sort((a,b)=>b.minAbs-a.minAbs||b.maxAbs-a.maxAbs||a.i-b.i||a.j-b.j);
}

// Final type, highlights, adjacent types and pair candidates use the same rules
// regardless of whether their scores came from the 32 answers or the simulator.
function buildProfile(axes) {
  const provisionalCode=axes.map(a=>a.letter??'X').join('');
  const pending=axes.filter(a=>a.letter===null).map(a=>a.axis);
  const typeCode=pending.length?null:provisionalCode;
  const maxAbs=Math.max(...axes.map(a=>a.abs));
  const highlightAxes=maxAbs>=8?axes.filter(a=>a.abs===maxAbs).map(a=>a.axis):[];
  const adjacentTypes=typeCode?axes.map((a,i)=>({...a,i}))
    .filter(a=>a.level<=1)
    .sort((a,b)=>a.abs-b.abs||a.i-b.i).slice(0,2)
    .map(a=>typeCode.slice(0,a.i)+(a.letter===a.left?a.right:a.left)+typeCode.slice(a.i+1)):[];
  const pairInsights=typeCode?pairCandidates(axes):[];
  return {version:SCORING_VERSION,questionnaireVersion:QUESTIONNAIRE_VERSION,
    typeCode,typeName:typeCode?TYPE_NAMES[typeCode]:null,provisionalCode,pending,axes,
    highlightAxes,adjacentTypes,pairInsights,
    allBoundary:axes.every(a=>a.level<=1)
  };
}

// Core public scoring function.
function scoreTest(answers,tieBreakers={}) {
  const raw=validateAnswers(answers);
  const axes=AXES.map(a=>{
    const items=[...a.plus.map(n=>({id:qid(n),key:a.right,d:1,weight:1})),
                 ...a.minus.map(n=>({id:qid(n),key:a.left,d:-1,weight:1}))]
      .sort((a,b)=>a.id.localeCompare(b.id))
      .map(i=>({...i,raw:answers[i.id],score:(answers[i.id]-3)*i.d*i.weight}));
    const D=items.reduce((sum,i)=>sum+i.score,0);
    return {...evaluateAxis(a,D,tieBreakers),...responsePattern(items,a),items};
  });
  const profile=buildProfile(axes);
  const resonanceCandidates=axes.flatMap(a=>a.items.filter(i=>i.raw>=4).map(i=>({
    questionId:i.id,rawResponse:i.raw,agreeDirection:i.key,axis:a.axis,
    highlight:profile.highlightAxes.includes(a.axis),matchesType:a.letter===i.key,
    contentKey:`resonance.${i.id}`
  }))).sort((a,b)=>b.rawResponse-a.rawResponse||Number(b.highlight)-Number(a.highlight)||Number(b.matchesType)-Number(a.matchesType)||a.questionId.localeCompare(b.questionId));
  return {...profile,source:'questionnaire',resonanceCandidates,
    reviewSuggested:new Set(raw).size===1,
    allNeutral:axes.every(a=>a.pattern==='all_neutral')};
}

// Raw score simulator cannot infer item-level behavior or response quality.
function simulateScores(ds,tieBreakers={}) {
  if (!Array.isArray(ds)||ds.length!==4) throw new Error('4개 축별 원점수가 필요합니다.');
  const axes=AXES.map((a,i)=>({...evaluateAxis(a,ds[i],tieBreakers),
    pattern:null,leftCount:null,rightCount:null,neutralCount:null,evidence:null,items:null}));
  return {...buildProfile(axes),source:'simulator',resonanceCandidates:[],reviewSuggested:null,allNeutral:null};
}

// Content-selection layer. Only render authored, available content.
// catalog.resonance[Qxx] = {text: '...', dedupeKey?: '...'}
function selectResonance(result,catalog={},limit=6) {
  if (!result.typeCode) return [];
  const selected=[],counts={},used=new Set();
  for (const c of result.resonanceCandidates) {
    if(selected.length>=Math.min(6,Math.max(0,limit))) break;
    const entry=catalog.resonance?.[c.questionId];
    if(!entry||typeof entry.text!=='string'||!entry.text.trim()||(counts[c.axis]??0)>=2) continue;
    const key=entry.dedupeKey||entry.text.trim();
    if(used.has(key)) continue;
    used.add(key); counts[c.axis]=(counts[c.axis]??0)+1;
    selected.push({...c,text:entry.text});
  }
  return selected;
}

// catalog.pairs['L+U'] = {strong:'...', soft:'...'}
function selectPairContent(result,catalog={}) {
  if(!result.typeCode) return [];
  return result.pairInsights.flatMap(p=>{
    const text=catalog.pairs?.[p.key]?.[p.mode];
    return typeof text==='string'&&text.trim()?[{...p,text}]:[];
  }).slice(0,2);
}

// Stable lookup keys for the subsequent content-design phase.
// Consumers must honor pattern flags and not treat the type name as a full description.
function contentPlan(result,catalog={}) {
  if(!result.typeCode) return null;
  return {
    typeKey:`types.${result.typeCode}`,
    allBoundary:result.allBoundary,
    allNeutral:result.allNeutral,
    highlightAxes:result.highlightAxes,
    axisContent:result.axes.map(a=>({axis:a.axis,
      strengthKey:a.level===0?`balance.${a.axis}`:`strength.${a.letter}.${a.level}`,
      patternKey:a.pattern?`patterns.${a.axis}.${a.pattern}`:null,
      tieBreakUsed:a.tieBreakUsed,
      soften:a.level<=1||a.pattern==='all_neutral'||a.pattern==='neutral_heavy',
      suppressBehaviorClaims:a.pattern==='all_neutral'
    })),
    pairContent:selectPairContent(result,catalog),
    resonance:selectResonance(result,catalog),
    adjacentTypes:result.adjacentTypes.map(code=>({code,name:TYPE_NAMES[code]}))
  };
}

global.PTScoring = Object.freeze({
  SCORING_VERSION, QUESTIONNAIRE_VERSION, AXES, TYPE_NAMES, LEVEL_NAMES, QUESTION_ORDER,
  ANSWER_OPTIONS, TIE_QUESTIONS, qid, strengthLevel, validateAnswers, updateAnswer,
  scoreTest, simulateScores, selectResonance, selectPairContent, contentPlan
});
})(window);
