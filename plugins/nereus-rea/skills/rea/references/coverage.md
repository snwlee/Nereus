# 대상 커버리지

출처: rea `docs/reference/supported-targets.md` (rea-agents 7.0.0, 2026-12-02 확인). 가이드 경로는 rea 저장소 기준이다.
도구 선택은 rea 공식 스킬 "Route the target first" 가 한다 — 이 표는 **기록의 `--mode` 와 필요한 외부 도구**를 미리 알기 위한 것이다.

`모드` 열: `static` = 파일만 읽는다, `runtime` = 대상을 실행하거나 장치·브라우저·프로세스에 붙는다(기록에 `--mode runtime` 필요).

## rea 가 맡는 대상

| 묶음 | 대상 | 모드 | 필요한 것 · rea 가이드 |
|---|---|---|---|
| 네이티브 | 네이티브 바이너리(의사코드·어셈블리·심볼·참조) | static | Hopper·Ghidra·IDA·Kuna 중 하나 · `docs/guides/native/native-investigation.md` |
| | objdump·Rizin 오프라인 분석 | static | 사용자가 설치한 objdump·Rizin · `docs/reverse-engineering-tools.md` |
| | ELF 배치·DWARF·노트·의존성·하드닝·커널 모듈 | static | 내장(ELF 배치는 Linux x64 pwntools) · `docs/guides/native/binary-diagnostics.md` |
| | PE 서명·임포트, Windows 바로가기 | static | 내장 · `docs/pe-imports.md`, `docs/guides/native/windows-shortcut.md` |
| | Go·Rust·PyInstaller·Deno compile 바이너리 | static | 내장 · `docs/rust-binaries.md`, `docs/python-packaged-applications.md` |
| | WASM | static | 사용자가 준 WABT · `docs/guides/wasm/wasm-artifacts.md` |
| | YARA 일치 | static | yara 4.x · `docs/guides/native/yara-matches.md` |
| | 기록된 Linux 크래시 · Apple IPS | static | pwntools(선택 GDB) · `docs/guides/native/recorded-crashes.md` |
| | 디버거 세션(gdb·rizin debug) | runtime | gdb/pwndbg·rizin |
| 관리코드 | .NET 어셈블리 | static | 없음 · `docs/guides/managed/managed-code-analysis.md` |
| | NuGet·VS Code 확장 | static | 내장 · `docs/guides/managed/` |
| JS·Electron | JS 앱·ASAR·소스맵·IPC·네이티브 애드온 | static | Node·npm · `docs/guides/javascript/javascript-application-workflows.md` |
| | Electron 페이지·시나리오·JS 런타임 관찰 | runtime | 대상 앱 실행 |
| 웹 | 웹사이트 구조·스크립트·네트워크·스크린샷 | runtime | Chrome 계열 브라우저 · `docs/guides/web/browser-observation.md` |
| | 저장된 HAR·SAZ 캡처 | static | `docs/guides/web/web-network-captures.md` |
| Android | APK 매니페스트·클래스·디컴파일 | static | 헤드리스 JADX + JDK · `docs/guides/android/android-analysis.md` |
| | APK 서명·Flutter 빌드 출처·Apktool 리소스 | static | 없음/Apktool · `docs/guides/android/` |
| | 장치·패키지·로그캣·화면(adb) | runtime | adb(에뮬레이터·실기기) · `docs/guides/android/adb-device-analysis.md` |
| | Frida 계측 | runtime | frida |
| | JEB 프로젝트 | static | 사용자가 띄운 JEB MCP · `docs/providers/jeb-analysis.md` |
| Apple | 앱 번들·plist·Image4 | static | `docs/guides/apple/apple-application-analysis.md` |
| 펌웨어·롬 | 펌웨어 영역·추출 | static | 내장 UEFI/NVAR, Linux Binwalk·Unblob · `docs/guides/firmware/firmware-analysis.md` |
| | Switch NSO/NRO·DS·N64·메가드라이브 롬 | static | 내장 헤더 파싱 · `docs/guides/firmware/` |
| 게임 자산 | IL2CPP 메타데이터·Godot PCK·GPU/미디어 자산 헤더 | static | 내장(복호화·페이로드 디코딩 없음) |
| 패키지·아카이브 | tar·ar·deb·OCI 이미지·데스크톱 설치본 | static | 내장 · `docs/guides/artifacts/` |
| 데이터 | SQLite(WAL 포함) | static | rea 를 Node 24·26 에서(22 에서는 안 됨) |
| | 모델 파일(GGUF·safetensors) | static | 내장 · `docs/model-artifacts.md` |
| | EVM 바이트코드 | static | Linux x64 · `docs/guides/evm/evm-bytecode.md` |
| 신호·패킷 | pcap 요약·패킷 필드 | static | TShark 4.x(+prlimit) · `docs/guides/data/` |
| | 논리 신호 녹화 | static | sigrok-cli 0.7.2 · `docs/guides/signals/signal-recordings.md` |
| 동작 | 프로세스 동작 캡처·비교 | runtime | Linux/macOS PTY · `docs/guides/runtime/process-capture.md` |
| | 빌드 환경(AgentEnv)·빌드 컴퓨터 | runtime | rea 공식 스킬의 AgentEnv 절 |

rea 는 외부 엔진(Ghidra·JADX·IDA·Binwalk 등)을 **설치하지 않는다**. 없으면 그 사실을 한계로 보고하고, 설치는 사용자가 정한다.

## rea 밖 대상

| 대상 | 담당 | 비고 |
|---|---|---|
| JAR·WAR·`.class` | rea 아카이브 인벤토리 + `jadx`·`cfr` | rea 지원표에 Java 디컴파일이 없다. 디컴파일 도구 결과는 Evidence ID 가 없으니 "도구 출력"으로 표기 |
| 영상(장면·편집·모션 그래픽 분해) | `nereus:montage` | rea-video 는 별개 프로젝트다. 그쪽 비용 게이트를 따른다 |
| 웹 애니메이션·전환 | reanimate (NiazMorshed2007/reanimate, MIT) | record → spec → build → verify. 설치는 사용자 승인 뒤 프로젝트 범위, 커밋 고정 |
| UI·화면 디자인 | rea 브라우저 관찰(runtime) + `nereus:design` | 레이아웃·토큰 추출은 design, 동작·네트워크는 rea |
| 정지 이미지·스크린샷 | 모델이 직접 본다 | 권한 기록은 필요 없지만 남의 자산을 그대로 쓰지 않는다 |
| 소스가 다 있는 저장소 | 일반 코드 읽기(codegraph 등) | rea 를 부르지 않는다(공식 스킬도 같은 규칙) |
| API·프로토콜 | 저장된 캡처(HAR·pcap)면 rea static, 살아 있는 서버면 rea 웹 관찰(runtime) | 남의 서버에 요청을 보내는 것은 기록의 `--origin` 범위 안에서만 |
