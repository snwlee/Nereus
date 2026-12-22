## ADDED Requirements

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
