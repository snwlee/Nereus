# desktop-blender

집 데스크탑(Windows, RTX 3080)의 헤드리스 Blender 를 맥에서 MCP 로 쓰는 래퍼. 서버는 [EL4CTEO/rust-blender-mcp](https://github.com/EL4CTEO/rust-blender-mcp) v0.5.5(Apache-2.0, 커밋 `a54655b`)로 **고정**한다.

## 보안 검토 (2026-12-09, 소스 직접 확인)

- 텔레메트리·외부 전송 없음. 네트워크 코드는 둘뿐이다: ① `assets` 도구가 Poly Haven API(`api.polyhaven.com`)를 부른다(도구를 쓸 때만),
  ② 번들 옆에 브리지 라이브러리가 없을 때 같은 버전의 GitHub 릴리스에서 내려받는다(체크섬 검증 없음). npm `win32-x64` 패키지는 `bmcp_bridge.dll` 을 같이 싣고 있어 ②는 일어나지 않는다.
- TCP 브리지는 `BMCP_TCP_LISTEN` 이 있을 때만 열린다. 토큰은 프로세스마다 새로 만든 난수 32바이트(hex), 비교는 상수 시간, 인스턴스 파일은 0600. 평문이므로 loopback + SSH 터널만 쓴다.
- `--exec guarded` 는 임포트 훅과 builtins 제한이다. 스스로 "결정적 공격자에 대한 샌드박스가 아니다"라고 적는다 → `full` 은 쓰지 않고, 데스크탑 계정은 작업 폴더 밖을 읽지 못한다(desktop-worker).
- 프로젝트가 생긴 지 오래되지 않았다(첫 릴리스 2026-12-05, 일주일 안에 0.5.5). 버전을 올릴 때마다 위 두 지점을 다시 본다.
- 맥용 darwin-arm64 npm 패키지는 0.5.5 에 없다(0.5.0 까지). 맥 클라이언트는 릴리스의 `x86_64-apple-darwin` 바이너리(Rosetta)를 sha256 대조 후 쓴다.

## 구성

| 파일 | 위치 | 역할 |
|---|---|---|
| `desktop-blender.mjs`, `desktop-blender` | 맥, `~/.local/bin/desktop-blender` 로 링크 | ssh 터널 + 기동 + `--connect` 를 한 명령으로. 토큰은 환경변수로만 |
| `lazy-mcp.mjs` | 맥 | 첫 도구 호출까지 기동을 미루는 MCP 중계 |
| `blender-hold.ps1` | 데스크탑 `D:\GameDev\tools\` | 헤드리스 Blender 를 `127.0.0.1:<port>` 에만 띄운다. ASCII 전용 |

## 등록

```sh
claude mcp add --scope user blender -- desktop-blender mcp
```
Codex: `~/.codex/config.toml` 에 `[mcp_servers.blender]` / `command = "desktop-blender"` / `args = ["mcp"]`.
환경변수: `DESKTOP_BLENDER_PORT`(기본 19876), `RUST_BLENDER_MCP_BIN`(맥 바이너리 경로), `BMCP_EXEC`(`off`·`guarded` 만 받는다).
데스크탑이 꺼져 있으면 `status` 는 종료 코드 75, `mcp` 의 도구 호출은 오류 결과로 같은 안내를 돌려준다 — 3D 단계를 건너뛴다.

## 지연 기동

MCP 서버는 세션마다 자동으로 열리므로 시작·`initialize`·`tools/list` 는 맥의 `rust-blender-mcp`(죽은 포트에 `--connect`)가 답하고 데스크탑에 접속하지 않는다.
첫 `tools/call`(또는 `resources/read`)에서만 Blender 를 띄운다. 동시에 온 호출은 한 번의 기동을 기다리고, 실패하거나 터널이 끊기면 다음 호출에서 다시 시도한다.

- **heavy-lock**: 띄우기 전에 `D:\Orca-Desktop-Work\_out\heavy-lock` 이 있는지 본다. 있으면 띄우지 않고 `owner.txt` 를 알려 준다. 읽기만 하며 잠금을 잡거나 풀지 않는다.
  잠금을 잡은 작업이 직접 Blender 를 쓸 때는 `DESKTOP_BLENDER_LOCK_OWNER=<owner.txt 에 있는 문자열>` 을 준다(`DESKTOP_BLENDER_LOCK` 으로 경로 변경 가능).
- **동시 세션**: 포트(기본 19876)를 다른 세션이 쓰면 이유를 돌려준다. GPU 는 한 번에 하나라 포트를 자동으로 바꾸지 않는다.
- 한 번 띄운 Blender 는 그 MCP 세션이 끝날 때까지 남는다.

## 데스크탑이 켜진 뒤 (명령 두 개)

```sh
plugins/nereus-game/lib/desktop-blender/desktop-blender-setup.sh deploy    # Blender 4.5.17 LTS(포터블) + rust-blender-mcp 0.5.5 + 확장 + doctor, 모두 sha256 검증
plugins/nereus-game/lib/desktop-blender/desktop-blender-setup.sh example   # 큐브 소품 → glb + 렌더 1장을 ./blender-example/ 로
```
맥 쪽은 이미 끝나 있다: `~/.local/bin/rust-blender-mcp`(릴리스 x86_64-apple-darwin, sha256 대조, Rosetta), `~/.local/bin/desktop-blender`, Claude Code(`claude mcp add --scope user blender`)·Codex(`~/.codex/config.toml`) 등록.
이 저장소 머지 후에는 `~/.local/bin/desktop-blender` 링크를 저장소의 같은 파일로 바꾼다(지금은 `~/.local/share/desktop-blender` 사본).
`example` 은 Blender·에뮬레이터가 이미 돌고 있으면 종료 코드 76 으로 물러난다(GPU 한 번에 하나).

## 실검증 기록 (2026-12-09, 데스크탑 RTX 3080)

- `desktop-blender-setup.sh deploy`: Blender 4.5.17 LTS 포터블 + rust-blender-mcp 0.5.5 설치, 확장 설치, doctor 통과(sha256 두 건 검증).
- `example`: crate.glb 10.3 KB(108 tris, 0.6 m, UV 0-1), 512px 렌더(EEVEE Next) 회수 확인.
- MCP 경유(`desktop-blender mcp`, 터널+헤드리스 기동+토큰 환경변수): initialize → 도구 21개 → `scene` 성공. guarded 에서 `os.system` 은 AttributeError 로 롤백(os 는 경로 스텁만 노출). 종료 뒤 Blender 프로세스·인스턴스 파일이 남지 않는다.
- claude-agent 는 `Get-NetTCPConnection`(CIM) 이 거부되어 포트 점검은 TcpClient 로 한다.
