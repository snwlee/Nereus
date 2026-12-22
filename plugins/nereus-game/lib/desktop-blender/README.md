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
| `heavy-lock.mjs`, `idle.mjs` | 맥 | 잠금 획득·해제, 유휴 반납 조건 |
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

- **heavy-lock**: 아래 절.
- **동시 세션**: 포트(기본 19876)를 다른 세션이 쓰면 이유를 돌려준다. GPU 는 한 번에 하나라 포트를 자동으로 바꾸지 않는다.
- 띄운 Blender 는 세션이 끝나거나 `desktop_release` 를 부르거나 유휴 시간이 지날 때까지 남는다.

## 유휴 자동 반납

마지막 도구 호출이 끝난 뒤 15분(`DESKTOP_BLENDER_IDLE_MINUTES`, 0 이하·숫자가 아니면 15) 동안 호출이 없으면:

1. `render action=status` 로 백그라운드 작업을 확인한다(`--connect` 세션은 `render start` 를 거절하므로 보통 비어 있다. blocking 렌더·`bake` 는 처리 중인 호출이라 유휴가 아니다).
2. `file action=save_copy atomic=true` 로 `D:\GameDev\blender-mcp\_out\recovery\idle-<시각>-<난수>.blend` 를 저장한다(`DESKTOP_BLENDER_RECOVERY`). 작업 파일은 덮어쓰지 않는다.
3. Blender 를 내리고 자기가 만든 잠금이면 푼다. 빌린 잠금은 둔다.

확인이나 저장이 실패하면 내리지 않고 stderr 에 이유를 남긴 뒤 다음 주기에 다시 한다. 저장 중에 새 호출이 오면 취소한다.
다음 도구 호출은 다시 잠금을 잡고 **새 장면**으로 띄우며, 응답에 복구 사본 경로를 덧붙인다. 되살리려면 `file action=open`. 복구 사본은 자동으로 지우지 않는다.
`desktop_release` 와 세션 종료는 사본을 저장하지 않는다.

## heavy-lock

잠금은 `D:\Orca-Desktop-Work\_out\heavy-lock\owner.txt`(1행 주인, 2행 `start <시각>`). `DESKTOP_BLENDER_LOCK` 으로 경로를 바꿀 수 있다.

| 첫 도구 호출 때 | 동작 |
|---|---|
| 잠금 없음 | owner.txt 를 담은 임시 디렉터리를 rename 해 원자적으로 잡고 띄운다. 끝나면 자기 잠금만 지운다 |
| 이 세션이 선언한 작업의 잠금 | 띄운다. 지우지 않는다 |
| 그 밖의 잠금 | 띄우지 않고 주인을 알려 준다(task ID 는 줄여서) |

차례를 받아 잠금을 직접 잡은 작업은 세션 도중에 MCP 도구로 알린다. 선언은 그 MCP 프로세스 메모리에만 남는다.

```
desktop_lock    {"task_id": "task_b467c90819ae"}   # 자기 Dispatch 의 Task ID. owner.txt 1행의 task ID 와 정확히 같아야 한다
scene           {}                                   # 이제 빌린 잠금 아래에서 띄운다
desktop_release {}                                   # Blender 를 내린다. 그 다음에 자기 잠금을 푼다
```

해제는 분리된 감시 프로세스(`desktop-blender.mjs reap`)가 한다. 래퍼가 `SIGKILL` 로 죽어도 돌고, 남은 ssh 터널을 끊은 뒤 지운다.

**ssh 를 끊어도 데스크탑의 프로세스는 바로 죽지 않는다**(실측 2026-12-22). `powershell` 은 계속 돌아 Blender 를 뒤늦게 띄울 수 있고,
그 Blender 는 브리지 규칙으로 끝난다: 마지막 클라이언트가 떠난 2초 뒤, 한 번도 접속이 없었으면 60초 뒤. 그래서:

- 기동을 시도했는데 `READY` 전에 끊기면 감시 프로세스는 60초(`DESKTOP_BLENDER_LATE_START_MS`)를 기다린 뒤, 잠금 시작 이후에 뜬 Blender 가 있는 동안 잠금을 둔다.
  남의 Blender 일 수 있으므로 종료하지 않는다(해제만 늦어진다). 원격 스크립트가 실패 코드를 돌려준 경우는 기다리지 않는다.
- `desktop_release` 는 원격 PID 가 사라진 것을 확인한 뒤에 내렸다고 답한다. 20초(`DESKTOP_BLENDER_GONE_MS`) 안에 확인하지 못하면 오류로
  "잠금을 풀지 말라" 고 답한다. 직접 잡은 잠금은 그 뒤 `desktop_release` 를 다시 불러 확인하고 푼다.
데스크탑에 닿지 않거나 Blender 가 아직 살아 있으면 5초 간격으로 약 10분 다시 시도한다. 그 뒤에도 남는 경우(맥 전원 차단·재부팅, 긴 네트워크 단절, 감시 프로세스까지 종료)는 사람이 확인하고 지운다 —
owner.txt 1행이 `blender-mcp <맥 이름>:<pid>:<난수> desktop-blender` 이고 데스크탑에 그 Blender 가 없을 때만이다.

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
