/*
 * 검사 문항 32개 (questionnaire-v1.0 — 문항 자체는 바뀌지 않아 콘텐츠 패키지와 같은 버전 표기).
 * 출처: docs/personality_test_development_spec_v1.1.md 3.5절 JSON — 문구·ID·축·방향·가중치를 그대로 옮김.
 * 알파벳 변경(v1.1)으로 축 이름과 agreeDirection 글자만 새 알파벳(G/L, C/U, M/O, R/A)으로 바뀜. 문구·ID·direction(+1/-1)은 같음.
 * 콘텐츠 패키지의 docs/personality_json_v1.1/data/questions.json과 같은 내용이다 (dev/test-scoring.html에서 비교).
 * 계산 엔진·검사 화면·시뮬레이터가 문항을 바로 써야 해서 JSON 대신 window 변수로 둔다. 이 파일이 문항의 단일 원천이다.
 * 화면에 나오는 순서는 js/scoring.js의 QUESTION_ORDER(명세 4장)를 따른다.
 * 문항을 바꾸면 questionnaire 버전도 함께 올려야 한다 (js/scoring.js의 QUESTIONNAIRE_VERSION).
 */
window.PT_QUESTIONS = [
  {"id":"Q01","axis":"G/L","text":"친한 사람과 별것 아닌 일상 이야기를 하다가도 농담이나 장난스러운 말을 먼저 꺼내는 편이다.","agreeDirection":"L","direction":1,"weight":1,"facet":"일상 대화에서 자발적으로 농담을 시작하는 성향"},
  {"id":"Q02","axis":"G/L","text":"친구에게 하루 동안 있었던 일을 이야기할 때, 웃긴 이야기로 풀어내기보다는 있었던 일을 담담하게 전달하는 편이다.","agreeDirection":"G","direction":-1,"weight":1,"facet":"경험을 이야기하는 방식의 진중함"},
  {"id":"Q03","axis":"G/L","text":"친구에게 '어디야?', '나 도착했어' 같은 간단한 메시지를 보낼 때도 웃긴 말투나 장난스러운 표현을 섞는 편이다.","agreeDirection":"L","direction":1,"weight":1,"facet":"메신저와 일상적인 언어 표현의 장난기"},
  {"id":"Q04","axis":"G/L","text":"친한 친구가 기분 나쁘지 않은 장난을 걸어와도, 나도 장난으로 받아치기보다는 담담하게 반응하는 편이다.","agreeDirection":"G","direction":-1,"weight":1,"facet":"타인의 장난에 반응하는 방식"},
  {"id":"Q05","axis":"G/L","text":"친구와 함께 길을 잘못 들거나 주문한 음식이 예상과 다르게 나오는 등 사소한 해프닝이 생기면, 그 상황을 농담거리로 삼는 편이다.","agreeDirection":"L","direction":1,"weight":1,"facet":"평범한 상황을 재미있는 소재로 전환하는 성향"},
  {"id":"Q06","axis":"G/L","text":"친한 사람들과 편하게 시간을 보낼 때도 장난 없이 차분하게 대화하는 시간이 대부분이다.","agreeDirection":"G","direction":-1,"weight":1,"facet":"친밀한 관계에서 드러나는 기본적인 분위기"},
  {"id":"Q07","axis":"G/L","text":"친한 사람과 대화할 때 일부러 웃긴 표정을 짓거나 과장된 말투를 사용하며 장난을 치곤 한다.","agreeDirection":"L","direction":1,"weight":1,"facet":"표정, 몸짓, 말투를 통한 장난스러운 표현"},
  {"id":"Q08","axis":"G/L","text":"친구에게 생일 축하 메시지를 보낼 때, 재미있는 멘트보다는 담백한 축하의 말을 먼저 떠올리는 편이다.","agreeDirection":"G","direction":-1,"weight":1,"facet":"일상적인 감정 표현에 유머를 섞는 성향"},
  {"id":"Q09","axis":"C/U","text":"여럿이 함께 어떤 일을 겪고 나서 각자 기억에 남았던 장면을 이야기하면, 내가 기억에 남았던 부분도 대체로 다른 사람들과 겹치는 편이다.","agreeDirection":"C","direction":-1,"weight":1,"facet":"경험에 대한 인식과 기억의 보편성"},
  {"id":"Q10","axis":"C/U","text":"농담으로 한 말이 아닌데도, 내가 떠올린 생각을 듣고 주변 사람들이 '어떻게 거기서 그런 생각을 해?'라고 반응할 때가 많다.","agreeDirection":"U","direction":1,"weight":1,"facet":"사고의 연결 방식과 관점의 독특함"},
  {"id":"Q11","axis":"C/U","text":"친구들끼리 연락이나 약속 문제를 두고 '나라면 어떻게 했을 것 같다'는 이야기를 나누면, 내 판단도 대체로 다른 사람들과 비슷하다.","agreeDirection":"C","direction":-1,"weight":1,"facet":"일상적인 인간관계에 대한 판단 기준의 보편성"},
  {"id":"Q12","axis":"C/U","text":"물건을 정리하거나 일정을 잡는 등 일상적인 일을 할 때, 나에게는 당연한 방식이 다른 사람들에게는 의외로 받아들여지는 경우가 많다.","agreeDirection":"U","direction":1,"weight":1,"facet":"생활 방식과 행동 기준의 독특함"},
  {"id":"Q13","axis":"C/U","text":"누군가가 겪은 일을 듣고 각자 어떤 기분이 들었을지 이야기할 때, 내가 실제로 느끼는 감정도 대체로 다른 사람들과 비슷하다.","agreeDirection":"C","direction":-1,"weight":1,"facet":"상황에 대한 감정적 반응의 유사성"},
  {"id":"Q14","axis":"C/U","text":"여러 사람이 같은 상황에 대해 이야기할 때, 다른 사람들이 별로 신경 쓰지 않는 부분에 나만 유독 관심이 가는 경우가 많다.","agreeDirection":"U","direction":1,"weight":1,"facet":"관심을 두는 지점의 독특함"},
  {"id":"Q15","axis":"C/U","text":"내가 평소에 당연하게 여기는 생각이나 생활 습관을 이야기하면, 주변에서도 '나도 그래'라는 반응을 듣는 편이다.","agreeDirection":"C","direction":-1,"weight":1,"facet":"일상적인 사고방식과 행동양식의 보편성"},
  {"id":"Q16","axis":"C/U","text":"친구들이 어떤 일에 대해 서로 비슷한 감상을 이야기하고 있을 때, 나의 솔직한 느낌은 그들과 다른 경우가 많다.","agreeDirection":"U","direction":1,"weight":1,"facet":"동일한 상황에 대한 주관적 감상의 독특함"},
  {"id":"Q17","axis":"M/O","text":"내가 평소 즐겨 듣는 음악은 대체로 주변 또래들도 가수나 곡의 이름을 알고 있는 것들이다.","agreeDirection":"M","direction":-1,"weight":1,"facet":"음악 취향의 대중적 인지도"},
  {"id":"Q18","axis":"M/O","text":"내가 좋아하는 작품이나 아티스트의 이름을 이야기하면, 주변 사람들이 처음 들어본다는 반응을 보이는 경우가 많다.","agreeDirection":"O","direction":1,"weight":1,"facet":"선호하는 작품과 아티스트의 희소성"},
  {"id":"Q19","axis":"M/O","text":"내가 여가 시간에 자발적으로 즐기는 취미나 활동은 주변 또래들에게도 비교적 흔한 것들이다.","agreeDirection":"M","direction":-1,"weight":1,"facet":"취미와 여가활동의 대중성"},
  {"id":"Q20","axis":"M/O","text":"내가 시간을 내서 즐기는 취미나 관심사 중에는 일반적인 또래들이 접해 본 적이 거의 없는 분야가 있다.","agreeDirection":"O","direction":1,"weight":1,"facet":"취미와 관심사의 비주류적 특성"},
  {"id":"Q21","axis":"M/O","text":"많은 사람이 재미있다고 하는 영화, 드라마, 음악 등의 화제작을 직접 접해 보면 실제로 내 취향에도 맞는 경우가 많다.","agreeDirection":"M","direction":-1,"weight":1,"facet":"대중적으로 인기 있는 문화와 실제 취향의 일치 정도"},
  {"id":"Q22","axis":"M/O","text":"혼자 즐길 영화, 음악, 영상 등을 고를 때, 널리 알려진 인기작보다 상대적으로 덜 알려진 작품이나 장르를 골라 즐기는 경우가 많다.","agreeDirection":"O","direction":1,"weight":1,"facet":"자발적인 콘텐츠 선택의 비주류 성향"},
  {"id":"Q23","axis":"M/O","text":"내가 개인적으로 예쁘다고 느끼는 옷, 소품, 디자인 등의 스타일은 또래 사이에서도 흔히 볼 수 있는 스타일인 편이다.","agreeDirection":"M","direction":-1,"weight":1,"facet":"패션, 디자인 등 시각적 취향의 대중성"},
  {"id":"Q24","axis":"M/O","text":"평소 즐기는 콘텐츠나 문화 중에는 일반 대중보다는 특정 장르의 팬이나 소규모 취향 커뮤니티 사이에서 주로 알려진 것들이 많다.","agreeDirection":"O","direction":1,"weight":1,"facet":"서브컬처 및 특정 취향 집단의 문화에 대한 선호도"},
  {"id":"Q25","axis":"R/A","text":"다른 사람에게 고맙거나 미안한 마음을 표현할 때, 평소와 크게 다르지 않은 말투로 내 마음을 전달하는 편이다.","agreeDirection":"R","direction":-1,"weight":1,"facet":"감정과 의도를 언어로 표현하는 자연스러움"},
  {"id":"Q26","axis":"R/A","text":"칭찬을 받거나 선물을 받았을 때, 실제로는 기쁜데도 막상 어떤 표정과 말투로 반응해야 할지 몰라 어색해지는 경우가 많다.","agreeDirection":"A","direction":1,"weight":1,"facet":"예상하지 못한 감정 표현 상황에서의 어색함"},
  {"id":"Q27","axis":"R/A","text":"여러 사람이 대화하는 자리에서 내가 이야기를 시작할 때, 말의 타이밍이나 말투가 비교적 자연스럽게 이어지는 편이다.","agreeDirection":"R","direction":-1,"weight":1,"facet":"대화 참여 및 표현의 매끄러움"},
  {"id":"Q28","axis":"R/A","text":"여러 사람이 대화하는 중에 하고 싶은 말이 생겨도, 언제 말을 꺼내야 할지 타이밍을 재다가 결국 그 순간을 놓치는 경우가 많다.","agreeDirection":"A","direction":1,"weight":1,"facet":"상호작용 과정에서의 타이밍과 과도한 자기의식"},
  {"id":"Q29","axis":"R/A","text":"다른 사람과 단둘이 있다가 잠시 대화가 끊겨도, 표정이나 자세가 갑자기 굳지 않고 평소처럼 있을 수 있다.","agreeDirection":"R","direction":-1,"weight":1,"facet":"침묵이 발생했을 때 나타나는 비언어적 경직 여부"},
  {"id":"Q30","axis":"R/A","text":"누군가 나를 사진이나 영상으로 찍기 시작하면, 평소에는 자연스러웠던 표정이나 자세도 갑자기 어색해지는 편이다.","agreeDirection":"A","direction":1,"weight":1,"facet":"타인의 시선을 인식했을 때의 신체적 표현 변화"},
  {"id":"Q31","axis":"R/A","text":"다른 사람 앞에서 말을 잘못하거나 물건을 떨어뜨리는 등 사소한 실수를 해도, 그다음 말이나 행동을 평소처럼 이어가는 편이다.","agreeDirection":"R","direction":-1,"weight":1,"facet":"실수 이후 평소 행동으로 회복하는 자연스러움"},
  {"id":"Q32","axis":"R/A","text":"간단한 부탁이나 거절을 할 때, 무슨 말을 할지는 이미 정해져 있는데도 막상 입 밖으로 꺼내면 말투가 딱딱해지거나 어색해지는 경우가 많다.","agreeDirection":"A","direction":1,"weight":1,"facet":"의도한 표현과 실제 표현 사이의 간극"}
];
