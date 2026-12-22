# game-harness Specification

## Purpose
TBD - created by archiving change add-game-harness. Update Purpose after archive.

## Requirements

### Requirement: 로블록스 프로젝트를 스택으로 인식해야 한다
<!-- id: gameStack.detect -->
<!-- entities: Project, Stack -->
<!-- enforced: plugins/nereus-game/lib/roblox-stack.mjs -->

시스템은 프로젝트 루트에 Rojo 프로젝트 파일(`default.project.json`)이 있으면 스택에 `roblox` 를 포함해야 한다.
`package.json` 이 함께 있어도(roblox-ts 프로젝트) `roblox` 판정이 유지되어야 한다 — 이 경우 두 스택이 모두 잡힌다.

#### Scenario: Rojo 프로젝트
- **WHEN** 루트에 `default.project.json` 이 있다
- **THEN** `detectStack` 결과에 `roblox` 가 들어 있다

#### Scenario: roblox-ts 프로젝트
- **WHEN** 루트에 `default.project.json` 과 `package.json` 이 모두 있다
- **THEN** 결과에 `roblox` 와 `node` 가 모두 들어 있다

#### Scenario: 로블록스가 아닌 프로젝트
- **WHEN** 루트에 `default.project.json` 이 없다
- **THEN** 결과에 `roblox` 가 없다

### Requirement: 로블록스 테스트 러너를 판정해야 한다
<!-- id: gameStack.runner -->
<!-- entities: Project, TestRunner -->
<!-- enforced: plugins/nereus-game/lib/roblox-stack.mjs -->
<!-- invariant: 러너를 찾지 못하면 null 을 돌려 TDD 게이트가 꺼진다. 억지로 명령을 지어내지 않는다 -->

시스템은 로블록스 프로젝트에서 테스트 러너를 이 순서로 판정해야 한다.
`lune` 디렉터리 또는 `lune.yaml` 이 있으면 로컬 러너(`lune run tests`),
없고 `.github/workflows` 에 Luau Execution 워크플로가 있으면 클라우드 러너로 본다.
둘 다 없으면 `null` 을 돌려준다.

#### Scenario: lune 로컬 러너
- **WHEN** 프로젝트에 `lune.yaml` 이 있다
- **THEN** `{ runner: "lune", command: "lune run tests" }` 를 돌려준다

#### Scenario: 러너 없음
- **WHEN** lune 설정도 Luau Execution 워크플로도 없다
- **THEN** `null` 을 돌려주고 TDD 게이트는 꺼진 채로 둔다

### Requirement: Luau 파일 편집 직후 포맷·린트를 돌려야 한다
<!-- id: robloxHook.postEdit -->
<!-- entities: Hook, Project -->
<!-- enforced: plugins/nereus-game/hooks/scripts/luau-check.mjs -->

시스템은 `.luau` 또는 `.lua` 파일을 Write·Edit 한 직후 StyLua 포맷과 selene 린트를 그 파일에 적용해야 한다.
두 도구가 PATH 에 없으면 조용히 건너뛰고 훅을 실패시키지 않는다 — 도구 부재는 코드 결함이 아니다.

#### Scenario: Luau 파일 편집
- **WHEN** `.luau` 파일이 Write 되고 StyLua 와 selene 이 PATH 에 있다
- **THEN** 두 명령이 그 파일 경로로 실행된다

#### Scenario: 도구 미설치
- **WHEN** StyLua 가 PATH 에 없다
- **THEN** 훅은 종료 코드 0 으로 끝나고 편집을 막지 않는다

#### Scenario: Luau 가 아닌 파일
- **WHEN** `.ts` 파일이 Write 된다
- **THEN** 아무 명령도 실행하지 않는다

### Requirement: 게임 플러그인은 nereus 코어를 전제로 한다
<!-- id: gamePlugin.manifest -->
<!-- entities: Plugin -->
<!-- enforced: plugins/nereus-game/.claude-plugin/plugin.json -->

게임 플러그인은 마켓플레이스에 등재되고, 자체 스킬 라우트를 `nereus-extension.json` 으로 선언해야 한다.
코어의 워크플로 스킬(intake·spec·build·review·finish)을 복제하지 않는다 — 게임 도메인 스킬만 제공한다.

#### Scenario: 확장 선언
- **WHEN** 플러그인이 설치·활성화된다
- **THEN** `nereus-extension.json` 의 routes 가 코어 라우터에 병합된다

#### Scenario: 워크플로 중복 금지
- **WHEN** 게임 플러그인의 스킬 목록을 본다
- **THEN** `intake`·`spec`·`build`·`review`·`finish` 와 같은 이름의 스킬이 없다

### Requirement: 로블록스 러너가 코어 TDD 게이트에 연결되어야 한다
<!-- id: gameStack.gate -->
<!-- entities: Project, TestRunner, Hook -->
<!-- enforced: plugins/nereus/hooks/scripts/lib/stack.mjs -->

확장이 선언한 러너는 코어 `detectTestRunner` 가 코어 스택에서 러너를 찾지 못했을 때만 반환되어야 한다.
그래야 로블록스 프로젝트에서 `tdd-guard` 가 러너를 얻어 TDD 게이트가 켜진다.
판정만 하고 연결하지 않으면 게이트는 여전히 꺼진 채다.

#### Scenario: 로블록스 단독 프로젝트
- **WHEN** `default.project.json` 과 `lune.yaml` 이 있고 코어 스택 마커가 없다
- **THEN** `detectTestRunner` 가 확장이 선언한 `{ runner, command }` 를 돌려준다

#### Scenario: 코어 스택과 공존
- **WHEN** `pubspec.yaml` 과 `default.project.json` 이 모두 있다
- **THEN** 코어 러너(flutter_test)가 반환되고 확장 러너는 무시된다

### Requirement: 장르는 데이터 프로파일로 다뤄야 한다
<!-- id: profiles.load -->
<!-- entities: Profile, Skill -->
<!-- enforced: plugins/nereus-game/lib/profiles.mjs -->

시스템은 장르별 동작을 스킬 분기가 아니라 `profiles/<genre>.json` 데이터로 다뤄야 한다.
프로파일은 `genre`, `loop`(핵심 루프 단계), `metrics`(관측 지표), `balance`(시뮬레이터 입력 기본값)를 가진다.
알 수 없는 장르 이름을 요청하면 기본값으로 떨어지지 않고 거부해야 한다 — 조용히 다른 장르로 밸런싱하면
수치가 그럴듯한 채로 틀린다.

#### Scenario: 알려진 장르
- **WHEN** `sim-tycoon` 프로파일을 요청한다
- **THEN** `genre`·`loop`·`metrics`·`balance` 를 가진 객체를 돌려준다

#### Scenario: 알 수 없는 장르
- **WHEN** 프로파일에 없는 장르 이름을 요청한다
- **THEN** 에러를 던지고 기본 프로파일을 돌려주지 않는다

#### Scenario: 깨진 프로파일
- **WHEN** 프로파일 JSON 에 `loop` 가 없다
- **THEN** 검증 실패로 거부한다

### Requirement: 밸런싱은 결정론적 시뮬레이터로 수치를 내야 한다
<!-- id: balanceSim.run -->
<!-- entities: Profile, Economy -->
<!-- enforced: plugins/nereus-game/lib/balance-sim.mjs -->

시스템은 경제 정의(수입원·비용·성장 계수)와 장르 프로파일을 입력받아 N턴을 돌리고,
턴별 보유 자원과 **인플레율 · 병목 단계 · 이탈 예상 구간**을 수치로 돌려주어야 한다.
같은 입력에 같은 출력이어야 한다(난수를 쓰면 시드를 입력으로 받는다) — 그래야 게이트로 쓸 수 있다.
경제 정의의 `levels` 가 `undefined` 가 아니면(빈 배열 포함, `null` 등 배열이 아닌 값은 오류) `measureRetry`(위 ADDED `balanceSim.retry`)를 `economy.levels`·`economy.lives`·`economy.continueOffer`·시드로 불러 `summary.retry` 로 덧붙인다.
그 호출의 입력 오류는 그대로 던진다. 기존 summary 키와 값은 `levels` 유무와 무관하게 같다.

#### Scenario: 같은 입력은 같은 출력
- **WHEN** 동일한 경제 정의와 시드로 두 번 돌린다
- **THEN** 두 결과가 완전히 같다

#### Scenario: 병목 탐지
- **WHEN** 어떤 단계의 비용이 그 시점 수입으로 도달 불가능하다
- **THEN** 그 단계를 병목으로 보고한다

#### Scenario: 인플레 탐지
- **WHEN** 턴당 수입 증가율이 비용 증가율을 지속적으로 앞지른다
- **THEN** 인플레율을 양수로 보고한다

#### Scenario: 재시도 측정 배선
- **WHEN** 경제 정의에 `levels` 가 있다
- **THEN** `summary.retry` 는 같은 `levels`·`lives`·`continueOffer`·시드로 부른 `measureRetry` 결과와 같고, 나머지 summary 키는 `levels` 를 뺀 실행과 같다

#### Scenario: 레벨 없는 경제
- **WHEN** 경제 정의에 `levels` 키가 없거나 `undefined` 다
- **THEN** `summary` 에 `retry` 키가 없다

#### Scenario: 잘못된 레벨은 시뮬레이터에서도 오류
- **WHEN** 경제 정의의 `levels` 에 `moves` 가 0 인 레벨이 있거나, `levels` 가 `null` 이다
- **THEN** `simulate()` 가 사유를 포함한 오류를 발생시킨다

### Requirement: 도메인 스킬은 엔진 고유 문법을 담지 않아야 한다
<!-- id: domainSkills.engineAgnostic -->
<!-- entities: Skill -->
<!-- enforced: tests/smoke/game-domain.test.ts -->

`level` · `narrative` · `gameux` · `asset` · `balance` · `save` · `perf` 스킬 본문은 특정 엔진의 문법·API 를 담지 않아야 한다.
엔진 의존은 어댑터(`lib/*-stack.mjs`)와 엔진 스킬(`roblox` 등)이 흡수한다.
메인 플랫폼이 없고 로블록스와 2D 폰게임을 동시에 대응해야 하므로, 도메인 지식이 엔진에 묶이면 두 벌이 된다.

#### Scenario: 도메인 스킬 본문
- **WHEN** 도메인 스킬 7종의 SKILL.md 를 검사한다
- **THEN** Luau·C# 고유 토큰(`game.Players`, `MonoBehaviour`, `UnityEngine`, `:GetService`)이 없다

### Requirement: 선언한 자산은 실재해야 한다
<!-- id: declarations.exist -->
<!-- entities: Plugin, Skill, Profile -->
<!-- enforced: tests/smoke/game-domain.test.ts -->

확장이 선언한 라우트의 스킬, 스킬이 참조하는 프로파일, 플러그인이 선언한 에이전트는 모두 파일로 실재해야 한다.
1차에서 "선언했는데 실재하지 않음" 결함이 세 번 났다(미배선 확장점 · 존재하지 않는 계약을 가정한 픽스처 ·
없는 스킬을 가리키는 라우트). 단위 테스트는 셋 다 초록이었다.

#### Scenario: 라우트가 가리키는 스킬
- **WHEN** `nereus-extension.json` 의 모든 route 를 검사한다
- **THEN** 각 `skill` 에 대응하는 `skills/<name>/SKILL.md` 가 존재한다

#### Scenario: 프로파일 참조
- **WHEN** 프로파일 디렉터리의 모든 JSON 을 로드한다
- **THEN** 전부 검증을 통과한다

### Requirement: Unity 스택을 인식하고 러너를 판정해야 한다
<!-- id: unityStack.detect -->
<!-- entities: Project, Stack, TestRunner -->
<!-- enforced: plugins/nereus-game/lib/unity-stack.mjs -->

시스템은 `ProjectSettings/ProjectVersion.txt` 가 있으면 Unity 프로젝트로 인식하고,
`Packages/manifest.json` 에 테스트 프레임워크가 선언돼 있으면 batchmode 러너를 돌려주어야 한다.
없으면 `null` 을 돌려 TDD 게이트를 켜지 않는다. 코어는 수정하지 않고 1차의 확장점을 쓴다.

#### Scenario: 테스트 프레임워크가 있는 Unity 프로젝트
- **WHEN** `ProjectSettings/ProjectVersion.txt` 와 `com.unity.test-framework` 를 담은 매니페스트가 있다
- **THEN** `runner` 가 `unity-test-framework` 인 결과를 돌려준다

#### Scenario: 테스트 프레임워크 없음
- **WHEN** Unity 프로젝트지만 매니페스트에 테스트 프레임워크가 없다
- **THEN** `null` 을 돌려준다

### Requirement: NDA 구역 판정은 순수 함수여야 한다
<!-- id: nda.isNdaPath -->
<!-- entities: Project, Path -->
<!-- enforced: plugins/nereus-game/lib/nda.mjs -->

시스템은 경로가 NDA 구역인지 판정하는 순수 함수를 제공해야 한다.
기본 구역은 `Platform/Switch/**`, `**/NintendoSDK/**`, `**/*.nx.*` 이며 프로젝트가 덧붙일 수 있다.
훅·리뷰·스캔이 같은 함수를 써야 한다 — 판정이 갈리면 한쪽만 막히고 다른 쪽으로 샌다.

#### Scenario: 기본 구역
- **WHEN** `Platform/Switch/Boot.cs` 를 판정한다
- **THEN** NDA 구역으로 판정한다

#### Scenario: 일반 경로
- **WHEN** `Assets/Game/Player.cs` 를 판정한다
- **THEN** NDA 구역이 아니다

#### Scenario: 윈도우 경로 구분자
- **WHEN** `Platform\\Switch\\Boot.cs` 를 판정한다
- **THEN** NDA 구역으로 판정한다

### Requirement: NDA 내용의 외부 전송만 막아야 한다
<!-- id: ndaGuard.check -->
<!-- entities: Hook, Path -->
<!-- enforced: plugins/nereus-game/hooks/scripts/nda-guard.mjs -->

시스템은 NDA 경로를 **외부로 보내는 명령**만 차단해야 한다.
NDA 파일을 읽거나 수정하는 것은 막지 않는다 — 막으면 그 플랫폼 개발 자체가 불가능해진다.
차단은 기본값이며 설정으로 경고로 낮출 수 있으나, 기본은 차단이다. NDA 는 되돌릴 수 없다.

#### Scenario: NDA 경로를 외부 리뷰어에 넘기는 명령
- **WHEN** Bash 명령이 NDA 경로와 외부 도구 이름을 함께 담고 있다
- **THEN** 차단하고 이유를 알린다

#### Scenario: NDA 파일 편집
- **WHEN** NDA 경로의 파일을 Edit 한다
- **THEN** 막지 않는다

#### Scenario: 일반 코드를 외부 리뷰어에 넘기는 명령
- **WHEN** Bash 명령이 외부 도구를 쓰지만 NDA 경로를 담지 않는다
- **THEN** 막지 않는다

### Requirement: Luau Execution 2단 게이트를 배선해야 한다
<!-- id: luauExec.run -->
<!-- entities: Project, TestRunner -->
<!-- enforced: plugins/nereus-game/lib/luau-exec.mjs -->

시스템은 Open Cloud Luau Execution 태스크를 만들고 완료까지 폴링해 통과·실패를 판정해야 한다.
HTTP 호출은 주입 가능해야 한다 — 테스트가 네트워크나 자격증명에 의존하면 게이트를 검증할 수 없다.
태스크 상한(5분)과 플레이스당 동시 상한(10)을 알고 있어야 하고, 넘기면 쪼개라고 알린다.

#### Scenario: 성공한 태스크
- **WHEN** 폴링 결과가 완료이고 스크립트가 통과를 반환한다
- **THEN** 통과로 판정하고 로그를 함께 돌려준다

#### Scenario: 상한 초과 요청
- **WHEN** 요청한 타임아웃이 5분을 넘는다
- **THEN** 거부하고 태스크를 쪼개라고 알린다

#### Scenario: 자격증명 없음
- **WHEN** API 키가 주어지지 않았다
- **THEN** 네트워크를 호출하지 않고 설정이 없다고 알린다

### Requirement: Switch 스택은 플랫폼 추상화를 전제해야 한다
<!-- id: switchStack.detect -->
<!-- entities: Project, Stack -->
<!-- enforced: plugins/nereus-game/lib/switch-stack.mjs -->

시스템은 NDA 구역 디렉터리가 존재하면 Switch 대상 프로젝트로 인식하고,
빌드 명령을 **설정에서 읽어야** 한다. NintendoSDK 고유 명령은 SDK 문서가 NDA 라 저장소에 담을 수 없다.
설정이 없으면 `null` 을 돌려 게이트를 켜지 않는다.

#### Scenario: NDA 구역이 있는 프로젝트
- **WHEN** `Platform/Switch/` 가 존재한다
- **THEN** Switch 대상으로 인식한다

#### Scenario: 빌드 명령 미설정
- **WHEN** Switch 대상이지만 설정에 빌드 명령이 없다
- **THEN** `null` 을 돌려주고 명령을 지어내지 않는다

### Requirement: 로블록스 2단 테스트를 finish 단계가 호출해야 한다
<!-- id: robloxGate.run -->
<!-- entities: Project, TestRunner -->
<!-- enforced: plugins/nereus-game/lib/roblox-gate.mjs -->

시스템은 로블록스 프로젝트에서 Open Cloud Luau Execution 2단 테스트를 시도해야 한다.
로블록스가 아니면 건너뛴다. **자격증명이 없으면 실패가 아니라 미설정으로 알리고 통과시킨다** —
막으면 키 없는 모든 세션에서 finish 가 불가능해진다.
호출은 주입 가능해야 한다. 게이트 검증이 네트워크에 의존하면 게이트를 검증할 수 없다.

#### Scenario: 로블록스가 아닌 프로젝트
- **WHEN** `default.project.json` 이 없다
- **THEN** `skipped` 로 판정하고 2단을 시도하지 않는다

#### Scenario: 자격증명 없음
- **WHEN** 로블록스 프로젝트이지만 API 키가 없다
- **THEN** 통과로 두고 미설정 사유를 알린다

#### Scenario: 2단 실패
- **WHEN** Luau Execution 이 실패를 돌려준다
- **THEN** 통과가 아니라고 판정하고 로그를 함께 돌려준다

### Requirement: 에셋 파이프라인의 전제 도구를 판정해야 한다
<!-- id: assetDoctor.check -->
<!-- entities: Project -->
<!-- enforced: plugins/nereus-game/lib/asset-doctor.mjs -->

시스템은 에셋 파이프라인 단계별 전제(3D 는 Blender, 2D 는 ComfyUI 엔드포인트, 오디오는 API 키)를
확인해 어느 단계가 왜 막히는지 보고해야 한다. 도구 부재를 실패로 만들지 않는다 —
전제가 없는 것은 결함이 아니라 상태다.

#### Scenario: 전부 없음
- **WHEN** 어떤 전제도 충족되지 않는다
- **THEN** 단계별로 막힌 이유를 담은 보고를 돌려주고 예외를 던지지 않는다

#### Scenario: Blender 있음
- **WHEN** Blender 가 가용하다
- **THEN** 3D 단계가 가용으로 표시된다

### Requirement: 지배 전략을 실패 양상으로 판정해야 한다
<!-- id: balanceSim.dominant -->
<!-- entities: Profile, Economy -->
<!-- enforced: plugins/nereus-game/lib/balance-sim.mjs -->

시스템은 프로파일의 실패 양상이 `dominant-strategy` 일 때, 선택지 중 효율이 다른 것들을
압도하는 것이 있으면 보고해야 한다. 지배 전략이 하나라도 있으면 나머지 선택지는 존재하지 않는 것과 같다.
이는 병목·절벽과 다른 축이므로 별도로 판정한다.

#### Scenario: 한 선택지가 압도
- **WHEN** 어떤 선택지의 효율이 다른 것들의 임계 배수를 넘는다
- **THEN** 그 이름을 지배 전략으로 보고한다

#### Scenario: 균형
- **WHEN** 선택지들의 효율이 임계 안에 있다
- **THEN** 지배 전략 보고가 비어 있다

#### Scenario: 선택지 정보 없음
- **WHEN** 경제 정의에 선택지가 없다
- **THEN** 빈 배열을 돌려주고 오류를 내지 않는다

### Requirement: 오디오 예산과 피드백 커버리지를 수치로 판정해야 한다
<!-- id: sound.budget -->
<!-- entities: Profile, SoundPlan -->
<!-- enforced: plugins/nereus-game/lib/sound-budget.mjs -->
<!-- invariant: 프로파일에 sound 기준이 없으면 통과시키지 않고 "기준 없음"으로 보고한다 -->

시스템은 사운드 계획을 장르 프로파일의 `sound` 기준과 대조해 위반 목록을 돌려주어야 한다.
검사 항목은 넷이다: 동시 발음수 상한, 큐당 변형(variant) 최소 개수, 라우드니스 목표 범위,
피드백 SFX 가 없는 플레이어 동작.

#### Scenario: 동시 발음수 초과
- **WHEN** 계획의 `maxConcurrent` 가 프로파일의 `sound.maxConcurrent` 를 넘는다
- **THEN** 위반에 `concurrency` 가 들어 있다

#### Scenario: 변형 부족
- **WHEN** 한 큐의 variants 가 프로파일의 `sound.minVariants` 미만이다
- **THEN** 위반에 그 큐 이름과 함께 `variants` 가 들어 있다

#### Scenario: 피드백 없는 동작
- **WHEN** 계획의 `actions` 중 어떤 큐에도 매핑되지 않은 동작이 있다
- **THEN** 위반에 그 동작 이름과 함께 `no-feedback` 이 들어 있다

#### Scenario: 프로파일에 기준이 없음
- **WHEN** 장르 프로파일에 `sound` 키가 없다
- **THEN** 통과가 아니라 `no-baseline` 을 돌려준다

### Requirement: 라이브옵스 계획의 내적 정합성을 지표 없이도 판정해야 한다
<!-- id: liveops.plan -->
<!-- entities: Profile, LiveopsPlan, Metrics -->
<!-- enforced: plugins/nereus-game/lib/liveops-plan.mjs -->
<!-- invariant: 실측 지표가 없다고 게이트가 꺼지지 않는다. 지표가 필요한 항목만 unmeasured 로 보고한다 -->

시스템은 라이브옵스 계획에서 이벤트 구간 겹침, 경제 싱크/소스 비율, 리텐션 곡선 형태,
이벤트별 롤백 경로 선언을 검사해야 한다. 실측 지표는 선택 인자로 받고,
주어지지 않으면 지표가 필요한 항목만 `unmeasured` 로 남긴다.

#### Scenario: 이벤트 구간 겹침
- **WHEN** 두 이벤트의 `[start, end)` 구간이 겹친다
- **THEN** 위반에 두 이벤트 이름과 함께 `overlap` 이 들어 있다

#### Scenario: 경제가 싱크 없이 소스만 있다
- **WHEN** 선언된 sink 합이 0 이고 source 합이 0 보다 크다
- **THEN** 위반에 `no-sink` 가 들어 있다

#### Scenario: 리텐션 가정이 단조 감소가 아니다
- **WHEN** 선언된 리텐션이 D1 < D7 처럼 뒤로 갈수록 올라간다
- **THEN** 위반에 `retention-shape` 가 들어 있다

#### Scenario: 롤백 경로 없음
- **WHEN** 어떤 이벤트에 `rollback` 선언이 없다
- **THEN** 위반에 그 이벤트 이름과 함께 `no-rollback` 이 들어 있다

#### Scenario: 지표 미주입
- **WHEN** `metrics` 인자가 주어지지 않았다
- **THEN** 결과의 `unmeasured` 에 `retention-actual` 이 들어 있고, 나머지 항목은 정상 판정된다

#### Scenario: 지표 주입
- **WHEN** `metrics` 에 실측 리텐션이 주어지고 가정과의 편차가 프로파일의 허용치를 넘는다
- **THEN** 위반에 `retention-drift` 가 들어 있고 `unmeasured` 는 비어 있다

### Requirement: 새 도메인 스킬이 라우터에 실제로 배선되어야 한다
<!-- id: liveops.routes -->
<!-- entities: Plugin, Route -->
<!-- enforced: plugins/nereus-game/nereus-extension.json -->

`sound` · `liveops` · `localization` 세 스킬은 `nereus-extension.json` 의 routes 에 선언되고,
선언된 각 route 의 `skill` 에 대응하는 `SKILL.md` 가 실재해야 한다.

#### Scenario: 라우트와 스킬의 실재 대응
- **WHEN** routes 를 훑는다
- **THEN** 모든 route 의 skill 에 대응하는 `skills/<name>/SKILL.md` 가 존재한다

#### Scenario: 프로세스 수준 확인
- **WHEN** 실제 형태의 설치 기록으로 코어 라우터를 자식 프로세스로 돌린다
- **THEN** 세 스킬이 라우팅 후보에 나타난다

### Requirement: 임팩트 예산을 수치로 판정해야 한다
<!-- id: impact.budget -->
<!-- entities: Profile, ImpactPlan -->
<!-- enforced: plugins/nereus-game/lib/impact-budget.mjs -->
<!-- invariant: 프로파일에 impact 기준이 없으면 통과시키지 않고 no-baseline 으로 보고한다 -->

시스템은 임팩트 계획을 장르 프로파일의 `impact` 기준과 대조해 위반 목록을 돌려주어야 한다.
히트스톱은 개별 길이가 아니라 **초당 누적 정지 시간**으로, 스크린셰이크는 **동시 활성 진폭의 합**으로
판정한다. 파티클 동시 수, 입력 버퍼 하한, 피드백 층 수, 모션 감소 대체 선언도 함께 본다.

#### Scenario: 히트스톱 누적 초과
- **WHEN** 큐들의 `hitstopMs × hitsPerSecond` 합이 프로파일의 `maxFrozenMsPerSec` 를 넘는다
- **THEN** 위반에 `hitstop-budget` 이 들어 있다

#### Scenario: 개별 히트스톱은 짧지만 합이 넘는다
- **WHEN** 각 큐의 히트스톱이 상한 미만이지만 합이 `maxFrozenMsPerSec` 를 넘는다
- **THEN** 위반에 `hitstop-budget` 이 들어 있다

#### Scenario: 동시 셰이크 진폭 합 초과
- **WHEN** 동시에 활성될 수 있는 셰이크의 진폭 합이 프로파일의 `maxShakeAmplitude` 를 넘는다
- **THEN** 위반에 `shake-amplitude` 가 들어 있다

#### Scenario: 파티클 동시 수 초과
- **WHEN** 계획의 `maxParticles` 가 프로파일의 `maxParticles` 를 넘는다
- **THEN** 위반에 `particle-budget` 이 들어 있다

#### Scenario: 피드백 층이 하나뿐
- **WHEN** 어떤 큐가 시각·청각·촉각 중 한 층만 갖는다
- **THEN** 위반에 그 큐 이름과 함께 `single-channel` 이 들어 있다

#### Scenario: 모션 감소 대체 미선언
- **WHEN** 셰이크를 쓰는 큐에 `reducedMotion` 대체 선언이 없다
- **THEN** 위반에 그 큐 이름과 함께 `no-reduced-motion` 이 들어 있다

#### Scenario: 입력 버퍼가 하한 미만
- **WHEN** 계획의 `inputBufferMs` 가 프로파일의 `minInputBufferMs` 미만이다
- **THEN** 위반에 `input-buffer` 가 들어 있다

#### Scenario: 프로파일에 기준이 없음
- **WHEN** 장르 프로파일에 `impact` 키가 없다
- **THEN** 통과가 아니라 `no-baseline` 을 돌려준다

### Requirement: 임팩트 큐는 사운드 큐를 참조해야 한다
<!-- id: impact.avSync -->
<!-- entities: ImpactPlan, SoundPlan -->
<!-- enforced: plugins/nereus-game/lib/impact-budget.mjs -->
<!-- invariant: 사운드 큐 목록이 없다고 검사가 통째로 꺼지지 않는다. 그 항목만 unmeasured 로 남긴다 -->

시스템은 임팩트 큐가 참조하는 사운드 큐 이름이 실제 사운드 계획에 있는지 교차 검증해야 한다.
사운드 큐 목록이 주어지지 않으면 그 항목만 `unmeasured` 로 남기고 나머지는 그대로 판정한다.

#### Scenario: 없는 사운드 큐를 참조
- **WHEN** 임팩트 큐의 `sound` 가 주어진 사운드 큐 목록에 없다
- **THEN** 위반에 그 큐 이름과 함께 `sound-missing` 이 들어 있다

#### Scenario: 소리 없는 이펙트
- **WHEN** 임팩트 큐에 `sound` 선언 자체가 없다
- **THEN** 위반에 그 큐 이름과 함께 `sound-missing` 이 들어 있다

#### Scenario: 사운드 계획 미주입
- **WHEN** `soundCues` 인자가 주어지지 않았다
- **THEN** 결과의 `unmeasured` 에 `sound-cross-check` 가 들어 있고, 예산 항목은 정상 판정된다

#### Scenario: 교차 검증 통과
- **WHEN** 모든 임팩트 큐의 `sound` 가 사운드 큐 목록 안에 있다
- **THEN** `sound-missing` 위반이 없고 `unmeasured` 는 비어 있다

### Requirement: 유료 확률 아이템의 확률 공개를 판정해야 한다
<!-- id: compliance.paidRandom -->
<!-- entities: Policy, RandomBox, Market -->
<!-- enforced: plugins/nereus-game/lib/compliance-check.mjs -->
<!-- invariant: 이 검사기는 장르 프로파일을 받지 않는다. 법적 요건을 장르 설정으로 두면 설정으로 끌 수 있다 -->

시스템은 유료 확률 아이템의 결과 선언, 확률 합, 구매 전 공개, 시장별 공개 표면을 판정해야 한다.
돈을 쓰지 않고 얻는 랜덤 보상은 검사 대상이 아니다.

#### Scenario: 확률 합이 100이 아님
- **WHEN** 유료 상자 결과들의 확률 합이 100 이 아니고 반올림 면책 문구도 없다
- **THEN** 위반에 그 상자 이름과 함께 `odds-sum` 이 들어 있다

#### Scenario: 부동소수점 오차는 위반이 아니다
- **WHEN** 확률이 `33.33 · 33.33 · 33.34` 처럼 더해서 100 이 되지만 부동소수점 오차가 난다
- **THEN** `odds-sum` 위반이 없다

#### Scenario: 소수 4자리 이상 + 면책 문구
- **WHEN** 확률에 소수 4자리 이상이 쓰이고 합이 정확히 100 이 아니지만 면책 문구가 선언됐다
- **THEN** `odds-sum` 위반이 없다

#### Scenario: 결과 미선언
- **WHEN** 유료 상자에 결과 목록이 비어 있다
- **THEN** 위반에 `no-outcomes` 가 들어 있다

#### Scenario: 구매 전 공개 아님
- **WHEN** 유료 상자의 구매 전 공개 선언이 없다
- **THEN** 위반에 `odds-undisclosed` 가 들어 있다

#### Scenario: 한국 시장의 공개 표면 부족
- **WHEN** 대상 시장에 `KR` 이 있는데 공개 표면에 광고가 빠져 있다
- **THEN** 위반에 그 상자와 함께 `disclosure-surface` 가 들어 있다

#### Scenario: 무료 랜덤은 검사하지 않는다
- **WHEN** 상자가 유료가 아니고 확률도 결과도 선언되지 않았다
- **THEN** 그 상자에 대한 위반이 없다

### Requirement: 확률 변동 요소와 금지 지역 대체 경로를 판정해야 한다
<!-- id: compliance.oddsModifiers -->
<!-- entities: Policy, RandomBox, LuckItem -->
<!-- enforced: plugins/nereus-game/lib/compliance-check.mjs -->
<!-- invariant: 유료 확률 아이템이 하나라도 있으면 금지 지역 대체 경로 선언이 필요하다 -->

시스템은 확률을 바꾸는 아이템의 수치 설명과 동적 갱신 선언, 1회성 결과의 남은 확률 갱신,
그리고 `ArePaidRandomItemsRestricted` 대체 경로 선언을 판정해야 한다.

#### Scenario: 럭 아이템의 영향이 수치로 설명되지 않음
- **WHEN** 확률을 올리는 아이템에 수치 설명이 없다
- **THEN** 위반에 그 아이템 이름과 함께 `luck-effect-unexplained` 가 들어 있다

#### Scenario: 럭 아이템의 동적 갱신 미선언
- **WHEN** 확률을 올리는 아이템에 활성 중 동적 갱신 선언이 없다
- **THEN** 위반에 그 아이템 이름과 함께 `luck-no-dynamic-update` 가 들어 있다

#### Scenario: 럭 아이템이 없는 상자를 가리킴
- **WHEN** 확률을 올리는 아이템이 선언되지 않은 상자를 대상으로 삼는다
- **THEN** 위반에 그 아이템 이름과 함께 `luck-target-missing` 이 들어 있다

#### Scenario: 1회성 결과의 남은 확률 갱신 미선언
- **WHEN** 상자에 1회만 얻을 수 있는 결과가 있는데 남은 확률 갱신 선언이 없다
- **THEN** 위반에 그 상자와 함께 `unique-no-remaining-odds` 가 들어 있다

#### Scenario: 금지 지역 대체 경로 없음
- **WHEN** 유료 확률 아이템이 있는데 제한 지역 대체 경로가 선언되지 않았다
- **THEN** 위반에 `no-restricted-fallback` 이 들어 있다

#### Scenario: 유료 확률 아이템이 없으면 대체 경로도 필요 없다
- **WHEN** 유료 확률 아이템이 하나도 없다
- **THEN** `no-restricted-fallback` 위반이 없다

### Requirement: 범위와 모델을 보고 트랙을 추천해야 한다
<!-- id: track.recommend -->
<!-- entities: Tracks, Scope, RevenueModel -->
<!-- enforced: plugins/nereus-game/lib/track-advisor.mjs -->
<!-- invariant: 추천은 게이트가 아니다. 근거를 내고 판단은 사용자가 한다 -->

시스템은 산출물에서 읽은 규모와 선언받은 모델을 받아 `many` 또는 `deep` 을 추천하고
그 근거를 함께 돌려주어야 한다. 깊게를 강제하는 조건이 하나라도 걸리면 `deep` 이고,
아무것도 걸리지 않을 때만 규모로 판정한다.

#### Scenario: 로블록스는 깊게가 강제된다
- **WHEN** 플랫폼이 로블록스다
- **THEN** 추천이 `deep` 이고 근거에 `platform-roblox` 가 들어 있다

#### Scenario: IAP 수익 모델은 깊게가 강제된다
- **WHEN** 수익 모델이 IAP 다
- **THEN** 추천이 `deep` 이고 근거에 `revenue-iap` 가 들어 있다

#### Scenario: 라이브 이벤트 계획은 깊게가 강제된다
- **WHEN** 라이브 이벤트 계획이 있다
- **THEN** 추천이 `deep` 이고 근거에 `live-events` 가 들어 있다

#### Scenario: 상태 유지 멀티플레이어는 깊게가 강제된다
- **WHEN** 상태를 유지하는 멀티플레이어다
- **THEN** 추천이 `deep` 이고 근거에 `persistent-multiplayer` 가 들어 있다

#### Scenario: 강제 조건이 없고 규모가 작으면 다작이다
- **WHEN** 강제 조건이 하나도 없고 태스크 수가 임계 이하다
- **THEN** 추천이 `many` 다

#### Scenario: 강제 조건이 없어도 규모가 크면 다작이 아니다
- **WHEN** 강제 조건이 없지만 태스크 수가 임계를 넘는다
- **THEN** 추천이 `deep` 이고 근거에 `scope-exceeds-many` 가 들어 있다

#### Scenario: 규모 판정이 추정임을 표시한다
- **WHEN** 규모로 판정한 근거가 결과에 들어간다
- **THEN** 그 근거에 추정 표시가 붙어 있다

#### Scenario: 알 수 없는 플랫폼은 던진다
- **WHEN** `tracks.json` 에 없는 플랫폼을 준다
- **THEN** 기본값으로 떨어지지 않고 예외를 던진다

#### Scenario: 알 수 없는 수익 모델은 던진다
- **WHEN** `tracks.json` 에 없는 수익 모델을 준다
- **THEN** 기본값으로 떨어지지 않고 예외를 던진다

### Requirement: 모델과 범위의 불일치를 추천과 독립적으로 보고해야 한다
<!-- id: track.mismatch -->
<!-- entities: Tracks, Scope, RevenueModel -->
<!-- enforced: plugins/nereus-game/lib/track-advisor.mjs -->
<!-- invariant: 불일치는 추천과 독립이다. deep 추천이어도 모순은 모순이다 -->

시스템은 수익 모델과 운영 계획이 서로 모순되는 상태, 그리고 규모가 트랙과 어긋나는 상태를
추천과 별도로 보고해야 한다.

#### Scenario: 유료 단품인데 라이브 이벤트가 있다
- **WHEN** 수익 모델이 유료 단품인데 라이브 이벤트 계획이 있다
- **THEN** 불일치에 `premium-with-live-events` 가 들어 있다

#### Scenario: 모순은 deep 추천에서도 보고된다
- **WHEN** 위와 같은 상태이고 추천이 `deep` 으로 나온다
- **THEN** 추천과 무관하게 불일치가 그대로 보고된다

#### Scenario: 규모 초과는 불일치로도 보고된다
- **WHEN** 강제 조건이 없는데 태스크 수가 다작 임계를 넘는다
- **THEN** 불일치에 `scope-over-budget` 이 들어 있고 임계값과 실제값이 함께 나온다

#### Scenario: 정합하면 불일치가 없다
- **WHEN** 유료 단품 · 싱글플레이 · 라이브 이벤트 없음 · 규모가 임계 이하다
- **THEN** 불일치가 비어 있다

### Requirement: 태스크 파일에서 규모를 셀 수 있어야 한다
<!-- id: track.scope -->
<!-- entities: Scope -->
<!-- enforced: plugins/nereus-game/lib/track-advisor.mjs -->

시스템은 tasks 파일 내용에서 태스크 수와 `[flow]` 태스크 수를 세어야 한다.
규모를 사람이 입력하게 하면 추측이 들어간다 — 산출물에 이미 있는 값이다.

#### Scenario: 완료·미완료 태스크를 모두 센다
- **WHEN** tasks 내용에 미완료와 완료 태스크가 섞여 있다
- **THEN** 둘을 합한 수가 태스크 수다

#### Scenario: flow 태스크를 따로 센다
- **WHEN** 일부 태스크에 `[flow]` 태그가 있다
- **THEN** 그 수가 flow 수로 따로 나온다

#### Scenario: 빈 내용
- **WHEN** tasks 내용이 비어 있다
- **THEN** 태스크 수가 0 이다

### Requirement: 규모 계수는 태스크 형식을 못 알아본 것과 태스크가 없는 것을 구분해야 한다
<!-- id: track.scopeMatched -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/track-advisor.test.ts -->

`countScope` 는 spec-kit 형식(`- [x] T001 설명`)과 nereus:spec 형식(`- [ ] T1. 설명`)을
모두 세어야 하며, 어느 형식으로 셌는지를 `matched` 로 함께 내야 한다.
어떤 형식으로도 태스크를 찾지 못하면 `matched` 는 `null` 이어야 한다.

실측: ToonTone 의 spec-kit `tasks.md` 에 태스크 188개가 있었으나 0개로 셌다.
정규식이 번호 뒤 마침표를 요구했기 때문이다. `nereus:spec` 은 greenfield 에 spec-kit 을 쓴다고
선언하면서 계수기는 자기 형식만 읽었다. 결과가 에러가 아니라 조용히 뒤집혔다 —
다작 임계 24개를 7.8배 넘는 프로젝트가 근거 0건의 `many` 로 추천되었다.

#### Scenario: spec-kit 형식
- **WHEN** `- [x] T001 Flutter 프로젝트를 저장소 루트에 생성한다` 를 포함한 tasks 를 센다
- **THEN** `tasks` 가 1 이고 `matched` 가 `"spec-kit"` 이다

#### Scenario: nereus:spec 형식
- **WHEN** `- [ ] T1. 무언가를 한다` 를 포함한 tasks 를 센다
- **THEN** `tasks` 가 1 이고 `matched` 가 `"nereus"` 이다

#### Scenario: 알 수 없는 형식
- **WHEN** 체크박스는 있으나 어떤 태스크 형식과도 맞지 않는 tasks 를 센다
- **THEN** `tasks` 가 0 이고 `matched` 가 `null` 이며 `checkboxes` 가 체크박스 총수다

#### Scenario: 태스크 형식을 못 알아봤을 때의 추천
- **WHEN** `matched` 가 `null` 인 scope 로 트랙을 추천한다
- **THEN** 규모 임계 비교를 하지 않고 `reasons` 에 `scope-unknown` 을 싣는다

### Requirement: 계층 경계를 기계적으로 검사할 수 있어야 한다
<!-- id: craft.purity -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/purity-check.test.ts -->

시스템은 계층 선언(`{ layer, forbid, why }`)과 소스를 받아, 각 계층의 파일에
금지 문자열이 나타나면 위반으로 보고해야 한다. 계층 판정은 파일 경로 접두사로 한다.

`roblox` 와 `unity` 스킬이 모두 "로직을 엔진에서 떼어내는 설계가 곧 1단 커버리지"라고
적어놓고 떼는 방법을 비워두었다. 경계는 선언하는 것만으로는 유지되지 않는다 —
당장은 언제나 불편하고 이득은 나중에 오므로 사람의 주의력에 맡기면 무너진다.

#### Scenario: 순수 계층이 엔진을 import 한다
- **WHEN** `core` 계층 파일에 `package:flutter/material.dart` import 가 있다
- **THEN** 위반 코드 `layer-import` 와 파일·줄·금지 문자열이 나온다

#### Scenario: 위반에 이유가 따라온다
- **WHEN** 위반이 하나라도 나온다
- **THEN** 각 위반에 그 계층 선언의 `why` 가 실려 있다

#### Scenario: 이유 없는 경계는 받지 않는다
- **WHEN** `why` 가 없는 계층 선언을 준다
- **THEN** 던진다

#### Scenario: 다른 계층은 검사하지 않는다
- **WHEN** `features` 계층 파일이 `package:flutter/material.dart` 를 import 한다
- **THEN** `core` 선언만 있으면 위반이 없다

#### Scenario: 엔진을 몰라야 한다
- **WHEN** Luau 프로젝트의 선언으로 `game:GetService` 를 금지한다
- **THEN** 같은 검사기가 그 문자열로 위반을 낸다

### Requirement: 계층 경계 기본값은 엔진별 데이터여야 한다
<!-- id: craft.layersAreData -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/purity-check.test.ts -->

엔진별 기본 경계는 `layers.json` 에 데이터로 있어야 하며, 검사기 코드는 계층 이름도
금지 문자열도 알지 않아야 한다. 스택이 늘 때 lib 을 고치게 되면 확장이 코드가 된다.

#### Scenario: 선언된 엔진
- **WHEN** `layers.json` 에서 `flutter` 의 경계를 로드한다
- **THEN** `core` 계층이 있고 `package:flutter/` 를 금지하며 `why` 가 비어 있지 않다

#### Scenario: 알 수 없는 엔진
- **WHEN** `layers.json` 에 없는 엔진의 경계를 요청한다
- **THEN** 기본값으로 떨어지지 않고 던진다

### Requirement: 플레이버 패리티를 검사할 수 있어야 한다
<!-- id: craft.flavorParity -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/parity-check.test.ts -->

시스템은 소스에서 플레이버 식별자로 동작이 갈리는 분기를 찾아 위반으로 보고해야 한다.
다작은 "게임을 여러 개 만든다"가 아니라 한 코드베이스의 한계 비용을 0 에 붙여두는 것이고,
그것을 무너뜨리는 것이 코드 분기다. `track` 스킬은 트랙을 추천만 하고 이 규율이 없었다.

#### Scenario: 플레이버 분기
- **WHEN** 소스에 `if (flavor == "skz")` 가 있다
- **THEN** 위반 코드 `flavor-branch` 와 파일·줄이 나온다

#### Scenario: 식별자를 다루는 것 자체는 위반이 아니다
- **WHEN** 소스에 `final id = config.flavorId;` 가 있다
- **THEN** 위반이 없다

#### Scenario: 식별자 이름은 데이터다
- **WHEN** `identifiers` 로 `["variant"]` 만 준다
- **THEN** `variant == "a"` 는 잡히고 `flavor == "a"` 는 잡히지 않는다

#### Scenario: switch 분기
- **WHEN** 소스에 `switch (flavor) {` 가 있다
- **THEN** 위반으로 보고한다

### Requirement: 패리티 검사는 플레이버가 없으면 해당 없음으로 보고해야 한다
<!-- id: craft.parityNotApplicable -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/parity-check.test.ts -->

`flavors` 가 비어 있으면 위반 없음이 아니라 `applicable: false` 와 이유를 내야 한다.
깊게 트랙에는 플레이버라는 개념이 없다. "검사해서 깨끗함"과 "검사 대상이 아님"은 다른 상태이며,
둘을 같게 보고하면 검사되지 않은 것이 통과로 읽힌다.

#### Scenario: 플레이버 없음
- **WHEN** `flavors` 가 비어 있는 상태로 검사한다
- **THEN** `applicable` 이 `false` 이고 이유가 실려 있으며 위반이 비어 있다

#### Scenario: 플레이버 있음
- **WHEN** `flavors` 에 둘 이상이 있다
- **THEN** `applicable` 이 `true` 다

### Requirement: 제작 층 스킬과 담당 에이전트가 있어야 한다
<!-- id: craft.skillAndAgent -->
<!-- entities: Skill, Agent -->
<!-- enforced: tests/smoke/game-domain.test.ts -->

`craft` 스킬과 `gameplay-engineer` 에이전트가 존재해야 하고, `craft` 스킬 본문은
엔진 고유 토큰을 담지 않아야 한다. 에이전트 5종이 전부 디자인 산출물을 내고
게임플레이 코드를 짜는 주체가 없었다.

#### Scenario: 스킬 실재
- **WHEN** `craft` 라우트를 따라간다
- **THEN** `skills/craft/SKILL.md` 가 존재한다

#### Scenario: 에이전트 실재
- **WHEN** `agents/` 를 본다
- **THEN** `gameplay-engineer.md` 가 존재한다

#### Scenario: 엔진 불가지론
- **WHEN** `craft` 스킬 본문을 검사한다
- **THEN** `MonoBehaviour` · `UnityEngine` · `game.Players` · `:GetService` 가 없다

### Requirement: 새 검사기는 프로세스 진입점으로 돌아야 한다
<!-- id: craft.cliEntry -->
<!-- entities: Checker -->
<!-- enforced: tests/smoke/craft-rig.test.ts -->

`purity-check` 와 `parity-check` 는 stdin 으로 JSON 을 받아 stdout 으로 결과를 내는
프로세스로 동작해야 하며, 깨진 입력에는 스택트레이스 없이 사유만 내고 0 이 아닌 코드로 끝나야 한다.
픽스처 초록으로 4사이클을 보낸 뒤 리그를 만들자마자 치명적 결함이 나왔다.

#### Scenario: purity 진입점
- **WHEN** 계층 위반이 있는 입력을 프로세스로 넣는다
- **THEN** stdout 의 JSON 에 `layer-import` 위반이 있다

#### Scenario: parity 진입점
- **WHEN** 플레이버 분기가 있는 입력을 프로세스로 넣는다
- **THEN** stdout 의 JSON 에 `flavor-branch` 위반이 있다

#### Scenario: 깨진 입력
- **WHEN** JSON 이 아닌 입력을 넣는다
- **THEN** 0 이 아닌 코드로 끝나고 stderr 에 스택트레이스가 없다

### Requirement: Flutter 게임 프로젝트의 사실을 한 번에 모을 수 있어야 한다
<!-- id: flutter.detect -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/flutter-stack.test.ts -->

`detectFlutterGame` 은 프로젝트 루트에서 테스트 러너 · Flame 유무 · 플레이버 목록 ·
적용할 계층 경계를 모아 내야 한다. 앞 두 사이클에서 이 입력을 손으로 만들었고,
손으로 만드는 입력은 프로젝트마다 다시 만들어야 하며 틀려도 아무도 모른다.

#### Scenario: Flutter 프로젝트가 아니다
- **WHEN** `pubspec.yaml` 이 없는 디렉터리를 준다
- **THEN** `null` 을 낸다

#### Scenario: 테스트 러너
- **WHEN** `pubspec.yaml` 에 `flutter_test` 가 있다
- **THEN** `runner` 가 `flutter_test` 이고 `command` 가 `flutter test` 다

#### Scenario: Flame 있음
- **WHEN** `pubspec.yaml` 의 dependencies 에 `flame` 이 있다
- **THEN** `flame.present` 가 `true` 이고 선언된 제약이 실려 있다

#### Scenario: Flame 없음은 결함이 아니다
- **WHEN** `flame` 의존이 없다
- **THEN** `flame.present` 가 `false` 이고 위반이 아니다

#### Scenario: 계층 경계를 같이 낸다
- **WHEN** 감지에 성공한다
- **THEN** `layers` 에 flutter 계층 경계가 실려 있어 `purity-check` 에 그대로 넘길 수 있다

### Requirement: 플레이버는 소스 세트 디렉터리에서 읽어야 한다
<!-- id: flutter.flavors -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/flutter-stack.test.ts -->

플레이버 목록은 `android/app/src/` 의 디렉터리에서 읽고, 빌드 타입은 제외해야 한다.
제외 목록은 데이터여야 한다. Gradle 이 그 디렉터리를 스캔해 productFlavor 를 동적 생성하는
프로젝트에서는 `build.gradle` 에 이름이 하나도 적혀 있지 않다.

#### Scenario: 소스 세트에서 읽는다
- **WHEN** `android/app/src/` 에 `main` · `debug` · `profile` · `flag` · `art` 가 있다
- **THEN** `flavors` 가 `["art", "flag"]` 다

#### Scenario: 못 찾으면 빈 배열이 아니라 null 이다
- **WHEN** `android/app/src/` 가 없다
- **THEN** `flavors` 가 `null` 이고 그 이유가 `notes` 에 실린다

#### Scenario: 제외 목록은 데이터다
- **WHEN** `buildTypes` 로 `["main"]` 만 준다
- **THEN** `debug` 와 `profile` 이 플레이버로 나온다

### Requirement: Flutter 스택 스킬이 있어야 한다
<!-- id: flutter.skill -->
<!-- entities: Skill -->
<!-- enforced: tests/smoke/game-domain.test.ts -->

`flutter` 스킬이 존재하고 자기 어댑터를 가리켜야 한다. 검증 대상이 Flutter 폰게임인데
스택 스킬이 없어 하네스가 그 프로젝트에 정식으로 붙지 못했다.

#### Scenario: 스킬과 어댑터
- **WHEN** `flutter` 스킬 본문을 읽는다
- **THEN** `flutter-stack.mjs` 와 `detectFlutterGame` 을 가리킨다

#### Scenario: 스택을 다시 선언하지 않는다
- **WHEN** `nereus-extension.json` 의 `stacks` 를 본다
- **THEN** `flutter` 항목이 없다 — 코어가 이미 판정한다

### Requirement: 원격 설정 키는 전부 분류되어야 한다
<!-- id: remoteConfig.union -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/remote-config-check.test.ts -->

선언한 전체 키는 분류 집합들의 합집합과 정확히 같아야 하며, 어긋나는 방향마다 다른 코드로
보고해야 한다. 분류되지 않은 키는 어떤 폴백이 적용될지 아무도 모르는 키다.

#### Scenario: 분류 누락
- **WHEN** 선언된 키가 어느 분류에도 없다
- **THEN** 위반 코드 `unclassified` 와 그 키가 나온다

#### Scenario: 유령 키
- **WHEN** 분류에 있는 키가 선언에 없다
- **THEN** 위반 코드 `phantom` 과 그 키가 나온다

#### Scenario: 분류가 겹친다
- **WHEN** 한 키가 두 분류에 있다
- **THEN** 위반 코드 `multi-class` 와 겹친 분류들이 나온다

#### Scenario: 일치하면 깨끗하다
- **WHEN** 선언과 합집합이 정확히 같고 겹침이 없다
- **THEN** 이 세 코드의 위반이 없다

### Requirement: 번들 기본값은 하위 폴백을 죽이지 않아야 한다
<!-- id: remoteConfig.bundleSafe -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/remote-config-check.test.ts -->

`bundleSafe` 가 아닌 분류의 키가 번들 기본값에 있으면 위반으로 보고해야 한다.
번들 기본값이 있는 키는 원격에 값이 없어도 "설정됨"으로 판정되어 그 아래 폴백 계층이
조용히 죽는다. 실제로 이 사고로 접이식 배너가 전 등급 영구 OFF 가 된 이력이 있다.
에러도 로그도 없이 몇 주 동안 수익이 새므로, 검사로 잡지 못하면 사람은 못 잡는다.

#### Scenario: 하위 계층이 결정하는 키가 번들에 있다
- **WHEN** `bundleSafe: false` 분류의 키가 `bundleDefaults` 에 있다
- **THEN** 위반 코드 `bundle-unsafe` 와 그 분류의 `why` 가 나온다

#### Scenario: 안전한 키는 번들에 있어도 된다
- **WHEN** `bundleSafe: true` 분류의 키만 `bundleDefaults` 에 있다
- **THEN** `bundle-unsafe` 위반이 없다

#### Scenario: 심각도를 나눈다
- **WHEN** `bundle-unsafe` 와 `unclassified` 가 같이 나온다
- **THEN** `bundle-unsafe` 의 `severity` 가 `incident` 이고 나머지는 `trust` 다

### Requirement: 분류 체계는 데이터여야 한다
<!-- id: remoteConfig.classesAreData -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/remote-config-check.test.ts -->

기본 분류 체계는 `remote-config.json` 에 있어야 하고, 각 분류는 `bundleSafe` 와 `why` 를
가져야 하며, 호출자가 덮어쓸 수 있어야 한다. 분류 이름은 제품마다 다르다 —
검사기가 알면 제품마다 lib 이 하나씩 는다.

#### Scenario: 기본 체계
- **WHEN** `remote-config.json` 의 분류를 로드한다
- **THEN** 분류가 둘 이상이고 각각 `bundleSafe` 와 비어 있지 않은 `why` 를 갖는다

#### Scenario: 이유 없는 분류는 받지 않는다
- **WHEN** `why` 가 없는 분류를 준다
- **THEN** 던진다

#### Scenario: 덮어쓰기
- **WHEN** 호출자가 자기 분류 체계를 준다
- **THEN** 기본 체계 대신 그것으로 판정한다

### Requirement: 키 이름 규칙을 검사해야 한다
<!-- id: remoteConfig.keyPattern -->
<!-- entities: Checker -->
<!-- enforced: tests/lib/remote-config-check.test.ts -->

키 이름이 선언된 패턴에 맞지 않으면 위반으로 보고해야 하며, 패턴은 데이터로 받아야 한다.
키는 원격 콘솔에서 사람이 손으로 치는 문자열이라 오타가 새 키를 만들고,
새 키는 조용히 기본값으로 떨어진다 — 컴파일러도 테스트도 안 잡는다.

#### Scenario: 규칙 위반
- **WHEN** 키가 `adInterstitialFrequency` 처럼 기본 패턴에 안 맞는다
- **THEN** 위반 코드 `key-pattern` 이 나온다

#### Scenario: 패턴은 데이터다
- **WHEN** `keyPattern` 으로 다른 정규식을 준다
- **THEN** 그 패턴으로 판정한다

### Requirement: 증분·방치형 페이싱을 수치로 판정해야 한다
<!-- id: pacing.check -->
<!-- entities: Profile, Economy -->
<!-- enforced: plugins/nereus-game/lib/economy-curve.mjs -->

시스템은 업그레이드 가격 곡선·환생·오프라인 수익 설정을 받아 장르 프로파일의 `pacing` 기준으로 판정해야 한다.
환생 대기 비율은 수입에 무관하게 `r·m_k/m_{k+1}` 로 정해지므로 수입 없이도 판정할 수 있다.

#### Scenario: 환생이 갈수록 크게 느려진다
- **WHEN** 연속 환생 대기 비율이 기준 상한을 넘는다
- **THEN** `rebirth-ratio` 위반에 그 환생 번호와 비율을 싣는다

#### Scenario: 여러 번 사는 업그레이드의 가파른 성장
- **WHEN** 최대 레벨이 기준 이상인 업그레이드의 성장 계수가 기준을 넘는다
- **THEN** `steep-growth` 위반을 낸다

#### Scenario: 기준 없음
- **WHEN** 프로파일에 `pacing` 이 없다
- **THEN** `no-baseline` 위반을 내고 통과시키지 않는다

#### Scenario: 설정 일부 없음
- **WHEN** 설정에 환생이나 오프라인이 없다
- **THEN** 그 축을 통과로 판정하지 않고 `unmeasured` 에 싣는다

### Requirement: 퍼즐 판을 기계적으로 검증해야 한다
<!-- id: puzzle.board -->
<!-- entities: Board -->
<!-- enforced: plugins/nereus-game/lib/puzzle-board.mjs -->

매치-3 판은 시작 시 매치가 없고 둘 수 있는 수가 있어야 한다. 슬라이딩 퍼즐은 패리티상 풀 수 있어야 한다.

#### Scenario: 시작부터 매치
- **WHEN** 매치-3 판에 같은 조각 3개 연속이 있다
- **THEN** `initial-match` 위반을 낸다

#### Scenario: 데드락
- **WHEN** 인접 교환 어느 것도 매치를 만들지 않는다
- **THEN** `deadlock` 위반을 낸다

#### Scenario: 풀 수 없는 슬라이딩 판
- **WHEN** 슬라이딩 판의 반전 수 패리티가 풀이 불가능하다
- **THEN** `unsolvable-parity` 위반을 낸다

### Requirement: 세이브 설계의 소실 경로를 판정해야 한다
<!-- id: save.check -->
<!-- entities: SavePlan -->
<!-- enforced: plugins/nereus-game/lib/save-check.mjs -->

세이브 계획에 버전 필드·연속된 마이그레이션 체인·원자적 쓰기·백업·분리된 자동저장 슬롯·새 버전 거부·버전별 회귀 표본이 있어야 한다.
소실은 되돌릴 수 없으므로 하나라도 빠지면 위반이다.

#### Scenario: 마이그레이션 구멍
- **WHEN** 현재 버전이 3인데 1→2 마이그레이션만 있다
- **THEN** `migration-gap` 위반에 빠진 버전 2를 싣는다

#### Scenario: 제자리 쓰기
- **WHEN** 쓰기 방식이 원자적 교체가 아니다
- **THEN** `in-place-write` 위반을 낸다

### Requirement: 프레임 예산을 측정치로 판정해야 한다
<!-- id: perf.frameBudget -->
<!-- entities: FrameSamples -->
<!-- enforced: plugins/nereus-game/lib/frame-budget.mjs -->

목표 FPS 와 프레임 시간 표본으로 p95 예산 초과·히치 비율·발열 저하·프레임당 GC 할당을 판정해야 한다.
에디터·디버그 빌드나 대상 기기가 아닌 측정은 위반이 없어도 통과로 내지 않는다.

#### Scenario: 에디터 측정
- **WHEN** 표본이 에디터에서 측정됐다
- **THEN** `evidence` 가 false 이고 `pass` 가 false 다

#### Scenario: 히치
- **WHEN** 예산의 2배를 넘는 프레임이 1%를 넘는다
- **THEN** `hitch-rate` 위반을 낸다

### Requirement: 이식한 자료는 출처와 라이선스를 지켜야 한다
<!-- id: port.attribution -->
<!-- entities: Plugin -->
<!-- enforced: tests/lib/game-packaging.test.ts -->

Apache-2.0 자료를 옮긴 플러그인은 NOTICE 에 출처·원본 NOTICE 문구·수정 사실을 적고 라이선스 전문을 동봉해야 한다.

#### Scenario: NOTICE
- **WHEN** NOTICE 를 읽는다
- **THEN** `awesome-gamedev-agent-skills` 와 `Apache License, Version 2.0` 이 있고 `LICENSES/Apache-2.0.txt` 가 존재한다

### Requirement: 캐주얼 퍼즐 재시도 경제를 시드 고정으로 재야 한다
<!-- id: balanceSim.retry -->
<!-- entities: Profile, Economy, Level -->
<!-- enforced: plugins/nereus-game/lib/retry-economy.mjs, plugins/nereus-game/lib/seeded-random.mjs -->

시스템은 이동 수 제한 레벨 배열(`name`·`id?`·`moves`·`goal`·`progress`·`tier?`)과 선택 입력 `lives`·`continueOffer`·`seed`(기본 1)를 받아
레벨마다 판 `trials` 개를 시드 고정으로 돌리고 레벨마다 다음 지표를 내야 한다.
판 하나는 레벨의 기본 난수열에서 정확히 `moves` 개의 진척을 `[min,max]` 균등분포로 뽑아 더하고, 합이 `goal − 1e-9` 이상이면 클리어다.
실패한 판은 `continueOffer` 가 있으면 별도 이어하기 난수열에서 `continueOffer.moves` 개를 더 뽑아 이어 간다(판당 한 번).
p 는 이어하기 없이 클리어한 판의 비율, q 는 실패한 판 중 이어하기로 클리어한 비율, σ = √(p(1−p)/trials) 다.

- `firstTryWinRate` = p
- `cumulativeWinRate` = 1 − (1−p)^n, n = 1..`attempts`
- `expectedLivesPerClear` = (1−p)/p, p = 0 이면 `null`
- `livesOutRate` = (1−p)^cap, 목숨 없으면 `null`
- `continueSaveRate` = q, 이어하기가 없거나 실패 판이 `minContinueFailures` 미만이면 `null`
- `continueCostPerClear` = price × (1−p) / (p + (1−p)q), `continueSaveRate` 가 `null` 이거나 분모가 0 이면 `null`
- `borderline` — 티어 범위의 하한·상한(0 과 1 제외) 중 하나와 p 의 차이가 2σ 이하면 `true`(정보 필드, 기준이 없으면 `false`)

레벨의 기본 판 난수열은 입력 `seed` 와 레벨 키 `id ?? name` 으로, 이어하기 난수열은 그와 별도로 정한다.
티어는 레벨 `tier` 가 우선이고, 없으면 목록 위치(`tier` 를 적은 레벨도 센다)가 앞 `earlyLevels` 개면 `early`, 나머지는 `mid` 다.
시드는 `simulate()` 와 같이 `(Number(seed) || 1) >>> 0` 으로 읽는다.
`lives.cap` 이 유한한 양수가 아니면 목숨 없음으로 읽는다(`simulate()` 와 같은 해석).
프로파일 `retry` 기준으로 다음 위반을 보고한다(범위는 양 끝 포함). 레벨 위반은 `{ code, level, value, range | limit, why }` 다.

- `retry-cliff` — p 가 티어 범위 하한 미만(난이도 절벽)
- `retry-too-easy` — p 가 티어 범위 상한 초과(난이도 인플레)
- `lives-wall` — `livesOutRate` 가 티어 `maxLivesOut` 초과
- `continue-weak` — `continueSaveRate` 가 `minContinueSave` 미만(`null` 이면 판정하지 않음)
- `no-baseline` — 프로파일에 `retry` 가 없음. 레벨과 무관한 한 항목 `{ code, why }`. 지표는 trials 2000·attempts 5·minContinueFailures 50·`borderline: false` 로 낸다

출력은 `{ levels: [{ name, tier, …지표 }], violations, unmeasured }` 이고, `unmeasured` 는 재지 않은 축(빈 `levels` 면 `"levels"`, 입력이 없으면 `"lives"`·`"continue"`)이다.
`profile.retry` 의 키(`trials`·`attempts`·`earlyLevels`·`minContinueFailures`·`tiers`·`minContinueSave`)는 모두 필수다.
잘못된 입력은 사유를 포함한 오류를 발생시킨다.
CLI(`retry-economy.mjs`)는 stdin JSON(`retry` 를 주면 프로파일의 `retry` 를 대신한다)을 받아 결과를 stdout 에 내고, 입력 오류는 종료 코드 1, 위반이 있어도 종료 코드 0 이다.

#### Scenario: 같은 시드는 같은 결과
- **WHEN** 같은 레벨 목록과 시드로 두 번 잰다
- **THEN** 두 결과가 완전히 같다

#### Scenario: 레벨을 끼워 넣어도 다른 레벨의 지표는 그대로
- **WHEN** 레벨 목록 앞에 새 레벨을 하나 끼워 넣고 다시 잰다
- **THEN** 기존 레벨들의 지표가 끼워 넣기 전과 같다

#### Scenario: 이어하기 유무는 기본 판 결과를 바꾸지 않는다
- **WHEN** 같은 레벨을 `continueOffer` 없이 한 번, 있게 한 번 잰다
- **THEN** 두 결과의 `firstTryWinRate` 가 같다

#### Scenario: 이동 수가 클리어율을 움직인다
- **WHEN** `goal` 20·`progress` [0, 2] 에서 이동 수만 18 과 22 인 두 레벨을 잰다
- **THEN** `trials` 2000 에서 이동 수가 많은 쪽의 첫 시도 클리어율이 0.4 이상 높다(기대값 약 0.21 과 0.77)

#### Scenario: 누적 클리어율
- **WHEN** 첫 시도 클리어율이 p 인 레벨을 잰다
- **THEN** `cumulativeWinRate[n-1]` 은 1 − (1−p)^n 이고 길이는 `attempts` 다

#### Scenario: 중반 레벨 클리어율 하한 미만
- **WHEN** 티어 표시 없는 `earlyLevels` 이후 레벨의 첫 시도 클리어율이 중반 범위 하한보다 낮다
- **THEN** 그 레벨을 `retry-cliff` 로 보고한다

#### Scenario: 초반 레벨 기본 티어
- **WHEN** 티어 표시 없는 첫 레벨의 첫 시도 클리어율이 초반 범위 하한보다 낮다
- **THEN** 초반 기준으로 `retry-cliff` 를 보고한다

#### Scenario: 티어를 적은 레벨도 위치에 센다
- **WHEN** `earlyLevels` 가 1 이고 첫 레벨에 `tier: "hard"` 를 적었으며 두 번째 레벨은 티어 표시가 없다
- **THEN** 두 번째 레벨은 `mid` 로 판정한다

#### Scenario: 게임별 기준 덮어쓰기
- **WHEN** CLI 입력에 `retry` 를 주어 `mid` 범위를 바꾼다
- **THEN** 장르 프로파일 대신 그 기준으로 판정한다

#### Scenario: 명시한 티어가 위치 규칙보다 우선
- **WHEN** 첫 레벨에 `tier: "hard"` 를 적고 클리어율이 하드 범위 안이다
- **THEN** 초반 기준을 쓰지 않아 위반이 없다

#### Scenario: 하드 레벨 클리어율 상한 초과
- **WHEN** `tier: "hard"` 레벨의 첫 시도 클리어율이 하드 범위 상한보다 높다
- **THEN** 그 레벨에 대해 `retry-too-easy` 를 보고한다

#### Scenario: 결정적 레벨과 범위 경계
- **WHEN** `progress` 의 min 과 max 가 같아 클리어율이 정확히 1 인 초반 레벨을 잰다
- **THEN** 범위 상한(1.0)을 포함하므로 `retry-too-easy` 를 보고하지 않는다

#### Scenario: 목숨 벽
- **WHEN** `lives.cap` 이 주어지고 `livesOutRate` 가 그 티어의 `maxLivesOut` 을 넘는다
- **THEN** 그 레벨을 `lives-wall` 로 보고한다

#### Scenario: 범위 안 하드 레벨은 `lives.cap` 5 에서 벽이 아니다
- **WHEN** 첫 시도 클리어율이 약 0.25 인 하드 레벨을 `lives.cap` 5 로 잰다
- **THEN** `lives-wall` 이 없다

#### Scenario: 목숨 3개면 중반 하한 근처 레벨이 벽이다
- **WHEN** 첫 시도 클리어율이 약 0.45 인 `mid` 레벨을 `lives.cap` 3 으로 잰다
- **THEN** `lives-wall` 을 보고한다

#### Scenario: 0 이하 목숨은 목숨 없음
- **WHEN** `lives.cap` 이 0 이다
- **THEN** 오류 없이 `livesOutRate` 가 `null` 이고 `unmeasured` 에 `lives` 가 있다

#### Scenario: 약한 이어하기
- **WHEN** `continueOffer` 가 주어지고 실패 판이 50 이상이며 구제율이 `minContinueSave` 미만이다
- **THEN** 그 레벨을 `continue-weak` 로 보고한다

#### Scenario: 실패가 적으면 이어하기를 재지 않는다
- **WHEN** `continueOffer` 가 있고 실패 판이 50 미만이다
- **THEN** `continueSaveRate`·`continueCostPerClear` 가 `null` 이고 `continue-weak` 가 없다

#### Scenario: 경계 레벨 표시
- **WHEN** 중반 레벨의 첫 시도 클리어율이 하한 0.4 에서 2σ 안이다
- **THEN** 그 레벨의 `borderline` 이 `true` 이고, 범위 한가운데 레벨은 `false` 다

#### Scenario: 넘을 수 없는 경계는 보지 않는다
- **WHEN** 초반 레벨의 클리어율이 정확히 1 이다(상한 1.0)
- **THEN** `borderline` 이 `false` 다

#### Scenario: 빈 레벨 목록
- **WHEN** `levels` 가 빈 배열이다
- **THEN** 오류 없이 `levels` 가 비고, 위반이 없으며, `unmeasured` 에 `levels` 가 있다

#### Scenario: 재지 않은 축
- **WHEN** `lives`·`continueOffer` 없이 잰다
- **THEN** `unmeasured` 가 `lives`·`continue` 를 담고 해당 지표는 `null` 이다

#### Scenario: 기준 없는 장르
- **WHEN** 프로파일에 `retry` 가 없다
- **THEN** 레벨 지표는 내고 위반에 `level` 없는 `no-baseline` 한 항목을 싣는다

#### Scenario: CLI 종료 코드
- **WHEN** CLI 에 위반이 생기는 레벨을 주고, 따로 깨진 JSON 을 준다
- **THEN** 앞은 결과 JSON 과 종료 코드 0, 뒤는 stderr 사유와 종료 코드 1 이다

#### Scenario: 잘못된 입력
- **WHEN** 다음 중 하나다
  - `levels` 가 배열이 아니다
  - 레벨의 `moves` 가 1~1000 정수가 아니거나, `goal` 이 유한한 양수가 아니거나, `progress` 가 유한한 `0 ≤ min ≤ max` 가 아니다
  - 레벨 키(`id ?? name`)가 비었거나 겹치거나, `tier` 가 `early·mid·hard` 밖이다
  - 목숨이 있는데 `lives.cap` 이 정수가 아니다
  - `continueOffer.moves` 가 1~1000 정수가 아니거나 `price` 가 유한한 0 이상이 아니다
  - 레벨 수 × `trials` × (`moves` + 이어하기 `moves`) 가 2×10^8 을 넘는다
  - 프로파일 `retry` 의 키가 빠졌거나, `trials` 가 1~100000 정수가 아니거나, `attempts`·`minContinueFailures` 가 양의 정수가 아니거나, `earlyLevels` 가 0 이상 정수가 아니거나, `tiers` 에 세 티어가 다 있지 않거나, 범위가 `0 ≤ lo ≤ hi ≤ 1` 이 아니거나, `maxLivesOut`·`minContinueSave` 가 0~1 밖이다
- **THEN** 사유를 포함한 오류를 발생시킨다

#### Scenario: 한글 키의 시드는 고정값이다
- **WHEN** `mixSeed(1, "레벨1")` 을 계산한다
- **THEN** UTF-8 바이트 FNV-1a 와 fmix32 정의로 계산한 고정값과 같다

### Requirement: 1회 한정 첫 구매 상품을 판정해야 한다
<!-- id: balanceSim.starterOffer -->
<!-- entities: Economy, Product -->
<!-- enforced: plugins/nereus-game/lib/starter-offer.mjs -->

시스템은 상점 상품 목록을 받아 다음을 보고해야 한다(유료 = `price > 0`). 상품의 `currency` 기본값은 `"real"` 이고, 가격 비교는 스타터와 같은 `currency` 상품끼리만 한다.

- `starter-missing` — 현금(`currency: "real"`) 유료 상품이 있는데 `starter: true` 가 없음
- `starter-duplicate` — `starter: true` 가 둘 이상
- `starter-not-one-time` — 스타터에 `oneTime: true` 가 없음
- `starter-not-cheapest` — 스타터보다 싼 유료 상품이 있음
- `starter-replaced-pricier` — 스타터의 `replacedBy` 사슬에 스타터보다 비싼 상품이 있음

`valueRatio` = (스타터 value/price) ÷ (스타터와 같은 `currency` 의 다른 유료 상품 value/price 의 중앙값, 짝수 개면 가운데 둘의 평균)를 지표로 낸다
(스타터가 정확히 하나가 아니거나, 무료거나, value·비교 상품이 없으면 `null`).
정적 데이터 검사이며 `simulate()` 에 배선하지 않는다. CLI(`starter-offer.mjs`)의 종료 코드 규칙은 재시도 CLI 와 같다.
sku 중복, 없는 sku 를 가리키는 `replacedBy`, 순환하는 교체 사슬은 사유를 포함한 오류를 발생시킨다.

#### Scenario: 스타터 없음
- **WHEN** 유료 상품은 있는데 `starter: true` 가 없다
- **THEN** `starter-missing` 을 보고한다

#### Scenario: 유료 상품 없음
- **WHEN** 유료 상품이 하나도 없다
- **THEN** 위반이 없다

#### Scenario: 스타터 둘
- **WHEN** `starter: true` 상품이 둘이다
- **THEN** `starter-duplicate` 를 보고한다

#### Scenario: 1회 한정이 아님
- **WHEN** 스타터에 `oneTime: true` 가 없다
- **THEN** `starter-not-one-time` 을 보고한다

#### Scenario: 스타터가 여럿이면 각각 판정
- **WHEN** 스타터가 둘이고 그중 하나만 `oneTime: true` 가 없다
- **THEN** `starter-duplicate` 와, 그 하나에 대한 `starter-not-one-time` 을 보고한다

#### Scenario: 가장 싸지 않음
- **WHEN** 스타터보다 싼 유료 상품이 있다
- **THEN** `starter-not-cheapest` 를 보고한다

#### Scenario: 더 비싼 상품으로 교체
- **WHEN** 스타터의 `replacedBy` 가 스타터보다 비싼 상품을 가리킨다
- **THEN** `starter-replaced-pricier` 를 보고한다

#### Scenario: 교체의 교체가 더 비쌈
- **WHEN** 스타터가 같은 가격 상품으로, 그 상품이 더 비싼 상품으로 교체된다
- **THEN** `starter-replaced-pricier` 를 보고한다

#### Scenario: 같은 가격 교체
- **WHEN** 스타터의 `replacedBy` 가 같은 가격 상품을 가리키고 사슬이 거기서 끝난다
- **THEN** `starter-replaced-pricier` 가 없다

#### Scenario: 잘못된 상점 데이터
- **WHEN** sku 가 겹치거나, `replacedBy` 가 없는 sku 이거나, 교체 사슬이 순환한다
- **THEN** 사유를 포함한 오류를 발생시킨다

#### Scenario: 다른 재화 상품과는 가격을 비교하지 않는다
- **WHEN** 현금 스타터보다 가격 숫자가 작은 `currency: "gems"` 상품이 있다
- **THEN** `starter-not-cheapest` 를 보고하지 않는다

#### Scenario: 정상 스타터
- **WHEN** 하나뿐인 1회 한정 스타터가 가장 싸고 교체가 없다
- **THEN** 위반이 없고 `valueRatio` 를 낸다

### Requirement: 데스크탑 Blender 는 첫 도구 호출에서만 띄워야 한다
<!-- id: desktopBlender.lazy -->
<!-- entities: Project -->
<!-- enforced: plugins/nereus-game/lib/desktop-blender/lazy-mcp.mjs -->

시스템은 MCP 초기화와 도구 목록 조회만으로 원격에 접속하거나 Blender 를 띄우지 않아야 하며(MUST NOT),
Blender 가 필요한 첫 호출에서 한 번만 띄워야 한다(MUST). 띄우지 못하면 서버는 살아 있는 채로 이유를 돌려줘야 한다(MUST).

#### Scenario: 시작과 목록 조회
- **WHEN** 클라이언트가 initialize 와 tools/list 만 보낸다
- **THEN** ssh 실행은 0회다

#### Scenario: 동시에 온 첫 호출
- **WHEN** 기동 전에 도구 호출이 여러 개 온다
- **THEN** Blender 는 한 번만 띄우고 모든 호출이 응답을 받는다

### Requirement: 데스크탑 Blender 는 heavy-lock 을 잡은 동안에만 띄워야 한다
<!-- id: desktopBlender.lock -->
<!-- entities: Project -->
<!-- enforced: plugins/nereus-game/lib/desktop-blender/heavy-lock.mjs -->

시스템은 기동 전에 heavy-lock 을 원자적으로 잡아야 하며(MUST), 자기가 만든 잠금만 지워야 한다(MUST).
남의 잠금이나 주인을 모르는 잠금은 지우지 않아야 한다(MUST NOT).

#### Scenario: 잠금 없음
- **WHEN** 잠금이 없는 상태에서 첫 도구 호출이 온다
- **THEN** 잠금을 잡고 띄우며, 세션이 어떻게 끝나든 그 잠금을 지운다

#### Scenario: 호출한 작업의 잠금
- **WHEN** 선언한 task ID 가 잠금 주인 줄에 있다
- **THEN** 띄우고, 끝나도 잠금을 남긴다

#### Scenario: 남의 잠금
- **WHEN** 주인이 선언한 작업이 아니다
- **THEN** 띄우지 않고 주인을 알려 준다

#### Scenario: 기동 중에 끊김
- **WHEN** READY 를 받기 전에 세션이 끊겨 Blender PID 를 모른다
- **THEN** 늦게 뜰 시간을 기다리고, 잠금 시작 이후에 뜬 Blender 가 있는 동안 잠금을 지우지 않는다

#### Scenario: 반납 확인
- **WHEN** desktop_release 를 부른다
- **THEN** 원격 Blender 가 사라진 것을 확인한 뒤에 내렸다고 답하고, 확인하지 못하면 잠금을 풀지 말라고 답한다

#### Scenario: 두 세션이 동시에 시도
- **WHEN** 두 세션이 같은 순간에 잠금을 잡으려 한다
- **THEN** 하나만 띄운다

### Requirement: 유휴 Blender 는 장면을 보존한 뒤 내려야 한다
<!-- id: desktopBlender.idle -->
<!-- entities: Project -->
<!-- enforced: plugins/nereus-game/lib/desktop-blender/idle.mjs -->

시스템은 마지막 도구 호출 뒤 유휴 시간이 지나면 복구 사본을 저장한 다음 Blender 를 내리고 자기 잠금을 풀어야 한다(MUST).
처리 중인 호출·렌더 작업이 있거나 상태 확인·저장에 실패하면 내리지 않아야 한다(MUST NOT). 원본 파일은 덮어쓰지 않아야 한다(MUST NOT).

#### Scenario: 유휴 반납
- **WHEN** 유휴 시간 동안 호출이 없다
- **THEN** 복구 사본을 저장하고 내리며, 다음 호출 응답에 그 경로를 알린다

#### Scenario: 저장 실패
- **WHEN** 복구 사본 저장이 실패한다
- **THEN** 내리지 않고 다음 주기에 다시 시도한다

#### Scenario: 빌린 잠금
- **WHEN** 선언한 작업의 잠금 아래에서 유휴가 된다
- **THEN** Blender 만 내리고 잠금은 남긴다
