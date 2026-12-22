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

#### Scenario: 두 세션이 동시에 시도
- **WHEN** 두 세션이 같은 순간에 잠금을 잡으려 한다
- **THEN** 하나만 띄운다
