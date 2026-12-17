/*
 * social.js — 우리 둘의 결(친구 비교)·친구의 결 맞히기 계산 (personality-social-content-v1.0).
 * 출처: docs/personality_social_content_v1.0/src/social.mjs (참조 모듈). ES module을 일반 <script>로 옮긴 것이고
 * 계산·판정·문구 선택은 원본과 같다 (dev/test-social.html이 원본 모듈과 결과를 비교한다). 기존 계산 엔진(scoring.js)을 대체하지 않는다.
 * 콘텐츠는 site/data/social/*.json(패키지 data/ 복사본)에만 둔다. 아래 MODULE_TEXT 4개는 원본 코드 안에 쓰여 있던 문구 그대로다.
 *
 * 사이트에서 추가한 것 (정적 사이트라 두 사람의 결과가 한 브라우저에 모이지 않기 때문):
 *  - compareProfiles(a, b, catalog, opts)의 opts.headlineEligible: 고유 캐치프레이즈 조건을 아래 사이트 규칙으로 판정한 값.
 *    값을 주지 않으면 원본 규칙 그대로 판정한다.
 *  - sideEligible: 한 사람 쪽 조건. 기존 관계 10쌍(legacyRequiresEach)은 기존 content-v1.1 조건(문항 응답 조건 포함)을
 *    content.js matchesRequirements로 그대로 판정하고, 신규 126쌍은 원본 규칙(요구 축 Level·응답 패턴·실제 검사)을 한 사람씩 나눠 판정한다.
 *    원본 규칙과 다른 곳은 기존 쌍 GUMR|LCMR의 문항 조건(anyQuestionGroups) 하나뿐이다 (원본 social.mjs는 이 조건을 보지 않음).
 *  - linkProfile / profileFromLink / compareWithLink: 비교·맞히기 링크에 담는 요약(유형 코드, 축별 원점수 4개, 판단 근거 부족 축,
 *    고유 캐치프레이즈 자기 쪽 조건을 충족하는 상대 유형 목록)과 그것으로 비교하기. 문항별 응답·응답 패턴은 담지 않는다.
 */
(function (global) {
'use strict';

// 원본 social.mjs 코드 안에 직접 쓰여 있던 문구 (값은 원본 그대로)
const MODULE_TEXT = Object.freeze({
  boundaryDifference: '이 축에는 경계 또는 균형 성향이 포함되어 방향의 차이를 단정하기 어려워요.',
  strengthDifference: '두 사람은 같은 방향이지만 실제 점수의 강도는 다르게 나타났어요.',
  commonDifference: '같은 성향 방향이지만 점수에는 어느 정도 차이가 있어요.',
  predictionNote: '관찰한 행동을 바탕으로 한 예상이며 실제 타인평가 점수는 아닙니다.',
  guessNote: '유형 코드 일치 개수이며 친밀도, 관계 능력, 성격의 객관적 정확성을 의미하지 않습니다.',
  weakTitle: n => n + '/4개 유형 코드 일치'
});

/* ── social.mjs (원본과 같은 계산) ── */
const AXES=['G/L','C/U','M/O','R/A'];
const CODES=AXES.reduce((acc,a)=>acc.flatMap(p=>a.split('/').map(l=>p+l)),['']);
const knownPatterns=new Set(['all_neutral','mixed','neutral_heavy','single_direction','general']);
const levelOf=d=>d===0?0:Math.abs(d)<=3?1:Math.abs(d)<=7?2:Math.abs(d)<=11?3:4;
const assertCode=c=>{if(!CODES.includes(c))throw Error('Invalid type code');return c;};
function normalizeProfile(p){
  if(!p||p.version!=='scoring-v1.1'||p.questionnaireVersion!=='questionnaire-v1.0')throw Error('Incompatible or missing assessment version');
  const code=assertCode(p.typeCode);
  if(!Array.isArray(p.axes)||p.axes.length!==4)throw Error('Four unrounded raw scores required');
  const axes=AXES.map((axis,i)=>{
    const a=p.axes.find(x=>x.axis===axis), [left,right]=axis.split('/');
    if(!a||!Number.isInteger(a.D)||a.D< -16||a.D>16)throw Error('Invalid raw score: '+axis);
    const D=a.D,letter=D===0?code[i]:D>0?right:left,level=levelOf(D);
    if(code[i]!==letter||!axis.split('/').includes(letter)||a.letter!=null&&a.letter!==letter||a.level!==undefined&&a.level!==level)throw Error('Inconsistent type/axis: '+axis);
    const pattern=knownPatterns.has(a.pattern)?a.pattern:null;
    if(pattern==='all_neutral'&&D!==0)throw Error('Inconsistent all-neutral axis');
    return {axis,D,level,letter,pattern,rightPct:50+D*3.125,leftPct:50-D*3.125,measuredDirection:D===0?null:letter};
  });
  return {code,axes,source:p.source??null};
}
const insufficient=a=>a.pattern===null||a.pattern==='all_neutral';
const pairId=(a,b)=>[assertCode(a),assertCode(b)].sort().join('|');
function compareProfiles(profileA,profileB,catalog,opts={}){
  const a=normalizeProfile(profileA),b=normalizeProfile(profileB);
  const comparisons=AXES.map((axis,i)=>{
    const x=a.axes[i],y=b.axes[i],rawGap=Math.abs(x.D-y.D),gapPct=rawGap*3.125;
    let kind=insufficient(x)||insufficient(y)?'insufficient':x.level<=1||y.level<=1?'boundary':x.letter!==y.letter?'opposite':rawGap>=8?'strength':'common';
    const key=(kind==='common'||kind==='opposite'||kind==='strength')?(x.letter===y.letter?x.letter+'+'+y.letter:axis.replace('/','+')):null;
    const minLevel=Math.min(x.level,y.level);
    return {axis,rawGap,gapPct,kind,axisKey:key,minLevel,copy:key?catalog.axisCopy[key]:null,a:x,b:y};
  });
  const eligible=comparisons.filter(c=>c.kind!=='insufficient');
  const similarity=eligible.length===4?100-eligible.reduce((sum,c)=>sum+c.gapPct,0)/4:null;
  const similarityLabel=similarity===null?null:catalog.similarityRule.bands.find(b=>similarity>=b.min)?.label;
  const key=pairId(a.code,b.code),pair=catalog.pairCatalog[key];
  if(!pair)throw Error('Missing pair content: '+key);
  // 사이트 추가: opts.headlineEligible이 있으면 그 값을 쓴다 (사이트 규칙으로 두 사람 쪽을 따로 판정한 결과)
  const headlineEligible=opts.headlineEligible!==undefined?Boolean(opts.headlineEligible):a.source==='questionnaire'&&b.source==='questionnaire'&&pair.requiredAxes.every(axis=>{
    const r=comparisons.find(c=>c.axis===axis);
    return r.minLevel>=pair.minLevel&&!pair.excludePatterns.includes(r.a.pattern)&&!pair.excludePatterns.includes(r.b.pattern)&&r.a.pattern!==null&&r.b.pattern!==null;
  });
  const commonPoints=comparisons.filter(c=>c.kind==='common').sort((x,y)=>y.minLevel-x.minLevel||x.rawGap-y.rawGap||AXES.indexOf(x.axis)-AXES.indexOf(y.axis)).slice(0,2);
  const differencePoints=eligible.filter(c=>c.rawGap>=4).sort((x,y)=>y.rawGap-x.rawGap||AXES.indexOf(x.axis)-AXES.indexOf(y.axis)).slice(0,2);
  // Boundary/strength distinctions must not imply categorical conflict.
  const differenceText=c=>c.kind==='boundary'?MODULE_TEXT.boundaryDifference:c.kind==='strength'?MODULE_TEXT.strengthDifference:c.kind==='common'?MODULE_TEXT.commonDifference:c.copy?.description??null;
  const fallback=similarity===null?catalog.fallbacks.insufficient:comparisons.some(c=>c.kind==='boundary')?catalog.fallbacks.boundary:similarity>=70?catalog.fallbacks.near:catalog.fallbacks.different;
  return {pairId:key,types:[a.code,b.code],similarity,similarityLabel,usableAxes:eligible.length,headline:headlineEligible?pair.headline:fallback,headlineMode:headlineEligible?'characterJoke':'measuredScoreDescription',comparisons,commonPoints:commonPoints.map(c=>({axis:c.axis,text:c.copy.description,caution:c.copy.caution})),differencePoints:differencePoints.map(c=>({axis:c.axis,gapPct:c.gapPct,kind:c.kind,text:differenceText(c),caution:c.copy?.caution??null})),scene:headlineEligible?(comparisons.find(c=>c.kind==='opposite')??commonPoints[0])?.copy?.scene??null:null,similarityNote:catalog.similarityRule.note};
}
function predictFriend(answers,tieChoices={},catalog){
  if(!answers||typeof answers!=='object'||!catalog)throw Error('Missing guess answers or catalog');
  const questions=catalog.questions;
  for(const q of questions)if(!q.options.some(o=>o.id===answers[q.id]))throw Error('Answer each question, including unknown: '+q.id);
  const axes=AXES.map(axis=>{
    const [left,right]=axis.split('/');const votes={[left]:0,[right]:0};let unknown=0;
    for(const q of questions.filter(q=>q.axis===axis)){
      const direction=q.options.find(o=>o.id===answers[q.id]).direction;
      if(direction===null)unknown++;else votes[direction]++;
    }
    const tied=votes[left]===votes[right];
    if(tied&&tieChoices[axis]!==undefined&&!axis.split('/').includes(tieChoices[axis]))throw Error('Invalid extra choice');
    const letter=tied?tieChoices[axis]??null:votes[left]>votes[right]?left:right;
    const known=3-unknown;
    const evidence=tied?(known===0?'no_observation':'tied_observations'):known===1?'one_observation':Math.min(votes[left],votes[right])===0?'consistent_observations':'mixed_observations';
    return {axis,votes,unknown,known,letter,tied,extraChoiceUsed:tied&&letter!==null,evidence};
  });
  const pending=axes.filter(a=>a.letter===null).map(a=>a.axis);
  return {mode:'scenario12',status:pending.length?'pending':'complete',predictedTypeCode:pending.length?null:axes.map(a=>a.letter).join(''),pending,axes,note:MODULE_TEXT.predictionNote};
}
function directPrediction(code){return {mode:'direct',status:'complete',predictedTypeCode:assertCode(code),pending:[],axes:AXES.map((axis,i)=>({axis,letter:code[i],evidence:'direct_guess'}))};}
function evaluateGuess(predictedCode,actual,catalog){
  assertCode(predictedCode);const p=normalizeProfile(actual);
  const axes=p.axes.map((a,i)=>{
    const predicted=predictedCode[i],actualLetter=p.code[i],matched=predicted===actualLetter;
    const interpretation=insufficient(a)?'insufficient':a.level===0?'balanced':a.level===1?(matched?'boundary_match':'boundary_mismatch'):(matched?'match':'mismatch');
    const text=interpretation==='match'?catalog.matchCopy[actualLetter]:interpretation==='mismatch'?catalog.mismatchCopy[predicted+'>'+actualLetter]:catalog.exceptionCopy[interpretation];
    return {axis:a.axis,predicted,actualLetter,matched,interpretation,text,actualLevel:a.level};
  });
  const matchedCount=axes.filter(a=>a.matched).length,weak=axes.some(a=>!['match','mismatch'].includes(a.interpretation));
  return {predictedTypeCode:predictedCode,actualTypeCode:p.code,combinationId:predictedCode+'|'+p.code,matchedCount,exactMatch:matchedCount===4,axes,title:weak?MODULE_TEXT.weakTitle(matchedCount):catalog.scoreLabels[matchedCount].title,headline:weak?catalog.weakResultHeadline:catalog.scoreLabels[matchedCount].headline,note:MODULE_TEXT.guessNote};
}

/* ── 이 사이트에서 추가: 링크로 주고받는 요약과 고유 캐치프레이즈 조건 ── */

const VERSIONS = Object.freeze({ scoring: 'scoring-v1.1', questionnaire: 'questionnaire-v1.0' });
const ACTUAL = 'questionnaire';

// 한 사람 쪽 고유 캐치프레이즈 조건. result = scoreTest 결과(실제 32문항), partner = 상대 유형 코드.
// matchesRequirements = content.js의 기존 조건 판정 함수 (기존 10쌍에만 쓴다).
function sideEligible(result,partner,catalog,matchesRequirements){
  if(!result||result.source!==ACTUAL||!CODES.includes(result.typeCode)||!CODES.includes(partner))return false;
  const pair=catalog.pairCatalog[pairId(result.typeCode,partner)];
  if(!pair)return false;
  if(pair.legacyRequiresEach)return Boolean(pair.legacyRequiresEach[result.typeCode])&&matchesRequirements(result,pair.legacyRequiresEach[result.typeCode]);
  return pair.requiredAxes.every(axis=>{
    const a=result.axes.find(x=>x.axis===axis), pattern=a&&knownPatterns.has(a.pattern)?a.pattern:null;
    return Boolean(a)&&a.level>=pair.minLevel&&pattern!==null&&!pair.excludePatterns.includes(pattern);
  });
}

// 링크에 담는 요약: 유형 코드, 축별 원점수(D), 판단 근거 부족 축(전 문항 중립), 자기 쪽 조건을 충족하는 상대 유형(CODES 순서).
// 실제 32문항 결과에서만 만든다. 문항별 응답·응답 패턴·추가 선택 내용은 담지 않는다.
function linkProfile(result,catalog,matchesRequirements){
  if(!result||result.source!==ACTUAL||!CODES.includes(result.typeCode))return null;
  if(result.version!==VERSIONS.scoring||result.questionnaireVersion!==VERSIONS.questionnaire)return null;
  const p=normalizeProfile(result);
  return {typeCode:p.code,D:p.axes.map(a=>a.D),noEvidence:p.axes.map(insufficient),
    eligibleWith:CODES.filter(x=>sideEligible(result,x,catalog,matchesRequirements))};
}

// 링크 요약 → normalizeProfile에 넣을 수 있는 결과 형태. 판단 근거가 있는 축의 실제 패턴은 링크에 없으므로 'general'로 둔다
// (compareProfiles·evaluateGuess가 패턴을 쓰는 곳은 판단 근거 부족 여부와 캐치프레이즈 조건뿐이고, 조건은 eligibleWith로 받는다).
function profileFromLink(link){
  return {version:VERSIONS.scoring,questionnaireVersion:VERSIONS.questionnaire,source:ACTUAL,typeCode:link.typeCode,
    axes:AXES.map((axis,i)=>({axis,D:link.D[i],pattern:link.noEvidence[i]?'all_neutral':'general'}))};
}

// 링크에 담긴 상대 유형 목록이 이 원점수로 가능한 것인지 (고친 링크 거부용). 응답 패턴·문항 조건은 링크에 없어 확인하지 못한다.
function plausibleEligible(link,partner,catalog){
  const pair=catalog.pairCatalog[pairId(link.typeCode,partner)];
  if(!pair)return false;
  const levels=link.D.map(levelOf);
  if(pair.legacyRequiresEach){
    const req=pair.legacyRequiresEach[link.typeCode];
    if(!req)return false;
    return Object.entries(req.minLevels||{}).every(([letter,min])=>{
      const i=AXES.findIndex(ax=>ax.split('/').includes(letter));
      return link.typeCode[i]===letter&&levels[i]>=min&&levels[i]>0&&!link.noEvidence[i];
    });
  }
  return pair.requiredAxes.every(axis=>{const i=AXES.indexOf(axis);return levels[i]>=pair.minLevel&&!link.noEvidence[i];});
}

// 내 결과(이 브라우저의 실제 32문항 결과) + 친구가 보낸 링크 요약으로 비교 (a = 나, b = 친구). 두 사람 모두 동의해야 한다.
function compareWithLink(own,link,catalog,matchesRequirements,{consentOwn=false,consentFriend=false}={}){
  if(!consentOwn||!consentFriend||!own||own.source!==ACTUAL||!CODES.includes(own.typeCode)||!link)return null;
  const eligible=sideEligible(own,link.typeCode,catalog,matchesRequirements)&&link.eligibleWith.includes(own.typeCode);
  return compareProfiles(own,profileFromLink(link),catalog,{headlineEligible:eligible});
}

global.PTSocial = Object.freeze({
  AXES: Object.freeze(AXES.slice()), CODES: Object.freeze(CODES.slice()), VERSIONS, MODULE_TEXT,
  levelOf, normalizeProfile, pairId, compareProfiles, predictFriend, directPrediction, evaluateGuess,
  sideEligible, linkProfile, profileFromLink, plausibleEligible, compareWithLink
});
})(window);
