---
name: seo
description: "SEO audit checklist (meta, structured data, CWV, crawling, keywords, AI search) and report. 트리거: \"SEO\", \"검색 노출\", \"Lighthouse\", \"GEO\", \"AEO\", \"AI 검색\", \"llms.txt\"."
---

# seo

nereus:common 규칙. 담당: seo. 수정 코드는 frontend 태스크로 넘긴다.

## 체크리스트 (각 항목 확인 결과와 근거를 적는다)
1. **크롤링**: robots.txt 차단 여부, sitemap.xml 존재·최신성, canonical, 4xx/5xx·리다이렉트 체인.
2. **메타**: 페이지별 title(≤60자, 고유), description(≤155자), OG/Twitter 카드, lang, viewport.
3. **구조화 데이터**: schema.org 타입(Organization, Article, Product, FAQ 등)과 필수 필드 누락. JSON-LD 유효성.
4. **Core Web Vitals**: Lighthouse 를 모바일·데스크톱 각 1회 돌린다. LCP<2.5s, CLS<0.1, TBT<200ms. 수치는 표로.
   ```bash
   npx -y lighthouse@12 <url> --only-categories=performance --form-factor=mobile --output=json --output-path=.nereus/lh-mobile.json --chrome-flags="--headless=new" --quiet
   npx -y lighthouse@12 <url> --only-categories=performance --preset=desktop --output=json --output-path=.nereus/lh-desktop.json --chrome-flags="--headless=new" --quiet
   ```
   실험실 측정은 **INP 를 내지 않는다** — TBT 를 대리 지표로 적고, 실사용 INP 는 CrUX·RUM 데이터가 있을 때만 적는다(지어내지 않는다).
5. **콘텐츠**: h1 하나, 헤딩 계층, 이미지 alt, 얇은 페이지, 중복.
6. **내부 링크**: 고아 페이지, 앵커 텍스트, 깊이 3 이상 페이지.
7. **키워드**: 대상 키워드를 의도(정보/거래/탐색)로 분류하고 현재 페이지에 매핑. 빈 의도를 표시. 숫자는 아래 '키워드 데이터 소스'에서 가져온다.

8. **AI 검색(GEO·AEO·LLMO)**: 아래 'AI 검색 점검' 절. 기존 1~7 은 그대로이고 이 항목이 더해진다.

## AI 검색 점검
근거 링크와 봇 표는 `references/ai-search.md`. 효과가 입증되지 않은 것은 효과를 약속하지 않는다 — 리포트에 "확인됨(공식 문서)" 과 "미확정" 을 구분해 적는다.

결정적 부분은 스크립트가 돌린다(Node 18+, 설치 없음). 상류 MIT 코드를 가져온 것이다(`scripts/aeo-audit.mjs`, NOTICE 참고).
```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/seo/scripts/aeo-audit.mjs" <url> --max-pages=10 --out=.nereus/aeo-audit.json
```
스크립트가 못 도는 사이트(접속 불가, 0쪽)면 오류를 그대로 적고 점수를 지어내지 않는다. 스크립트 점수는 **참고용 사전 점수**이지 AI 인용 가능성의 예측이 아니다.

- **AI 크롤러 접근**: robots.txt 에서 용도별로 본다. 검색용(OAI-SearchBot, PerplexityBot, Claude-SearchBot) 차단은 AI 답변 노출에서 빠질 수 있다 → 지적. 사용자 요청용(ChatGPT-User, Perplexity-User, Claude-User)은 robots.txt 를 따르지 않을 수 있다고 문서가 밝히니 "차단했다" 고 단정하지 않는다. 학습용(GPTBot, ClaudeBot, Google-Extended, Applebot-Extended) 차단은 소유자의 선택이라 **감점하지 않고** 상태만 적는다. Google-Extended·Applebot-Extended 는 검색 포함·순위와 무관하다.
- **llms.txt / llms-full.txt**: 존재, `# 제목`·링크 목록 형식. 리포트에 반드시 "표준 미확정 — Google 검색은 쓰지 않는다고 밝혔고, 다른 서비스의 사용·효과는 확인되지 않았다" 를 적는다. 없다고 ❌ 로 크게 내지 않는다(⚠️ 이하).
- **답변형 구조**: 질문형 헤딩, 헤딩 바로 아래 첫 문단의 요약 답, 목록·표, FAQ/HowTo 구조화 데이터(Google 은 AI 기능용 특수 마크업이 없다고 한다 — 기존 리치 결과 용도로 평가).
- **인용 가능성**: 저자, 작성·갱신 날짜, 출처·수치의 근거, 엔터티 일관성(Organization `sameAs`, 이름·로고·URL 일치).
- **JS 없이 본문 보임**: `curl -s <url>` 원문에 본문 텍스트·h1·JSON-LD 가 있는지. 비어 있으면(클라이언트 렌더링만) 높은 심각도.
- **내용 판정(에이전트)**: 스크립트의 `pagesForReview` 를 읽고 답변 준비도·근거 밀도·최신성·구조·인용 가능성·엔터티 명확성을 0~5 로, **근거를 먼저 쓰고** 점수를 매긴다. 보지 않은 페이지는 추측하지 않는다.
- **표시 규칙**: 모든 발견에 `[결정적]`(스크립트·원문으로 재현) 또는 `[판단]`(에이전트 해석)을 붙인다. 인용 횟수·순위·트래픽 증가 폭은 쓰지 않는다. Search Console 은 AI 노출을 따로 보여 주지 않는다고 적고, 리포트 끝에 '측정하지 못한 것' 절(실제 AI 답변 노출은 이 점검이 알 수 없다)을 둔다.

## 키워드 데이터 소스
웹 검색만으로는 검색량·난이도를 알 수 없다. 숫자 없이 고른 키워드는 아무도 검색하지 않는 주제일 수 있다.

- **OpenSEO MCP 가 연결돼 있으면**(`mcp__openseo__*` 도구가 보이면) 실측을 쓴다.
  - `research_keywords`: 시드 1~5개로 후보를 찾는다.
  - `get_keyword_metrics`: 후보에 검색량·KD·의도·CPC를 붙인다(최대 700개를 한 번에).
  - `get_serp_results`: 의도가 애매한 상위 후보만 SERP를 본다.
  - `get_ranked_keywords`: 경쟁 도메인이 순위를 가진 키워드를 본다.
  - 호출마다 DataForSEO 크레딧이 나간다. 시드를 먼저 줄이고 호출은 묶어서 한다. `save_keywords` 같은 쓰기 도구는 쓰지 않는다.
- **연결돼 있지 않으면** nereus:research 절차로 의도와 경쟁 페이지만 정리한다. 이때 키워드 맵 머리에 `실측 없음 — 검색량·KD 미확인`이라고 적고 숫자를 지어내지 않는다.
- 연결은 사용자가 고른다(유료 키). 방법은 nereus:setup 의 '선택 MCP' 절에 있다.

## 출력
`docs/seo/<YYYY-MM-DD>-audit.md`: 점수표(항목별 ✅/⚠️/❌ — 8. AI 검색 은 하위 5개(크롤러·llms.txt·답변 구조·인용 가능성·JS 없는 본문)를 각각) → 발견 항목(심각도, 페이지, 수정안) → 키워드 맵(검색량·KD·의도·대상 페이지, 출처 표시) → frontend용 태스크 목록(`- [ ]` + 완료 조건). 랭킹 예측은 쓰지 않는다.
