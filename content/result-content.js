/*
 * 결과 개인화 콘텐츠 (명세 13.5절 구조). 계산 엔진은 이 파일에서 "있는 문구만" 골라 쓴다.
 * null 또는 빈 문자열 = 아직 안 쓴 문구 → 화면에 나오지 않는다 (해당 칸이 통째로 숨겨짐).
 *
 * 지금 채워 둔 것 (모두 명세서에 사용자가 직접 쓴 초안 문구를 그대로 옮김):
 *   strength   명세 11.2절 "8가지 성향별 강도 핵심 메시지 (초안)" 32개
 *   resonance  명세 12.2절 "문항과 공감 콘텐츠 매핑 예시" 10개 (Q03 Q05 Q08 Q10 Q14 Q18 Q21 Q26 Q28 Q30)
 * 비워 둔 것 (다음 콘텐츠 단계에서 작성):
 *   balance    축별 50:50(Level 0) 설명 4개
 *   patterns   축별 응답 패턴 설명 20개 (all_neutral / mixed / neutral_heavy / single_direction / general)
 *   pairs      두 성향 조합 24개 × strong/soft. 명세 11.4의 예시 문구는 strong용인지 soft용인지
 *              정해지지 않아서 넣지 않았다 (soft 칸에 strong 문구를 쓰면 안 되는 규칙 때문).
 *   resonance  나머지 22개 문항
 *
 * 키는 성향 알파벳 v1.1 기준: G/L(진중·장난), C/U(보편·독특), M/O(대중취향·마이너취향), R/A(자연·뚝딱).
 *
 * 쓰는 법: 문구를 따옴표 안에 넣으면 끝. 예) 'G/L': '두 모습이 비슷하게 섞여 있어요.'
 * 공감 문구는 그 문항에 4점(대체로 그렇다)·5점(매우 그렇다)으로 답한 사람에게만, 최대 6개·축당 2개까지 나온다.
 * 비슷한 문구가 같이 나오지 않게 하려면 dedupeKey에 같은 이름을 붙인다.
 * 16개 유형별 소개 글(설명·주변에서 듣는 말·한 줄 팩폭 등)은 content/types.js에 있다.
 */
window.PT_RESULT_CONTENT = {
  contentVersion: 'content-draft-2',

  // strength[성향 글자][Level 1~4]
  strength: {
    G: { 1: '장난기도 있지만 기본적으로 담백한 편', 2: '농담보다는 차분한 대화를 조금 더 즐김', 3: '친한 사람 앞에서도 진중한 분위기가 뚜렷함', 4: '담백함과 진중함이 일상적인 말과 행동의 기본값에 가까움' },
    L: { 1: '상황에 따라 장난기가 드러남', 2: '일상 대화에 농담을 비교적 자주 섞음', 3: '사소한 상황도 재미있는 소재로 활용함', 4: '일상적인 말과 행동에 장난기가 강하게 배어 있음' },
    C: { 1: '독특한 면도 있지만 대체로 익숙한 결', 2: '주변 사람들과 생각이나 반응이 비교적 많이 겹침', 3: '일반적인 사람들과 공유하는 사고와 반응의 맥락이 많음', 4: '일상적인 여러 상황에서 주변 사람들과 비슷한 결을 보임' },
    U: { 1: '가끔 남들과 다른 관점이나 반응을 보임', 2: '남들이 예상하지 못한 생각을 종종 함', 3: '사고의 흐름과 반응에서 자신만의 결이 뚜렷함', 4: '일상적인 상황에서도 자신만의 독특한 사고방식과 반응이 강하게 드러남' },
    M: { 1: '마이너한 취향도 있지만 대중적인 취향이 조금 더 많음', 2: '대중문화 및 주변 사람들의 취향과 비교적 많이 겹침', 3: '대중적인 콘텐츠와 문화가 실제 취향에 잘 맞음', 4: '즐기는 문화와 취미 전반에서 대중적인 취향이 강하게 나타남' },
    O: { 1: '일부 분야에서 자기만의 취향이 있음', 2: '잘 알려지지 않은 작품이나 취미를 종종 즐김', 3: '자신만의 문화적 취향과 관심 영역이 뚜렷함', 4: '일상적인 문화 소비와 취미 전반에 독자적인 취향 세계가 드러남' },
    R: { 1: '어색해질 때도 있지만 대체로 자연스러운 편', 2: '자신의 생각과 감정을 비교적 자연스럽게 표현함', 3: '다양한 상황에서 말과 행동의 경직됨이 적음', 4: '타인 앞에서도 평소의 표현 방식을 자연스럽게 유지하는 경향이 강함' },
    A: { 1: '특정 상황에서 가끔 뚝딱거림', 2: '의도한 표현과 실제 행동이 어긋날 때가 종종 있음', 3: '일상적인 상호작용에서 표현의 어색함이 뚜렷하게 나타남', 4: '말투, 표정, 몸짓 등 여러 상황에서 표현의 경직됨을 자주 경험함' }
  },

  // balance[축] — 원점수가 정확히 0(50:50)인 축의 설명
  balance: { 'G/L': null, 'C/U': null, 'M/O': null, 'R/A': null },

  // patterns[축][패턴]
  patterns: {
    'G/L': { all_neutral: null, mixed: null, neutral_heavy: null, single_direction: null, general: null },
    'C/U': { all_neutral: null, mixed: null, neutral_heavy: null, single_direction: null, general: null },
    'M/O': { all_neutral: null, mixed: null, neutral_heavy: null, single_direction: null, general: null },
    'R/A': { all_neutral: null, mixed: null, neutral_heavy: null, single_direction: null, general: null }
  },

  // pairs['왼쪽축글자+오른쪽축글자'] = { strong: 두 축 모두 Level 3~4일 때, soft: 둘 중 약한 쪽이 Level 2일 때 }
  pairs: {
    'G+C': { strong: null, soft: null }, 'G+U': { strong: null, soft: null }, 'L+C': { strong: null, soft: null }, 'L+U': { strong: null, soft: null },
    'G+M': { strong: null, soft: null }, 'G+O': { strong: null, soft: null }, 'L+M': { strong: null, soft: null }, 'L+O': { strong: null, soft: null },
    'G+R': { strong: null, soft: null }, 'G+A': { strong: null, soft: null }, 'L+R': { strong: null, soft: null }, 'L+A': { strong: null, soft: null },
    'C+M': { strong: null, soft: null }, 'C+O': { strong: null, soft: null }, 'U+M': { strong: null, soft: null }, 'U+O': { strong: null, soft: null },
    'C+R': { strong: null, soft: null }, 'C+A': { strong: null, soft: null }, 'U+R': { strong: null, soft: null }, 'U+A': { strong: null, soft: null },
    'M+R': { strong: null, soft: null }, 'M+A': { strong: null, soft: null }, 'O+R': { strong: null, soft: null }, 'O+A': { strong: null, soft: null }
  },

  // resonance[문항 ID] — "이런 순간, 유독 나 같다"
  resonance: {
    Q01: { text: null }, Q02: { text: null },
    Q03: { text: "그냥 '도착했어'라고 하면 될 것을 굳이 웃긴 말투로 보냄." },
    Q04: { text: null },
    Q05: { text: '일이 조금 꼬여도 웃긴 에피소드로 풀어낼 때가 있음.' },
    Q06: { text: null }, Q07: { text: null },
    Q08: { text: '생일 축하 메시지에 굳이 웃긴 멘트를 넣어야 한다는 생각은 별로 안 듦.' },
    Q09: { text: null },
    Q10: { text: '진지하게 한 말인데 주변에서 어떻게 그런 생각을 하냐는 반응이 돌아옴.' },
    Q11: { text: null }, Q12: { text: null }, Q13: { text: null },
    Q14: { text: '다 같이 같은 상황을 이야기하는데 혼자 다른 부분에 관심이 감.' },
    Q15: { text: null }, Q16: { text: null }, Q17: { text: null },
    Q18: { text: '좋아하는 아티스트 이야기를 꺼내면 일단 누군지부터 설명해야 함.' },
    Q19: { text: null }, Q20: { text: null },
    Q21: { text: '사람들이 재미있다고 하는 걸 보면 실제로 나도 재미있는 경우가 많음.' },
    Q22: { text: null }, Q23: { text: null }, Q24: { text: null }, Q25: { text: null },
    Q26: { text: '칭찬을 받아서 기분은 좋은데 표정이랑 말투는 갑자기 고장 남.' },
    Q27: { text: null },
    Q28: { text: '머릿속에 할 말은 있었는데 타이밍을 재다가 이미 다른 주제로 넘어가 있음.' },
    Q29: { text: null },
    Q30: { text: '평소에는 자연스럽다가 사진 찍는 순간 표정과 자세가 어색해짐.' },
    Q31: { text: null }, Q32: { text: null }
  }
};
