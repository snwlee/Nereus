# 스킬 하나로 모든 대상을 리버스 엔지니어링 (add-nereus-rea)

## Problem

"다른 앱의 이 기능이 어떻게 도는지 알고 우리 것으로 만들고 싶다"는 요청을 Nereus 가 받을 길이 없다.
- 네이티브·관리코드·JS/Electron·APK·펌웨어·캡처 같은 **배포 산출물**을 읽는 도구가 하네스에 없다.
- 영상·애니메이션·UI 처럼 소스가 아닌 대상은 montage(rea-video)·design 에 흩어져 있고, 진입점이 하나가 아니다.
- 분석 뒤 재구현을 하면 "한 번 만들고 됐다고 한다" — 원본과 차등 비교하는 종료 조건이 없다.
- 남의 산출물을 다루는데 **권한 확인**이 어디에도 없다.

rea(morluto/rea, v7.0.0, MIT)가 지원표 기준 50종 넘는 대상의 정적·런타임 분석을 MCP(도구 274개, 2026-12-02 실측)·CLI 로 이미 제공한다.
공식 Claude Code 플러그인(`rea@rea`, marketplace `morluto/rea`)과 공식 스킬(493줄, 참고 문서 3,520줄)이 있다.

## Goals

- 새 확장 플러그인 `nereus-rea` — 스킬 `nereus-rea:rea` 가 **Nereus 쪽** 진입점이다.
  공식 rea 플러그인도 자기 스킬을 함께 설치하므로 진입점이 하나뿐이라고 주장하지 않는다. 대신 게이트는 MCP 층에 걸어 어느 스킬로 들어와도 작동한다.
- **엔진은 공식 rea** 를 동반 플러그인으로 건다. rea 의 코드·스킬을 복제하지 않고, rea 가 이미 하는 일(대상 판별·엔진 진단·근거 원장)은 다시 만들지 않는다.
- 우리 층이 더하는 것(rea 가 하지 않는 것만):
  1. **권한 게이트** — 사람이 만든 권한 기록이 없거나 무효·만료면, 또는 기록 밖 대상·출력·실행 모드면 rea 호출을 훅이 막는다. 에이전트는 기록과 서명을 만들 수 없다.
  2. **rea 밖 대상의 분기** — 영상(nereus:montage)·웹 애니메이션(reanimate)·UI(design)·정지 이미지·Java 아카이브의 한계.
  3. **재구현 종료 판정** — 사람이 서명한 동등성 체크리스트, 필수 항목 연속 두 번 통과(권고 판정, 서명은 강제).
  4. **Node 범위 확인** — rea 는 Node 22.23.4+ 를 요구한다.

## Non-Goals

- rea 기능 재구현·포크, rea 공식 스킬 사본 동봉.
- 보호 해제·크랙·DRM·안티치트·탐지 우회 도구(pktq/lasik, MobileRE-Skill 류). 이런 요청은 게이트가 거절한다.
- 사칭 의심 저장소 경유 설치(NabilRFG12/Reverse-Engineer-anything 등). 공식 출처만: `morluto/rea`, npm `rea-agents`.
- 이 호스트(Node v20, glibc 2.17)에서 rea 를 직접 돌리는 것 — rea 는 Node 22.23.4+ 가 필요하다. 실측·시연은 Node 22 를 넣은 컨테이너 또는 사용자 PC.

## Impact

- 새 디렉터리 `plugins/nereus-rea/`, 마켓플레이스 항목 1개, 테스트 `tests/lib/rea-*.test.ts`·`tests/hooks/rea-gate.test.ts`·`tests/smoke/rea-wiring.test.ts`, 실측 픽스처 `tests/fixtures/rea/tools-7.0.0.json`.
- 기존 가드 목록 갱신: `tests/smoke/no-unwired-exports.test.ts`(ROOTS·SEARCH), `l10n-wiring`·`three-wiring` 의 PLUGINS.
- 코어 변경 없음. 기존 플러그인의 라우트와 경쟁하지 않게 라우트를 좁게 쓴다(MAX_HITS=2).
- 영상은 동반 플러그인이 아니라 스킬 `nereus:montage` 로 위임한다(rea-video 정책·비용 게이트가 그쪽에 있다).

## 출처

- 실측: rea-agents 7.0.0 `rea mcp` tools/list — Node 22.23.5, python:3.12-slim 컨테이너, `--network none` (2026-12-02)

- rea: README, `docs/reference/supported-targets.md`, `.agents/skills/reverse-engineer-anything/SKILL.md` (v63), `.claude-plugin/marketplace.json` — 2026-12-02 확인
- 권한·동등성 체크리스트·두 번 연속 통과: Speedrunlab/reverse-engineer-anything-self-learning-loop (MIT) §0·§2·§7 — 개념만 가져오고 NOTICE 에 적는다
- 애니메이션 위임: NiazMorshed2007/reanimate (MIT) — record → spec → build → verify 루프
- 조사 문서: `docs/research/2026-12-02-starred-repos-adoption.md`
