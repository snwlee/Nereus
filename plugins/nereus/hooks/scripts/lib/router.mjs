// 스킬 라우터. 프롬프트를 정규식으로만 보고 "이 요청은 어느 Nereus 스킬 대상인가"를 지목한다.
// 존재 이유: v0.5.1 에서 스킬 description 을 토큰 절약하려고 압축한 뒤, 모델이 알아서 스킬을
// 떠올리는 빈도가 떨어졌다. 상시 토큰을 다시 늘리는 대신 프롬프트마다 필요한 한 줄만 주입한다.
// LLM 호출 없음. 순수 함수.

// ignore: 그 라우트를 판정하기 전에 지울 표현. 낱말은 같지만 뜻이 다른 말("예외 없이", "영상 요약")을 뺀다.
// keep: 이 표현이 있으면 지우지 않는다("영상 분석해서 비슷하게 만들어줘" 는 제작 요청이다).
// 지운 뒤에도 다른 신호가 남으면 그대로 발화한다.
// 프로세스 스킬(debug·intake)을 앞에 둔다 — 접근법을 먼저 정하고 구현 스킬이 그 뒤를 따른다.
export const ROUTES = Object.freeze([
  { skill: "nereus:debug", why: "버그·실패·예상과 다른 동작", ignore: /(예외|에러|오류|실패|버그)\s?없(이|는|도록|게)|(에러|오류|예외)\s?(메시지|화면|페이지)\s?(의|를|을)?\s?(문구|디자인|스타일|색|번역|바꿔|수정)/gi, re: /(버그|에러|오류|예외|실패|깨(졌|진|져)|터(졌|져)|크래시|스택\s?트레이스|디버그|디버깅|재현|안\s?(되|돼|됨|먹)|왜\s?(이러|안|그)|이상해|먹통|무한\s?루프|타임아웃|bug|crash|stack\s?trace|traceback|regression|flaky)/i },
  { skill: "nereus:intake", why: "새 기능·새 프로젝트 시작", re: /(개발해|구축해|처음부터|from\s?scratch|프로젝트\s?(시작|셋업)|착수|(새|신규)\s?(기능|프로젝트|서비스|앱|화면|시스템)|(기능|프로젝트|서비스|앱|시스템)\s?(을|를)?\s?(만들|추가해)|(새|신규)\s?\S{0,6}\s?만들)/i },
  // 설계 문서 리뷰는 review(코드 diff)보다 앞이어야 한다. "디자인 리뷰"는 design 이 가진다 — 여기는 문서 단어가 붙을 때만.
  { skill: "nereus:goldfish", why: "설계 문서·스펙을 새 맥락 서브에이전트로 리뷰 (EGM)", re: /((설계|스펙|명세|제안서|기획서|디자인\s?문서|proposal)\s?(문서|서)?\s?(을|를|좀)?\s?(리뷰|검토|비평)|goldfish|골드피시|\begm\b|elephant.?goldfish|design\s?doc(ument)?s?\s?review)/i },
  // "드리프트 레이싱"·"차량 drift" 는 게임 요청이다. 문서·코드 단어나 리포트·검사 동사가 붙을 때만.
  { skill: "nereus:drift", why: "스펙·README 와 코드의 어긋남 보고", re: /((문서|스펙|명세|readme|설계|코드).{0,12}(드리프트|\bdrift\b)|(드리프트|\bdrift\b)\s?(리포트|report|검사|체크|확인|봐)|(문서|스펙|명세|readme).{0,12}(어긋|안\s?맞|달라졌|낡았|뒤처))/i },
  { skill: "nereus:montage", why: "여러 씬짜리 영상 제작 (OpenMontage 파이프라인, 무료·유료 공통)", ignore: /(영상|비디오)\s?(을|를|의)?\s?(좀\s?)?(내용\s?(을|만)?\s?)?(요약|정리|번역|분석|전사|받아\s?쓰|받아\s?적|다운|재생|틀어)|(영상|비디오)\s?(에|에서|의)?\s?(실시간|라이브)\s?자막/gi, keep: /(영상|비디오).*(만들|제작)/i, re: /(openmontage|오픈\s?몽타주|(생일|생신|기념|결혼|웨딩|추모|가족|광고|홍보|브랜드|제품|뮤직|다큐|트레일러|시네마틱|숏폼|릴스|쇼츠|유튜브|설명|편집본|몽타주)\s?\S{0,4}\s?(영상|비디오)|뮤직\s?비디오|영상\s?(제작|기획|편집본|콘티|스토리보드)|스토리보드\s?(짜|만들)|(영상|비디오)\s?(스타일|룩)|\blemo\b|opuscar)/i },
  { skill: "nereus:design", why: "디자인·UI·UX·미감 (taste-skill 은 랜딩일 때만 — page-kind.mjs)", ignore: /색(상|깔)?\s?코드\s?(가|이|는|은)?\s?(뭐|무엇|알려)/gi, re: /(디자인|ui\b|ux\b|화면|레이아웃|스타일|테마|폰트|타이포|팔레트|색(상|깔)|여백|간격|컴포넌트|예쁘게|이쁘게|미감|보기\s?좋게|반응형|다크\s?모드|css|tailwind|figma)/i },
  { skill: "nereus:spec", why: "스펙·계획·태스크 분해", re: /(스펙|명세|요구사항|계획\s?(세워|짜)|설계해|태스크로|작업\s?쪼개|로드맵|spec\b|prd\b)/i },
  { skill: "nereus:build", why: "태스크 구현", re: /(구현해|이\s?태스크|다음\s?태스크|코드\s?(써|작성)|기능\s?추가|리팩터|리팩토링|implement)/i },
  { skill: "nereus:noca", why: "명시적 NVIDIA NOCA 격리 QA",
    ignore: /[\s\S]*(?:\bnoca\b(?:를|는|로)?\s*(?:없이|제외|말고|쓰지|사용하지|하지|금지)|(?:without|do not use|don't use|no)\s+(?:nvidia\s+)?noca\b)[\s\S]*/i,
    re: /(?:\bnoca\b(?:로|에서)\s+\S|\bnoca\b(?:로|를|에서)?\s*(?:qa|e2e|테스트|검증|실행|사용|점검|준비|check|run|test|dry-run)|(?:use|with|using|run)\s+(?:nvidia\s+)?noca\b|^\s*(?:nereus:|nvidia\s+)?noca\s*$)/i },
  { skill: "nereus:e2e", why: "사용자 흐름 E2E", re: /(e2e|엔드투엔드|end.to.end|사용자\s?흐름|플로우\s?테스트|playwright|patrol|시나리오\s?테스트)/i },
  { skill: "nereus:review", why: "코드 리뷰·검토", ignore: /(리뷰|review)\s?(코멘트|댓글|의견|comments?)/gi, re: /(리뷰|코드\s?검토|검토해\s?줘|검토해$|점검해|점검\s*[.!]?\s*$|review|보안\s?(점검|검토|리뷰))/i },
  { skill: "nereus:finish", why: "완료·커밋·마무리", re: /(마무리|끝내|완료\s?처리|커밋(하|해)|푸시(하|해)|정리해\s?줘|pr\s?(만들|올려)|배포\s?준비)/i },
  { skill: "nereus:research", why: "시장·기술 조사", re: /(조사(해|를)|리서치|비교(해|해줘)|시장\s?분석|경쟁(사|자)|research|벤치마킹|notebook\s?lm|노트북\s?lm|(노트북|notebook).{0,12}오디오\s?개요)/i },
  { skill: "nereus:image", why: "이미지·아이콘 생성", re: /(이미지\s?(만들|생성|편집)|아이콘|배너|썸네일|일러스트|목업\s?이미지|스토어\s?아트|투명\s?(배경|png)|누끼|나노\s?바나나|nano\s?banana|svg\s?(출력|생성|레이어)|레이어\s?svg)/i },
  // 효과음은 무료 우선(합성 → 공개 라이선스 검색)이라 sfx 가 먼저 받는다. 유료 생성은 sfx 가 video 로 넘긴다.
  { skill: "nereus:sfx", why: "영상 효과음 — 합성·무료 검색·배치·크레딧", re: /(효과음\s?(을|를)?\s?(넣|붙|깔|찾|입혀|만들|생성|골라)|사운드\s?이펙트|\bsfx\b|sound\s?effects?)/i },
  { skill: "nereus:video", why: "영상·립싱크·오디오 생성 (Muapi, 유료 키)", re: /((영상|동영상|비디오)\s?(만들|생성|뽑)|립싱크|lipsync|\bt2v\b|\bi2v\b|텍스트\s?투\s?비디오)/i },
  { skill: "nereus:pdf", why: "PDF·문서 산출", re: /(pdf|보고서로|문서로\s?(만들|뽑)|타이포스트|typst)/i },
  { skill: "nereus:seo", why: "검색 노출·메타", re: /(seo|검색\s?(노출|엔진)|메타\s?태그|사이트맵|lighthouse|\bgeo\b|\baeo\b|ai\s?검색|llms(-full)?\.txt)/i },
  { skill: "nereus:loop", why: "병렬·자율 반복 실행", re: /(울트라워크|ultrawork|\bulw\b|hyperplan|병렬(\s?(실행|작업|처리)|로)|동시\s?실행|자율\s?(루프|반복)|team\.mode|연속\s?실행)/i },
  { skill: "nereus:learn", why: "규칙으로 학습", re: /(다음부터|앞으로(는)?\s?이렇게|기억해\s?줘|규칙으로|학습\s?후보)/i },
  { skill: "nereus:continue", why: "세션 내 계속 진행", re: /(continue\s?(on|off)|컨티뉴|자동으로\s?계속|멈추지\s?말고)/i },
  // "화면"은 design 이 가진다. 여기는 누르기·창·대화상자 같은 조작 동사와 도구 이름만 본다.
  { skill: "nereus:computer-use", why: "네이티브 앱 창·대화상자 조작 (Cua Driver·Orca)", re: /(버튼\s?(을|를)?\s?(너가\s?)?(못\s?)?(눌러|누르|클릭)|대화\s?상자|다이얼로그|앱\s?창|창\s?(을|를)?\s?(조작|닫|띄워)|컴퓨\S*\s?유즈|computer.?use|\bcua\b|단축키\s?(눌러|보내))/i },
  // 걸기 동사만 본다. "전화번호"·"전화 인증"은 요청이 아니다.
  { skill: "nereus:phone", why: "AI 가 대신 전화로 묻기 (Twilio·Realtime)", re: /(전화\s?(해서|걸어|해\s?줘|돌려)|통화(로|해서)\s?(물어|확인|문의)|ai\s?전화|음성\s?전화\s?(걸|대신)|phone\s?call|\bcall\s(them|the\s(shop|store|hotel|restaurant|clinic|office))\b)/i },
]);

const MAX_HITS = 2;

// 경로·식별자 안의 단어는 요청이 아니다. `src/error/handler.ts` 로 debug 가 발화하면 안 된다.
const stripCode = (t) => String(t)
  .replace(/```[\s\S]*?```/g, " ")
  .replace(/`[^`]*`/g, " ")
  .replace(/[\w./-]*[/\\][\w./\\-]*/g, " ")
  .replace(/\b[\w-]+\.(ts|tsx|js|mjs|jsx|dart|java|kt|py|go|rs|css|scss|html|json|md|yaml|yml)\b/gi, " ");

// 코어 라우트가 항상 앞이다. 확장은 뒤에 붙고, MAX_HITS 는 병합 뒤에 적용되므로
// 확장이 코어 스킬을 밀어낼 수 없다.
const merged = (extraRoutes) => (extraRoutes?.length ? [...ROUTES, ...extraRoutes] : ROUTES);

export function routePrompt(text, { seen = [], extraRoutes = [] } = {}) {
  if (typeof text !== "string" || !text.trim()) return [];
  const body = stripCode(text);
  const hits = [];
  for (const r of merged(extraRoutes)) {
    if (seen.includes(r.skill)) continue;
    if (r.re.test(r.ignore && !r.keep?.test(body) ? body.replace(r.ignore, " ") : body)) hits.push({ skill: r.skill, why: r.why });
    if (hits.length >= MAX_HITS) break;
  }
  return hits;
}

export function routerNotice(hits) {
  if (!hits?.length) return "";
  const list = hits.map((h) => `${h.skill}(${h.why})`).join(", ");
  return `[Nereus] 이 요청은 ${list} 대상입니다. 답하거나 파일을 열기 전에 Skill 로 먼저 불러 그 절차대로 진행하세요 — 기억으로 절차를 재현하지 않습니다. 맞지 않으면 한 줄로 이유를 말하고 넘어가면 됩니다.`;
}

export function skillMapBlock({ extraRoutes = [] } = {}) {
  const rows = merged(extraRoutes).map((r) => `- ${r.skill} — ${r.why}`).join("\n");
  return [
    "## 스킬을 먼저 부른다",
    "요청이 아래 중 하나에 조금이라도 해당되면 **답하거나 코드를 읽기 전에** 그 스킬을 Skill 로 부른다.",
    "절차를 기억으로 재현하지 않는다. 프로세스 스킬(debug·intake)이 구현 스킬보다 먼저다.",
    rows,
  ].join("\n");
}
