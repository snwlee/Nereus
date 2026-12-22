## Why
`desktop-blender mcp` 는 MCP 서버가 시작되는 즉시 ssh 로 `blender-hold.ps1` 을 실행한다. Claude·Codex 세션은
시작할 때 MCP 서버를 자동으로 열기 때문에 3D 와 무관한 세션도 데스크탑 GPU 에 Blender 를 띄운다(2026-12-22 관측).

## What Changes
- 초기화·도구 목록은 맥 로컬 `rust-blender-mcp`(죽은 포트에 `--connect`)가 답한다. 원격 접속 0회.
- 첫 `tools/call`·`resources/read` 에서만 데스크탑 Blender 를 띄운다. 동시 호출은 한 번의 기동을 공유한다.
- 기동 전에 데스크탑 heavy-lock 을 원자적으로 잡는다(임시 디렉터리 rename). 자기가 만든 잠금만 지운다.
  호출한 작업의 잠금은 `desktop_lock` 도구로 task ID 를 선언하면 빌려 쓰고, 남의 잠금이면 띄우지 않는다.
- 해제는 맥의 분리된 감시 프로세스가 맡는다(부모가 어떻게 죽어도 stdin EOF). `desktop_release` 로 세션 도중에도 반납한다.
- 로컬 포트 19876 을 다른 세션이 쓰고 있으면 이유를 알려 준다. 포트 자동 변경은 하지 않는다(GPU 한 번에 하나).

- 마지막 도구 호출 뒤 15분(`DESKTOP_BLENDER_IDLE_MINUTES`) 동안 호출이 없으면 복구 사본을 저장하고 Blender 를 내린다.

## Impact
`plugins/nereus-game/lib/desktop-blender/` 만. 데스크탑 스크립트(ps1) 재배포는 필요 없다.
