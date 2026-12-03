# 랜딩 페이지일 때만 taste-skill 로 만든다 (design-landing-builder)

관련 문서: `design.md`(같은 폴더, 아키텍처·대안·위험), `specs/design-builders/spec.md`(규칙의 정본).

## Why

nereus:design 은 비평 게이트(impeccable 의 direction·visual 라운드)는 있지만, 랜딩·마케팅 페이지를 만드는 전용 빌더가 없다.
[Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill)(MIT, tasteskill 2.5.1)의 스킬 `design-taste-frontend` 는 회사·제품 사이트용 규칙을 둔다.
확인 커밋 [`952435f`](https://github.com/Leonxlnx/taste-skill/blob/952435f63acece7d2fcb4b4d3c1786c1c43603e0/skills/taste-skill/SKILL.md) 의 SKILL.md 는 다음을 규칙으로 둔다.

> 7–8행: "a hero entrance and one or two dealt moments on every page"
> 44–45행: "Every hero enters once on load (`data-enter`), and every page carries one dealt moment"

대시보드·폼·관리 화면에는 히어로가 없다. 이 규칙대로라면 그런 화면에도 히어로 진입과 dealt moment(연출 순간)를 넣도록 요구하게 된다.
사용자 방침(2026-12-03): **랜딩에 맞을 때만 쓴다.**

## Goals

1. 대상 하나가 랜딩으로 분류되고 `taste-skill@taste-skill` 이 활성·실행 가능할 때만 그 스킬로 만든다. 그 밖은 `default`(지금까지의 구현 방식)다.
2. 어느 빌더로 만들든 direction·visual 라운드와 nereus finish 게이트가 최종 판정이다.
3. taste-skill 이 없거나 꺼져 있거나 실행 요건이 안 되면 이유를 한 줄로 알리고 `default` 로 진행한다.

**성공 기준**
- 함수 결정성: `specs/design-builders/spec.md` 의 시나리오 전부가 테스트로 통과한다. Node 20 호스트 CLI 시나리오(`builder=default`, `notReady=["node<22", "no-chrome"]`)를 포함한다.
- 기록: 빌더 선택과 폴백마다 `.nereus/design/builder-log.jsonl` 에 대상(브리프·파일)과 함께 한 줄이 남는다. 실제 스킬 사용과의 대조는 사람이 세션 기록으로 한다.

## Non-Goals

- taste-skill 코드·자산 동봉, 설치 실행(사용자가 `/plugin` 으로 한다).
- 사본 저장소(1lI1IlI11Il/taste-skill_design_frontend, badgids/taste-skill 등) 안내.
- 설치된 taste-skill 의 커밋 대조. 설치기록 파일은 nereus-rea 게이트의 보호 위치라 이 변경에서 내용을 확인하지 못했다. `readInventory` 가 주는 `version` 만 2.5.1 과 비교한다.
- 자동 호출 차단 — `design.md` Risks & Mitigations 참고(알림만 한다).
- Vercel web-interface-guidelines 코드 점검. 설치된 impeccable `~/.claude/skills/impeccable/reference/audit.md` 3·16–20행이 이미 코드 수준으로 ARIA 누락·키보드 포커스·alt·폼 라벨을 본다(2026-12-03 확인). LLM 판정을 finish 차단에 더하면 라운드마다 판정이 번복될 위험이 있다(`plugins/nereus/skills/design/scripts/design-feedback.mjs` `BLOCKING_AXES` 주석의 2026-09-13 사례).
- anthropics `frontend-design` — 이 변경에서 비교하지 않았다.

## What Changes

1. 새 스크립트 `plugins/nereus/skills/design/scripts/page-kind.mjs` — 종류 분류·활성 판정·실행 요건·빌더 선택 함수, `main()` CLI, 기록.
2. `plugins/nereus/skills/design/SKILL.md` 에 "빌더 — 랜딩일 때만 taste-skill" 절.
3. `plugins/nereus/skills/setup/SKILL.md` §3 에 taste-skill 안내 한 줄(프로젝트 범위 설치).
4. `plugins/nereus/hooks/scripts/lib/plugin-curated.mjs` 에 `trigger-overlap` 항목, `plugins/nereus/skills/doctor/SKILL.md` description 에 그 종류, `plugins/nereus/hooks/scripts/lib/router.mjs` 의 design 문구에 "랜딩일 때만".
5. nereus 버전 상향(0.32.5 → 0.33.0).

## Impact

- capability: 새 `design-builders`. 기존 `design-motion` 은 바뀌지 않는다.
- taste-skill 미설치 사용자: 빌더는 기존과 같다. design 작업마다 종류 분류 한 번이 늘고, 랜딩 대상이면 프로젝트당 한 번 설치 안내가 나온다. 라우터 안내 문구가 한 줄 바뀐다.
- taste-skill 설치 사용자: 위에 더해 doctor 가 `trigger-overlap` 경고(MEDIUM)를 낸다.
- 테스트: `tests/skills/design-page-kind.test.ts`, `tests/skills/design-page-kind-cli.test.ts`, `tests/skills/design-builders-docs.test.ts` 를 새로 만들고, `tests/lib/plugin-curated.test.ts` 의 CURATED 항목 수 단언을 2에서 3으로 바꾼다.
