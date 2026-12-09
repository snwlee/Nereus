# proposal — monid-research-source

계획: medium · brownfield · openspec (오너 결정, 아이템 391)

## 목표
nereus:research 에 Monid Free Social API(Reddit·TikTok·YouTube 공개 게시물·댓글·프로필·영상 자막)를 **옵트인** 소스로 붙인다. 키 하나, 무료 한도 안에서만 쓴다.

## 조사한 사실 (2026-12-09, 출처는 research/SKILL.md §2.15)
- 무료 한도: 시간당 50 · 하루 200(Reddit·TikTok·YouTube 합), 무료 도구 전체 하루 300, 00:00 UTC 초기화, 빈 결과는 미집계. 한도 뒤는 "paid endpoints available" — 자동 전환인지 명시적 옵트인인지 공식 문서에 없다.
- 호출: `POST https://api.monid.ai/v1/run` `Authorization: Bearer <key>`, 본문 `{provider:"sft", endpoint:"/free/...", input:{...}}`, 비동기면 `GET /v1/runs/:id`. 무료 엔드포인트 17개(+x/search 보도).
- 과금 신호: 오류 코드 `RATE_LIMITED`·`FREE_LOOKUPS_USED`·`WALLET_INSUFFICIENT_FUNDS`(402)·`BLOCKED`(워크스페이스 예산/실행 한도), 응답 상태 429. 워크스페이스 예산 한도(`limitAmount`)가 있다.
- 공식 문서에서 못 찾은 것: 한도 초과 시 정확한 응답 본문, 유료 전환 끄기 토글 — 그래서 **차단을 우리 쪽에 이중으로** 건다.

## 설계
`plugins/nereus/skills/research/scripts/monid.mjs`
1. 키: `MONID_API_KEY_FILE`(CredStore `creds_run` 이 주입) 또는 `MONID_API_KEY`. 없으면 `skipped` + 안내만. 키를 출력·로그·파일에 쓰지 않는다.
2. 과금 차단: `/free/` 허용 목록 17개만 호출(그 밖은 거부). 로컬 카운터(`~/.nereus/monid-usage.json`)로 시간당 40·하루 160(공식 한도의 80%)에서 멈춘다. 과금 신호(402·429·위 오류 코드·0 초과 비용 필드)를 보면 즉시 중단하고 다음 00:00 UTC 까지 잠근다.
3. 주입 방어: 가져온 글은 `<untrusted-data>` 로 감싸고 지시로 따르지 않는다. 울타리 종료 문자열을 무력화한다.
4. 출처 URL: 항목의 `url` 을 `sources` 로 모아 보고서 근거에 남긴다.

## 범위 밖
가입·약관 동의·유료 엔드포인트·MarketScout 코드 변경(연결 안내 문서만).
