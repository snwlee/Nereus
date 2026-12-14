# AI 검색 점검 근거 (2026-12-14 확인)

공식 문서만 근거로 삼는다. 문서가 바뀌면 이 표를 갱신한다.

| 봇 | 용도 | robots.txt | 출처 |
|---|---|---|---|
| OAI-SearchBot | ChatGPT 검색 결과 노출 | 따름. 차단하면 검색 답변에서 빠지고 링크로만 남을 수 있음 | https://developers.openai.com/api/docs/bots |
| GPTBot | 생성형 모델 학습 | 따름. 차단하면 학습 제외 신호 | 같은 문서 |
| ChatGPT-User | 사용자 요청 시 페이지 방문 | 문서가 "robots.txt 규칙이 적용되지 않을 수 있다" 고 명시 | 같은 문서 |
| PerplexityBot | Perplexity 검색 노출·링크(학습 아님) | 허용 권장 | https://docs.perplexity.ai/guides/bots |
| Perplexity-User | 사용자 요청 시 페이지 방문 | 문서가 "일반적으로 robots.txt 를 무시한다" 고 명시 | 같은 문서 |
| ClaudeBot | 모델 학습용 수집 | 따름 | https://support.claude.com/en/articles/8896518 |
| Claude-SearchBot | 검색 결과 품질용 색인 | 따름. 차단하면 노출·정확도 저하 가능 | 같은 문서 |
| Claude-User | 사용자 질문 시 접근 | 따름 | 같은 문서 |
| Google-Extended | Google 생성형 AI 제품의 학습·그라운딩 토큰. 검색 포함·순위에 영향 없음. AI Overviews/AI Mode 는 이 토큰으로 제어되지 않고 Search Console 설정으로 관리 | 토큰 | https://developers.google.com/crawling/docs/google-extended |
| Applebot-Extended | Apple 생성형 모델 학습 거부용. 검색 포함·순위와 무관 | 토큰 | https://support.apple.com/en-us/119829 |

## Google AI 기능 (AI Overviews·AI Mode)
- 기존 검색 색인·품질 시스템 위에서 동작한다. 색인되고 스니펫 노출 자격이 있어야 한다.
- llms.txt 등 AI 전용 텍스트 파일, AI 전용 구조화 데이터, 콘텐츠 chunking 은 필요 없다고 문서가 말한다("Google Search itself doesn't use them").
- 질의 변형별 대량 페이지 생성은 scaled content abuse 스팸 정책 위반.
- 출처: https://developers.google.com/search/docs/appearance/ai-features

## 미확정
- llms.txt: 제안 표준(https://llmstxt.org). 어떤 AI 서비스가 읽어 인용에 반영하는지 공개 근거가 없다. 리포트에 "미확정" 으로 적는다.
- 답변형 구조·저자·날짜의 "인용 증가율" 같은 숫자는 공식 근거가 없어 쓰지 않는다. 사람 독자에게도 좋은 관행으로만 권한다.

## 상류 코드
- onvoyage-ai/gtm-engineer-skills (MIT) — scripts/aeo-audit.mjs 를 가져와 봇 목록을 용도별로 고쳤다. NOTICE 참고.
- 발견 표시(결정적/추정) 방식은 surfacedby/ai-visibility-optimizer-for-claude (MIT) 의 구분을 참고했다(코드는 가져오지 않음).
