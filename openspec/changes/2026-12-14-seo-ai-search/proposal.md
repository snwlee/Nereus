# nereus:seo 에 AI 검색(GEO·AEO·LLMO) 점검 추가

## Goals
- 체크리스트 8번 "AI 검색" 추가(크롤러 용도별 접근, llms.txt, 답변형 구조, 인용 가능성, JS 없는 본문). 기존 7항목·출력 경로·OpenSEO 규칙 불변.
- 오너 지시: 별도 스킬 금지, 쓸만한 오픈소스가 있으면 그것을 쓴다.

## 오픈소스 검토
- onvoyage-ai/gtm-engineer-skills (MIT): `aeo-audit.mjs`(무의존 Node, 결정적 검사 16개) 를 가져옴. 봇 목록을 용도별(search/user/training)로 고쳤다 — 원본은 학습용 봇 차단도 감점했다. NOTICE·LICENSES 표기. 원본 루브릭 문구와 "4.8x 인용" 같은 출처 불명 통계는 가져오지 않고 직접 썼다.
- surfacedby/ai-visibility-optimizer-for-claude (MIT): 결정적/추정 표시 방식만 참고(코드 미사용).
- Canonry/aeo-audit-action (MIT): CI용이라 쓰지 않음.
- 라이선스 없는 elmohq/elmo, GEOInflow: 코드 미사용.

## 근거 (2026-12-14 공식 문서 확인)
`skills/seo/references/ai-search.md`. 핵심: Google 은 llms.txt 를 쓰지 않는다고 밝힘, Google-Extended·Applebot-Extended 는 검색과 무관, ChatGPT-User·Perplexity-User 는 robots.txt 미적용 가능.

## Non-Goals
효과 예측, 인용 횟수 측정, 별도 스킬.
