/*
 * content.js — 결과 콘텐츠 선택·조립 (content-v1.1.0). 점수를 바꾸지 않고, 반대 성향을 추론하지 않으며, AI를 쓰지 않는다.
 * 출처: docs/personality_json_v1.1/src/content.mjs (+ migrate.mjs). 파일을 직접 열어도 동작하도록 ES module을
 * 일반 <script>로 옮겼다. 바꾼 것은 import/export → window.PTScoring / window.PTContent 뿐이고, 조건 판정·우선순위·
 * 노출 상한·중복 제거·예외 처리는 원본과 같다 (dev/test-content.html이 패키지 examples/와 결과를 비교한다).
 *
 * 원본에 없는 것 (이 사이트에서 추가): comparisonProfile / compareWithProfile.
 *   정적 사이트라 두 사람의 결과가 한 브라우저에 모이지 않는다. 그래서 친구 비교 링크에는 응답 대신
 *   유형 코드·축별 강도(0~4)·관계 예시 조건 충족 여부만 담고, 받은 쪽 브라우저에서 compareResults와 같은 규칙으로 비교한다.
 *   같은 두 결과라면 compareResults와 결과가 같다 (dev/test-content.html에서 비교).
 *
 * 콘텐츠 원본은 site/data/content/*.json. 여기에는 문구를 두지 않는다 (generic 문구 2개는 원본 코드에 있던 그대로).
 */
(function (global) {
'use strict';
const {selectResonance, scoreTest, simulateScores, AXES, TYPE_NAMES} = global.PTScoring;

const POLE_AXIS=Object.fromEntries(AXES.flatMap(a=>[[a.left,a.axis],[a.right,a.axis]]));
const QUESTION_AXIS=Object.fromEntries(AXES.flatMap(a=>[...a.plus,...a.minus].map(n=>['Q'+String(n).padStart(2,'0'),a.axis])));
const ACTUAL='questionnaire';
const getAxis=(r,key)=>r.axes.find(a=>a.axis===key);
const rawMap=r=>Object.fromEntries(r.axes.flatMap(a=>(a.items??[]).map(i=>[i.id,i.raw])));

// Conditions refer to the *measured* direction, not the selected tie-break letter.
// Every minLevel is positive, so a Level 0 letter never meets a directional gate.
function matchesRequirements(result, requires={}) {
  if(!result?.typeCode) return false;
  if(requires.questionnaireOnly && result.source!==ACTUAL) return false;
  const raw=rawMap(result), relevant=new Set();
  for(const [letter,min] of Object.entries(requires.minLevels??{})) {
    const axis=POLE_AXIS[letter], a=getAxis(result,axis);
    if(!a||a.letter!==letter||a.level<min||a.level===0) return false;
    relevant.add(axis);
  }
  for(const [id,min] of Object.entries(requires.questionRequirements??{})) {
    relevant.add(QUESTION_AXIS[id]);
    if(result.source!==ACTUAL||!Number.isInteger(raw[id])||raw[id]<min) return false;
  }
  for(const group of requires.anyQuestionGroups??[]) {
    const yes=Object.entries(group).filter(([id,min])=>Number.isInteger(raw[id])&&raw[id]>=min);
    if(result.source!==ACTUAL||!yes.length) return false;
    for(const [id] of yes) relevant.add(QUESTION_AXIS[id]);
  }
  if(requires.anyBoundary&&!result.axes.some(a=>a.level<=1)) return false;
  if(requires.anyPattern&&!result.axes.some(a=>a.pattern===requires.anyPattern)) return false;
  if(requires.excludePatterns&&[...relevant].some(a=>requires.excludePatterns.includes(getAxis(result,a)?.pattern))) return false;
  return true;
}
// 원본 content.mjs 코드 안에 직접 쓰여 있던 기본 문구 2개. 공유 링크를 해석할 때도 같은 문구를 쓰려고 상수로 뺐다 (값은 원본 그대로).
const GENERIC_HEADLINES={mixedHeadline:'응답에서 여러 성향의 모습이 함께 나타나는 캐릭터.',preview:'축별 점수로 미리 보는 캐릭터.'};
const ok=(r,e)=>e&&matchesRequirements(r,e.requires);
const display=e=>({id:e.id,text:e.text,displayMode:e.displayMode});
const rankAxes=r=>r.axes.map((a,i)=>({...a,i})).sort((a,b)=>b.abs-a.abs||a.i-b.i);

// Client application passes the imported JSON catalog. Do not fetch data here.
function assembleCatalog({types,hashtags,strengths,patterns,resonance,interactions,relationships,contentRules,characters,manifest}) {
  return {types,hashtags,strength:strengths.strength,balance:strengths.balance,axisExtras:strengths.axisExtras,patterns,resonance,pairs:interactions,relationships,rules:contentRules,characters,manifest};
}
function axisBlocks(result,c) {
  return result.axes.map(a=>{
    const pattern=a.pattern, copyLevel=a.level===0?0:pattern==='neutral_heavy'?Math.min(a.level,1):pattern==='mixed'?Math.min(a.level,2):a.level;
    const text=pattern==='all_neutral'?c.patterns[a.axis].all_neutral:copyLevel===0?c.balance[a.axis]:c.strength[a.letter][String(copyLevel)];
    const patternNote=['mixed','neutral_heavy'].includes(pattern)?c.patterns[a.axis][pattern]:null;
    return {axis:a.axis,name:a.name,left:a.left,right:a.right,leftName:a.leftName,rightName:a.rightName,leftDisplay:a.leftDisplay,rightDisplay:a.rightDisplay,letter:a.letter,level:a.level,levelName:a.levelName,copyLevel,pattern,text,patternNote,tieNote:a.tieBreakUsed?c.rules.tieNote:null};
  });
}
function headline(r,c,t) {
  if(r.allNeutral)return {id:'generic.allNeutral',text:c.rules.allNeutralHeadline,displayMode:'characterCopy'};
  // Strong copy = archetype slogan, not a factual claim about the respondent.
  if(ok(r,t.catchphrase.strong))return display(t.catchphrase.strong);
  // Do not let a mixed/neutral-heavy pattern override a more cautious description.
  const fallback={...t.catchphrase.fallback,requires:{...t.catchphrase.fallback.requires,excludePatterns:['all_neutral','mixed','neutral_heavy']}};
  if(ok(r,fallback))return display(fallback);
  for(const a of rankAxes(r)) {
    const e=c.axisExtras[a.letter]?.headline;
    if(ok(r,e))return display(e);
  }
  if(r.axes.some(a=>a.level>=2))return {id:'generic.mixedHeadline',text:GENERIC_HEADLINES.mixedHeadline,displayMode:'characterCopy'};
  return {id:'generic.neutral',text:c.rules.neutralHeadline,displayMode:'characterCopy'};
}
function tagList(r,c) {
  if(r.allNeutral)return [];
  const candidates=[...(c.hashtags[r.typeCode]??[]),...rankAxes(r).map(a=>c.axisExtras[a.letter]?.tag).filter(Boolean),...c.rules.genericTags];
  const ranked=candidates.map((e,index)=>({e,index,evidence:Number(Boolean(e.requires.questionRequirements||e.requires.anyQuestionGroups)),highlight:Number(Object.keys(e.requires.minLevels??{}).some(l=>r.highlightAxes.includes(POLE_AXIS[l]))),poles:Object.keys(e.requires.minLevels??{}).length}))
    .filter(x=>x.e.displayMode!=='characterFlavor'&&ok(r,x.e))
    .sort((a,b)=>b.evidence-a.evidence||b.highlight-a.highlight||b.poles-a.poles||a.index-b.index);
  const seen=new Set(),out=[];
  for(const {e} of ranked){if(seen.has(e.text))continue;seen.add(e.text);out.push(display(e));if(out.length>=c.rules.limits.detailTags)break;}
  return out;
}
function pairList(r,c) {
  if(r.source!==ACTUAL)return [];
  const out=[];
  for(const p of r.pairInsights??[]) {
    const e=c.pairs[p.key]; if(!e)continue;
    const axs=p.axes.map(a=>getAxis(r,a));
    if(axs.some(a=>a.pattern==='all_neutral'))continue;
    const mode=p.mode==='strong'&&axs.some(a=>['mixed','neutral_heavy'].includes(a.pattern))?'soft':p.mode;
    if(!matchesRequirements(r,e.requires[mode]))continue;
    out.push({id:'pair.'+p.key+'.'+mode,key:p.key,mode,text:e[mode],displayMode:'interpretation'});
    if(out.length>=c.rules.limits.pairs)break;
  }
  return out;
}
function choosePoint(r,c,type,field,axisField) {
  if(r.source!==ACTUAL||r.allNeutral)return [];
  const candidates=[...(type[field]??[]),...rankAxes(r).map(a=>c.axisExtras[a.letter]?.[axisField]).filter(Boolean)];
  return candidates.filter(e=>ok(r,e)).slice(0,1).map(display);
}
function archetype(r,t,c) {
  if(!ok(r,t.baseDescription))return null;
  return {label:c.rules.labels.archetypeExample,displayMode:'archetypeExample',paragraphs:t.baseDescription.paragraphs,
    sceneCandidates:t.sceneCandidates.filter(e=>ok(r,e)).map(display),
    situations:Object.fromEntries(Object.entries(t.situations).filter(([,e])=>ok(r,e)).map(([k,e])=>[k,display(e)])),
    possibleQuotes:t.possibleQuotes.filter(e=>ok(r,e)).map(display),
    flavorTags:(c.hashtags[t.code]??[]).filter(e=>e.displayMode==='characterFlavor'&&ok(r,e)).map(display)};
}
function safeCharacter(char) {
  return {concept:char.concept,alt:char.alt,fallbackEmoji:char.fallbackEmoji,imagePath:char.assetStatus==='ready'&&char.imagePath?char.imagePath:null};
}
// Full result. Consumers should render labels by displayMode, not merge archetype examples into personal facts.
function buildResultContent(result,catalog) {
  const c=catalog;
  if(!result.typeCode)return {status:'pending',pending:result.pending,provisionalCode:result.provisionalCode,axisDisplay:result.axes.map(a=>({axis:a.axis,leftDisplay:a.leftDisplay,rightDisplay:a.rightDisplay})),contentVersion:c.rules.version};
  const t=c.types[result.typeCode]; if(!t)throw Error('콘텐츠가 없는 유형: '+result.typeCode);
  const actual=result.source===ACTUAL;
  const tags=actual?tagList(result,c):[];
  const axes=axisBlocks(result,c);
  const resonance=actual?selectResonance(result,c,c.rules.limits.resonance).map(e=>({id:'resonance.'+e.questionId,questionId:e.questionId,axis:e.axis,text:e.text,rawResponse:e.rawResponse,displayMode:'directEvidence'})):[];
  const notes=[];
  if(!actual)notes.push(c.rules.simulatorNote);
  if(result.allNeutral)notes.push(c.rules.allNeutralNote);
  if(result.reviewSuggested)notes.push(c.rules.reviewNote);
  const head=actual?headline(result,c,t):{id:'generic.preview',text:GENERIC_HEADLINES.preview,displayMode:'characterCopy'};
  return {status:'complete',contentVersion:c.rules.version,scoringVersion:result.version,code:t.code,name:t.name,group:t.group,color:t.color,character:safeCharacter(c.characters[t.code]),source:result.source,
    headline:head,tags,shareTags:tags.slice(0,c.rules.limits.shareTags),axisDisplay:axes,highlightAxes:result.highlightAxes,notes,
    pairs:pairList(result,c),resonance,charmPoints:choosePoint(result,c,t,'charmPoints','charm'),misunderstandingPoints:choosePoint(result,c,t,'misunderstandingPoints','misunderstanding'),
    realityCheck:actual&&ok(result,t.realityCheck)?display(t.realityCheck):null,
    archetypeExamples:actual?archetype(result,t,c):null,
    adjacentTypes:(result.adjacentTypes??[]).slice(0,c.rules.limits.adjacentTypes).map(code=>({code,name:c.types[code].name})),
    allBoundary:result.allBoundary,allNeutral:result.allNeutral,
    labels:c.rules.labels};
}
const scoreAndBuild=(answers,ties,catalog)=>buildResultContent(scoreTest(answers,ties),catalog);
const previewAndBuild=(scores,ties,catalog)=>buildResultContent(simulateScores(scores,ties),catalog);

// Share payload is an allowlist: never include raw answers, response patterns, question IDs, or tie choices.
// Call on explicit user share action; selectedIds/tags control what the user wants included.
function buildSharePayload(view,kind='type',{selectedIds,selectedTags,includeScores=true,consent=false}={}) {
  if(!consent||view.status!=='complete'||view.source!==ACTUAL)return null;
  const base={kind,code:view.code,name:view.name,character:view.character,contentVersion:view.contentVersion};
  if(kind==='type')return {...base,headline:view.headline.text,tags:view.shareTags.filter(t=>!selectedTags||selectedTags.includes(t.id)).map(t=>t.text),axisDisplay:includeScores?view.axisDisplay.map(a=>({axis:a.axis,left:a.left,right:a.right,leftDisplay:a.leftDisplay,rightDisplay:a.rightDisplay})):[]};
  if(kind==='facts')return {...base,resonanceTexts:view.resonance.filter(r=>!selectedIds||selectedIds.includes(r.id)).slice(0,4).map(r=>r.text)};
  return null;
}

// Relationship comparison: no compatibility score, same direction != same hobby.
function compareResults(a,b,c,{consentA=false,consentB=false}={}) {
  if(!consentA||!consentB||!a?.typeCode||!b?.typeCode||a.source!==ACTUAL||b.source!==ACTUAL)return null;
  const def=c.relationships, key=[a.typeCode,b.typeCode].sort().join('|'), pair=def.pairs[key];
  const eligible=pair&&[a,b].every(r=>matchesRequirements(r,pair.requiresEach[r.typeCode]));
  const axisComparisons=a.axes.map((x,i)=>{const y=b.axes[i]; const boundary=x.level<=1||y.level<=1; const mode=boundary?'boundary':x.letter===y.letter?'same':'different';return {axis:x.axis,mode,text:boundary?def.boundaryText:def.axisComparisons[x.axis][mode]};});
  return {codes:[a.typeCode,b.typeCode],names:[TYPE_NAMES[a.typeCode],TYPE_NAMES[b.typeCode]],headline:eligible?pair.catchphrase:def.fallbackHeadline,description:eligible?pair.description??null:null,realityCheck:eligible?pair.realityCheck??null:null,displayMode:eligible?'characterJoke':'interpretation',axisComparisons,note:def.note};
}

/* ── 이 사이트에서 추가: 친구 비교 링크 ── */

// 비교 링크에 담을 요약. 실제 32문항 결과에서만 만든다. 원본 응답·문항 ID·응답 패턴·원점수는 담지 않는다.
// eligibleWith: 관계 예시(relationships.pairs) 중 이 사람이 자기 쪽 조건(requiresEach)을 충족하는 상대 유형 목록.
function comparisonProfile(result,c) {
  if(!result?.typeCode||result.source!==ACTUAL)return null;
  const code=result.typeCode;
  const eligibleWith=Object.entries(c.relationships.pairs)
    .filter(([key,p])=>key.split('|').includes(code)&&matchesRequirements(result,p.requiresEach[code]))
    .map(([key])=>{const [x,y]=key.split('|');return x===code?y:x;})
    .sort();
  return {typeCode:code,levels:result.axes.map(a=>a.level),eligibleWith};
}

// 내 결과(실제 32문항) + 친구가 보낸 요약으로 비교. 규칙은 compareResults와 같다 (a = 나, b = 친구).
function compareWithProfile(own,friend,c,{consentOwn=false,consentFriend=false}={}) {
  if(!consentOwn||!consentFriend||!own?.typeCode||own.source!==ACTUAL||!friend?.typeCode)return null;
  const def=c.relationships, key=[own.typeCode,friend.typeCode].sort().join('|'), pair=def.pairs[key];
  const eligible=Boolean(pair)&&matchesRequirements(own,pair.requiresEach[own.typeCode])&&friend.eligibleWith.includes(own.typeCode);
  const axisComparisons=own.axes.map((x,i)=>{const y={letter:friend.typeCode[i],level:friend.levels[i]}; const boundary=x.level<=1||y.level<=1; const mode=boundary?'boundary':x.letter===y.letter?'same':'different';return {axis:x.axis,mode,text:boundary?def.boundaryText:def.axisComparisons[x.axis][mode]};});
  return {codes:[own.typeCode,friend.typeCode],names:[TYPE_NAMES[own.typeCode],TYPE_NAMES[friend.typeCode]],headline:eligible?pair.catchphrase:def.fallbackHeadline,description:eligible?pair.description??null:null,realityCheck:eligible?pair.realityCheck??null:null,displayMode:eligible?'characterJoke':'interpretation',axisComparisons,note:def.note};
}

/* ── migrate.mjs (원본 그대로): 옛 식별자 변환 ── */
const LETTERS={S:'G',P:'L',C:'C',U:'U',M:'M',N:'O',F:'R',A:'A'};
const AXIS={'S/P':'G/L','C/U':'C/U','M/N':'M/O','F/A':'R/A'};
function migrateTypeCode(code){
  if(/^[GL][CU][MO][RA]$/.test(code))return code;
  if(!/^[SP][CU][MN][FA]$/.test(code))throw Error('Invalid type code');
  return [...code].map(x=>LETTERS[x]).join('');
}
function migrateTieBreakers(ties={}){
  const out={};
  for(const [axis,value] of Object.entries(ties)){
    const key=AXIS[axis]??axis;
    if(!['G/L','C/U','M/O','R/A'].includes(key))throw Error('Invalid tie axis');
    const letter=key.split('/').includes(value)?value:LETTERS[value];
    if(!key.split('/').includes(letter))throw Error('Invalid tie letter');
    if(out[key]!==undefined&&out[key]!==letter)throw Error('Conflicting saved tie choices');
    out[key]=letter;
  }
  return out;
}

// 공유 링크를 해석할 때 buildResultContent와 같은 character 필드를 만들기 위한 조회 (이 사이트에서 추가)
const characterFor=(code,c)=>safeCharacter(c.characters[code]);

global.PTContent = Object.freeze({
  matchesRequirements, assembleCatalog, buildResultContent, scoreAndBuild, previewAndBuild,
  buildSharePayload, compareResults, comparisonProfile, compareWithProfile, migrateTypeCode, migrateTieBreakers,
  characterFor, GENERIC_HEADLINES: Object.freeze({...GENERIC_HEADLINES})
});
})(window);
