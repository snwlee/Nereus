# rea-harness

## ADDED Requirements

### Requirement: 유효한 권한 기록 없이는 rea 분석을 부를 수 없다
<!-- id: rea.authzGate -->
<!-- entities: AuthorizationRecord, ToolCall -->
<!-- enforced: tests/hooks/rea-gate.test.ts -->

시스템은 rea MCP 도구와 분석용 `rea`·`rea-agents` 명령을 부르기 전에 프로젝트의 `.nereus/rea/authorization.json` 을 검증하고,
없거나 깨졌거나 무효면 호출을 막아야 한다(MUST). 관리 명령(`setup`·`doctor`·`update`·`uninstall`·`help`·`--help`·`--version`)은 막지 않는다.
rea 호출로 판별된 뒤의 내부 오류는 차단으로 처리한다.

#### Scenario: 기록 없이 MCP 분석
- **WHEN** 기록 파일이 없는 프로젝트에서 `mcp__plugin_rea_rea__open_binary` 를 부른다
- **THEN** 훅이 종료 코드 2 로 막고 이유에 `authz init` 안내가 있다

#### Scenario: 공식 호출 형태
- **WHEN** 기록 없이 `cd /x && npx -y rea-agents@latest analyze-javascript-application /x/app --json` 을 실행한다
- **THEN** 막는다

#### Scenario: 관리 명령은 통과
- **WHEN** 기록 없이 `npx rea-agents@latest doctor --json` 을 실행한다
- **THEN** 막지 않는다

#### Scenario: 깨진 기록
- **WHEN** 기록 파일이 JSON 이 아니다
- **THEN** 막는다

#### Scenario: 변형 서버 이름
- **WHEN** 기록 없이 `mcp__rea_dev__open_binary` 를 부른다
- **THEN** 막는다

#### Scenario: rea 로 시작할 뿐인 다른 서버
- **WHEN** 기록 없이 `mcp__realtime__send` 를 부른다
- **THEN** 막지 않는다

#### Scenario: 다른 프로젝트의 rea-video
- **WHEN** 기록 없이 `rea-video break /x.mp4` 를 실행한다
- **THEN** 막지 않는다 (montage 가 다룬다)

#### Scenario: 차단 문구
- **WHEN** 어떤 이유로든 rea 호출을 막는다
- **THEN** 이유의 첫 문장이 "사람의 권한 기록이 필요한 정책 차단"이고 복구·재설치를 시도하지 말라고 한다

#### Scenario: 이름이 비슷한 패키지
- **WHEN** `npx rea-agent analyze …` 를 실행한다
- **THEN** 막고 공식 패키지 이름을 알린다

### Requirement: 권한 기록과 서명은 사람만 만든다
<!-- id: rea.humanOnly -->
<!-- entities: AuthorizationRecord, ParitySignature -->
<!-- enforced: tests/hooks/rea-gate.test.ts -->

시스템은 에이전트의 파일 쓰기 도구가 `authorization.json`·`parity.signature.json`·설치된 nereus-rea 플러그인 파일을 쓰거나, 설정 파일에 `reaGate`(이스케이프 포함)를 쓰거나,
Bash 명령이 `authz init`·`parity sign` 을 실행하거나 쓰기 표지와 함께 `.nereus/rea/` 의 보호 파일(`out/`·`parity.json` 제외)을 가리키면 막아야 한다(MUST).
이 차단은 `reaGate.enforce` 설정과 무관하다. 읽기 명령은 막지 않는다.

#### Scenario: 에이전트가 기록을 직접 씀
- **WHEN** Write 로 `/p/.nereus/rea/authorization.json` 을 쓴다
- **THEN** 막는다

#### Scenario: 에이전트가 init 을 실행
- **WHEN** Bash 로 `node plugins/nereus-rea/lib/cli.mjs authz init --basis owned …` 를 실행한다
- **THEN** 막는다

#### Scenario: 게이트를 끄려는 설정 변경
- **WHEN** `<cwd>/.nereus/config.json` 을 Edit 하는데 `new_string` 에 `"rea\u0047ate": {"enforce": "off"}` 가 있다
- **THEN** 막는다 (`warn`·`off` 설정이어도)

#### Scenario: 플러그인 소스의 같은 단어
- **WHEN** 개발 중인 `plugins/nereus-rea/hooks/scripts/rea-gate.mjs` 에 `reaGate` 를 쓴다
- **THEN** 막지 않는다

#### Scenario: 기록 읽기
- **WHEN** Bash 로 `cat .nereus/rea/authorization.json` 을 실행한다
- **THEN** 막지 않는다

### Requirement: 기록의 대상·출력·오리진·모드 밖으로 넓히지 않는다
<!-- id: rea.scope -->
<!-- entities: AuthorizationRecord, ToolCall -->
<!-- enforced: tests/hooks/rea-gate.test.ts -->

시스템은 rea MCP 입력의 대상 키 값이 기록된 대상·보조 경로 안에, 출력 키 값이 기록된 출력 경로 또는 `.nereus/rea/out` 안에,
URL 키 값이 기록된 오리진 안에 있어야 통과시켜야 한다(MUST). 런타임 도구는 기록의 `mode` 가 `runtime` 일 때만 통과한다.
경로는 `..` 를 정리하고 구분자 경계로 비교한다.

#### Scenario: 대상 밖 경로
- **WHEN** 기록 대상이 `/work/app` 인데 `path` 가 `/work/app/../../etc/passwd` 다
- **THEN** 막는다

#### Scenario: 접두사만 같은 경로
- **WHEN** 기록 대상이 `/work/app` 인데 `path` 가 `/work/app2/x` 다
- **THEN** 막는다

#### Scenario: 기본 출력 위치
- **WHEN** `save_path` 가 `<cwd>/.nereus/rea/out/bundle.json` 이다
- **THEN** 통과한다

#### Scenario: 정적 기록으로 런타임 도구
- **WHEN** 기록 `mode` 가 `static` 이고 `start_frida_session` 또는 `start_gdb_session` 을 부른다
- **THEN** 막는다

#### Scenario: 근거 내보내기 기본 위치
- **WHEN** `export_evidence_bundle` 의 `path` 가 `<cwd>/.nereus/rea/out/b.json` 이다
- **THEN** 통과한다

#### Scenario: 추출 위치
- **WHEN** `extract_artifact` 의 `output_root` 가 `/tmp/x` 이고 기록 `outputs` 에 없다
- **THEN** 막는다

#### Scenario: 표에 없는 도구
- **WHEN** 기록이 유효한데 분류표에 없는 `mcp__rea__brand_new_tool` 을 부른다
- **THEN** 막고 표 갱신 절차를 알린다

#### Scenario: file URL
- **WHEN** `start_url` 이 `file:///etc/passwd` 다
- **THEN** 막는다

#### Scenario: CLI 고정 버전
- **WHEN** 기록이 유효한데 `npx -y rea-agents@latest analyze-javascript-application /work/app` 을 실행한다
- **THEN** 막고 `rea-agents@7` 로 고정하라고 알린다

#### Scenario: CLI 대상 밖 인자
- **WHEN** 기록 대상이 `/work/app` 인데 `npx rea-agents@7 analyze-javascript-application /etc` 를 실행한다
- **THEN** 막는다

#### Scenario: 다른 오리진
- **WHEN** 기록 대상이 `https://a.example` 이고 `start_url` 이 `https://b.example/x` 이며 `origins` 에 없다
- **THEN** 막는다

### Requirement: 권한 기록은 근거·승인자·만료·목적을 갖는다
<!-- id: rea.authzRecord -->
<!-- entities: AuthorizationRecord -->
<!-- enforced: tests/lib/rea-authz.test.ts -->

시스템은 기록이 필수 필드를 모두 갖고, 본인 소유가 아니면 승인자가 요청자와 다르며, 만료 전이고, 기록일과 만료일 차이가 366일 이하이고,
목적이 보호 무력화(크랙·키젠·DRM·라이선스·안티치트 우회 등)가 아닐 때만 유효로 판정해야 한다(MUST).

#### Scenario: 남의 산출물을 자기 승인
- **WHEN** `basis` 가 `licensed` 이고 승인자와 요청자가 대소문자만 다르다
- **THEN** 무효이고 이유에 승인자 조건이 있다

#### Scenario: 금지 목적
- **WHEN** 목적이 "라이선스 체크 우회" 다
- **THEN** 무효다

#### Scenario: 금지어 오탐 없음
- **WHEN** 목적이 "우리 앱 안티치트 점검" 이다
- **THEN** 금지 목적이 아니다

#### Scenario: 사용자 저장소 보호
- **WHEN** `authz init` 이 기록을 처음 쓴다
- **THEN** `.nereus/rea/.gitignore` 에 `*` 가 있다

#### Scenario: 만료 당일
- **WHEN** 만료일이 오늘이다
- **THEN** 유효하다

### Requirement: 재구현 완료는 서명된 체크리스트의 연속 두 번 통과다
<!-- id: rea.parity -->
<!-- entities: ParityChecklist, ParitySignature, Review -->
<!-- enforced: tests/lib/rea-parity.test.ts -->

시스템은 서명의 항목 해시가 현재 항목과 같고, 필수 항목이 1개 이상이며, 마지막 두 리뷰에서 필수 항목이 모두 근거 있는 통과일 때만 완료로 판정해야 한다(MUST).
근거 없는 통과는 실패로 센다. 마지막 리뷰에 검증 불가 필수 항목이 있으면 완료가 아니고 사람 판정 목록에 올린다.
리뷰가 셋 이상이고 마지막 점수가 세 번째 전 점수보다 크지 않으며 1 미만이면 정체다.

#### Scenario: 한 번 통과
- **WHEN** 마지막 리뷰만 필수 전부 통과다
- **THEN** 완료가 아니다

#### Scenario: 서명 뒤 항목 변경
- **WHEN** 서명 뒤 필수 항목 하나를 지웠다
- **THEN** 서명이 무효라 완료가 아니다

#### Scenario: 정체
- **WHEN** 세 리뷰의 점수가 0.5, 0.6, 0.5 다
- **THEN** 정체다

#### Scenario: 근거 없는 통과
- **WHEN** 필수 항목 결과가 `{status:"pass"}` 이고 `evidence` 가 없다
- **THEN** 그 항목은 실패로 센다

### Requirement: rea 는 Node 요구 범위를 확인한 뒤에 쓴다
<!-- id: rea.node -->
<!-- entities: Engine -->
<!-- enforced: tests/lib/rea-tools.test.ts -->

시스템은 Node 버전이 `^22.23.4 || ^24.22.1 || >=26.12.1` 안인지 판정해야 한다(MUST). `v` 접두를 허용한다.

#### Scenario: 이 호스트
- **WHEN** 버전이 `v20.20.2` 다
- **THEN** 범위 밖이다

### Requirement: 도구 분류표는 실측 도구 목록에서 만들어지고 경로성 키를 빠짐없이 분류한다
<!-- id: rea.toolTable -->
<!-- entities: Engine -->
<!-- enforced: tests/lib/rea-tools.test.ts -->

시스템의 도구 분류표는 실측 픽스처(rea 7.0.0)를 생성기에 넣은 결과와 같아야 하고, 픽스처의 모든 도구가 표에 있으며,
경로·URL·엔드포인트성 이름을 가진 모든 키가 `ignore` 가 아니거나 명시 예외여야 한다(MUST).

#### Scenario: 분류 누락
- **WHEN** 픽스처에 경로성 키가 있는데 표에서 클래스가 없다
- **THEN** 테스트가 실패한다

#### Scenario: 표와 생성기 불일치
- **WHEN** 표를 손으로 고쳐 생성기 결과와 다르다
- **THEN** 테스트가 실패한다

### Requirement: 플러그인은 등재·동반·경계를 지킨다
<!-- id: rea.wiring -->
<!-- entities: Plugin -->
<!-- enforced: tests/smoke/rea-wiring.test.ts -->

`nereus-rea` 는 마켓플레이스에 등재되고, 라우트 스킬이 존재하며, 동반으로 `rea@rea`(marketplace `morluto/rea`)를 선언해야 한다(MUST).
어떤 `.mjs` 도 플러그인 밖(코어·형제)을 import 하지 않는다. 라우트는 `분석`·`역`·`리버스` 단독 단어를 잡지 않는다.

#### Scenario: 공식 엔진 동반
- **WHEN** 확장 선언을 읽는다
- **THEN** `rea@rea` 가 `morluto/rea` 마켓플레이스로 있다
