## Why
`desktop-blender mcp` 는 MCP 서버가 시작되는 즉시 ssh 로 `blender-hold.ps1` 을 실행한다. Claude·Codex 세션은
시작할 때 MCP 서버를 자동으로 열기 때문에 3D 와 무관한 세션도 데스크탑 GPU 에 Blender 를 띄운다(2026-12-22 관측).

## What Changes
- 초기화·도구 목록은 맥 로컬 `rust-blender-mcp`(죽은 포트에 `--connect`)가 답한다. 원격 접속 0회.
- 첫 `tools/call`·`resources/read` 에서만 데스크탑 Blender 를 띄운다. 동시 호출은 한 번의 기동을 공유한다.
- 기동 전에 데스크탑 heavy-lock 을 확인하고, 잡혀 있으면 띄우지 않고 소유자를 알려 준다(획득은 하지 않는다).
- 로컬 포트 19876 을 다른 세션이 쓰고 있으면 이유를 알려 준다. 포트 자동 변경은 하지 않는다(GPU 한 번에 하나).

## Impact
`plugins/nereus-game/lib/desktop-blender/` 만. 데스크탑 스크립트(ps1) 재배포는 필요 없다.
