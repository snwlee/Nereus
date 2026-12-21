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

#### Scenario: heavy-lock 보유 중
- **WHEN** 데스크탑 heavy-lock 이 있고 그 소유자가 이 세션이 아니다
- **THEN** Blender 를 띄우지 않고 소유자를 담은 오류를 돌려준다
