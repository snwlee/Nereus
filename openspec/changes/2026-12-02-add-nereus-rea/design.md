# 설계 — nereus-rea

## 원칙: 엔진이 하는 일은 다시 만들지 않는다

rea 공식 스킬(`reverse-engineer-anything`, v63)과 rea MCP(7.0.0, 도구 274개)가 이미 하는 일은 그대로 맡긴다.
- 대상 판별과 첫 도구 선택 → 공식 스킬 "Route the target first"
- 엔진 준비 진단 → `npx -y rea-agents@7 doctor --json`
- 근거 보존·원장 → rea Evidence(`export_evidence_bundle`, `get_evidence_bundle`, `missing_evidence_links`, `reset_investigation save_path`)

우리 층은 rea 가 **하지 않는** 것만 맡는다.
1. 권한 게이트 — rea 는 "permission grants 나 호출별 승인을 요구하지 않는다"(공식 스킬). 우리가 막는다.
2. rea 밖 대상의 분기 — 영상·애니메이션·정지 이미지·UI 방향·Java 아카이브의 한계.
3. 재구현 종료 판정 — 사람이 서명한 동등성 체크리스트, 근거 있는 통과가 연속 두 번.
4. Node 범위 검사 — rea 는 Node `^22.23.4 || ^24.22.1 || >=26.12.1`.

## 배치

```
plugins/nereus-rea/
  .claude-plugin/plugin.json        name nereus-rea · version 0.1.0 · license MIT (형식은 nereus-l10n 과 같다)
  nereus-extension.json             routes[1] · companions[1] (rea@rea, marketplace morluto/rea)
  hooks/hooks.json                  PreToolUse matcher "Bash|Write|Edit|MultiEdit|NotebookEdit|mcp__.*" → rea-gate.mjs (timeout 10)
  hooks/scripts/rea-gate.mjs        reaGate · readRecord · 진입점(동적 import, 실패 시 rea 호출이면 차단)
  lib/rea-7.json                    도구 분류표 (생성물): {rea, tools:{이름:{runtime, keys:{키:클래스}}}}
  lib/rea-tools.mjs                 isReaTool · toolEntry · reaCommand · nodeOk · loadSettings · classifyKey
  lib/authz.mjs                     validate · inScope · originOf · isForbiddenPurpose
  lib/parity.mjs                    hashItems · score · verdict
  lib/cli.mjs                       authz init|check · parity verdict|sign · node
  scripts/probe-tools.mjs           rea `mcp` 를 띄워 tools/list 를 덤프 (Node 22 에서 실행)
  scripts/build-tool-table.mjs      덤프 → lib/rea-7.json (분류 규칙 + 도구별 예외)
  skills/rea/SKILL.md
  skills/rea/references/coverage.md · reconstruct.md · safety.md
  NOTICE · README.md
tests/fixtures/rea/tools-7.0.0.json   실측 덤프의 요약(이름·최상위 입력 키)
```

이 플러그인은 코어·형제 플러그인을 import 하지 않는다. 플러그인 안의 상대 import 는 허용한다.

## 위협 모델

막는 대상은 **에이전트의 자율 행동으로 생기는 사고**다 — 권한 없이 분석을 시작하거나, 기록·서명을 스스로 만들거나, 기록 밖으로 대상·출력·실행을 넓히는 것.
막지 못하는 것:
- 사람이 거짓으로 기록하는 것. 기록은 "사람이 진술했다"는 증거일 뿐 사실 확인이 아니다.
- 에이전트가 인코딩·간접 실행·스크립트 파일 경유로 문자열 검사를 피하는 것(nda-guard 와 같은 한계).
- `authz init` 이후 대상 파일 바꿔치기(해시는 기록 시점에만 계산한다 — 대용량 대상에서 훅 시간 초과를 막기 위해).

## 상태 파일 (사용자 프로젝트 루트 `.nereus/rea/`)

`authz init` 이 처음 쓸 때 `.nereus/rea/.gitignore`(`*`)를 만든다 — 사용자 저장소의 gitignore 를 가정하지 않는다.

| 파일 | 쓰는 쪽 | 형태 |
|---|---|---|
| `authorization.json` | **사람만** | `{version:1, basis, requester, approver, reference, purpose, mode, targets:[{path,sha256?,kind?}\|{url}], aux:[path], outputs:[path], origins:[origin], expires, recordedAt, rea:">=7.0.0 <8.0.0"}` |
| `parity.json` | 에이전트 | `{items:[{id, tier, check, source}], reviews:[{at, results:{[id]:{status, evidence?}}}]}` — `at` 은 ISO 시각, 리뷰마다 앞으로 가야 한다 |
| `parity.signature.json` | **사람만** | `{by, at, itemsHash}` |
| `out/` | rea | Evidence 내보내기·추출 결과 기본 위치 |

사람은 프롬프트의 `!` 접두 또는 자기 터미널에서 `node <플러그인>/lib/cli.mjs …` 를 실행한다.
`!` 실행이 PreToolUse 훅을 타지 않는다는 것은 Claude Code 문서상의 동작이고 이 호스트에서 실측하지 않았다 — 막히면 자기 터미널에서 실행하라고 SKILL 에 적는다.

## 권한 기록 검증 — `validate(record, {now}) → {ok, reasons[]}`

- 필수: `basis ∈ {owned, licensed, sanctioned, interop}`, `requester`, `approver`, `reference`, `purpose`, `mode ∈ {static, runtime}`, `targets[≥1]`, `expires`, `recordedAt`.
- 이름 비교는 앞뒤 공백 제거·소문자. `basis ≠ owned` 이면 `approver ≠ requester` (이유: "승인자는 요청자와 달라야 한다").
- 날짜 `YYYY-MM-DD`, UTC. `expires` 당일 23:59:59.999Z 까지 유효. `expires − recordedAt > 366일` 이면 무효.
- `isForbiddenPurpose(text)`: (보호 장치 AND 무력화) 또는 단독 금지어.
  - 보호 장치 `라이선스|license|drm|안티\s?치트|anti-?cheat|무결성|integrity|복제\s?방지|copy\s?protection|활성화|activation|인증|serial`
  - 무력화 `우회|회피|무력화|해제|제거|bypass|circumvent|disable|remove|patch\s?out|crack`
  - 단독 `크랙|키젠|keygen|cracking|warez|치트\s?(제작|개발)|cheat\s?(engine|hack)`
  - 걸리면 안 되는 예: "우리 앱 안티치트 점검", "라이선스 표기 확인", "인증 흐름 이해"
- `inScope(value, {roots, cwd, platform})`: `path.posix`/`path.win32` 로 `cwd` 기준 resolve(`..` 정리) 후, 루트와 같거나 `루트 + 구분자` 로 시작. win32 는 소문자·`\`. 심볼릭 링크는 풀지 않는다(한계).
- `originOf(url)`: `http:`·`https:` 만 `scheme://host[:port]`. 그 밖(`file:`·`data:`·`javascript:`)은 `null` — URL 키에 오면 차단.

## 도구 분류표 — `lib/rea-7.json`

`scripts/build-tool-table.mjs` 가 실측 덤프에서 만든다. 키 클래스:

| 클래스 | 게이트 판정 | 기본 규칙(키 이름) |
|---|---|---|
| `target` | `targets[].path` 또는 `aux` 안 | `path`·`paths`·`*_path`·`*_paths`·`root`·`roots`·`executable`·`working_directory` (출력 예외 제외) |
| `output` | `outputs` 또는 `<cwd>/.nereus/rea/out` 안 | `output_directory`·`output_root`·`save_path`·`snapshot_path`·`directory`·`package_tarball` |
| `url` | 오리진이 `targets[].url` 의 오리진이거나 `origins` 안 | `url`·`start_url`·`origin`·`importer_url`·`allowed_origins` |
| `endpoint` | 호스트가 `localhost`·`127.0.0.1`·`::1` | `cdp_endpoint`·`inspector_endpoint` |
| `ignore` | 검사 안 함 | 경로성이 아닌 키, 그리고 아래 예외 |

도구별 예외(호스트 파일시스템 경로가 아닌 것 / 출력인 것):
- `export_evidence_bundle.path`·`import_evidence_bundle.path` → `output`
- `export_build_environment.directory` → `output`, `check_build_task.directory` → `target`
- `device_path`(adb 장치 안 경로), `unit_path`·`parent_unit_path`(JEB 프로젝트 안 경로), `data_uri`(장치 인텐트), `inspect_gpu_code_objects.targets`·`extract_uefi_firmware.target`(경로 아님) → `ignore`
- `max_*` 로 시작하는 키 → `ignore`

`runtime` = 이름 패턴 `adb|frida|rizin|cutter|gdb|debug|browser|web_page|web_session|web_screenshot|web_execution|webmcp|web_bundle|electron_(targets|page|scenario)|javascript_runtime|native_calls|native_ui|process_scenario|build_computer|build_capture` 이거나 `endpoint` 클래스 키를 가진 도구.
정적 예외(패턴에 걸리지만 기록물만 읽는 것): `inspect_elf_debug_link`·`inspect_electron_fuses`·`compare_process_captures`.

깊은 입력(`source_map.path`, `methods[].reconstruction.source_path` 등)은 **잎 키 이름**에 기본 규칙을 적용한다.
표에 없는 도구 이름은 **차단**한다(rea 버전이 바뀌었다는 뜻 — "probe-tools → build-tool-table 로 표를 갱신하라").


### 리뷰 반영 (2026-12-02, EGM 2 + security 1)

- 진입점은 `realpath(argv[1]) === realpath(import.meta.url)` 로 판정한다 — 심볼릭 링크·`#` 경로에서 본문이 안 돌고 exit 0 이던 fail-open.
- 보호 쓰기: 기본 쓰기 도구 외에 다른 MCP 서버의 쓰기형 도구도 본다. 설정 파일은 편집 **전후의 `reaGate` 값**을 비교한다(값만 바꾸는 편집). `.claude/settings*.json` 은 `nereus-rea`·`disableAllHooks` 를 본다. 경로 비교는 대소문자 무시.
- 보호 명령: `authz init`·`parity sign` 은 따옴표를 벗긴 위치 인자 순서로 본다(문자열 안의 언급은 통과). `.nereus/rea/…` 는 `..` 를 정리한 뒤 판정하고, `.nereus` 통째 복사·`authorization.json`·`parity.signature.json` 이름·설정 파일·설치본(`pluginRoot`) 경로 쓰기, `plugin disable … nereus-rea`, `mcp add … rea` 를 막는다. `2>/dev/null`·`2>&1` 은 쓰기 표지가 아니다.
- 판별: 셸 키워드(`do`·`then`·`{`·`!`)·`nohup` 류 래퍼·`pnpm exec`·`yarn`·`-lc` 같은 묶음 옵션·백틱·`$(`·따옴표 안 명령을 본다. 첫 위치가 아닌 `rea` 는 뒤에 하위 명령 모양이 올 때만 잡는다(`grep rea x` 오탐 방지). 서버 이름 `rea-agents`·`rea2` 도 rea 다.
- 2차 재리뷰 반영: `"authz init"` 한 인자(CLI 도 공백 든 명령 거절) · `.nereus/.`·`.nereus/*` 통째 복사 · `cd` 뒤 상대경로를 cd 위치로 풀어 보호 규칙 적용 · Claude 설정도 전후 비교(nereus-rea 활성값·disableAllHooks) · 다른 MCP 서버의 쓰기 키 확장·셸 도구를 Bash 처럼 · 설치본 CLI 실행은 통과(직접 쓰기 표지만) · 콘솔 명령의 절대경로 범위 검사·백틱 · 따옴표 재판별은 원격 실행기(ssh·docker 등) 인자만 · `rea-agents` 는 실행기 뒤에서만 · parity `at` 은 ISO 시각만 순서로 친다.
- **3차 — 구조 전환** (`lib/protect.mjs`): 블랙리스트("쓰기 표지 + 보호 경로")가 라운드마다 새 표기로 뚫려 뒤집었다. 셸 명령이 보호 위치(`.nereus` 자체·`config.json`·`rea/**` 중 out/·parity.json 밖, 사용자 설정 디렉터리, `.claude` 자체·`settings*.json`·`.claude.json`·관리 설정, 설치본)를 — `~`·`$HOME`·`$CLAUDE_PLUGIN_ROOT`·`cd`·글롭·코드 문자열 안 경로까지 풀어서 — 건드리면, 그 조각이 **읽기 전용 명령 허용 목록**(cat·ls·grep·jq·sha256sum·git diff·find(삭제·실행 없이)·tar -t …)일 때만 통과한다. cp·rsync·ln 은 목적지(와 보호 디렉터리 원본)만 본다. 리다이렉트 대상은 언제나 본다. heredoc 본문은 명령이 아니다. cli.mjs 는 `authz check`·`parity verdict`·`node` 만 허용. 다른 MCP 서버 도구는 셸형 키(command·input·script…)를 Bash 처럼, 그 밖은 입력 문자열 전체에서 보호 위치를 찾는다(읽기형 이름 제외).
- 분류: `program` → target, `remote` → endpoint(`.address` 로컬만), `measure_build_task.bundle` → target, `build_task|build_consent` → runtime, `argv`·`args`·`arguments` 안의 절대경로·URL 도 검사. 콘솔 도구(`gdb_console`·rizin·cutter)의 셸 탈출(`!`·`shell`·`pipe`·`python`·`|`)은 차단.

## 게이트 — `reaGate(input, {record, recordError, settings, cwd, now, pluginRoot}) → {block, reason}`

1. **보호 쓰기**(항상, `enforce` 무관)
   - 파일 쓰기 도구(Write·Edit·MultiEdit·NotebookEdit)의 `file_path`·`notebook_path` 를 정규화해 끝이 `/.nereus/rea/authorization.json`·`/.nereus/rea/parity.signature.json` 이면 차단.
   - 경로가 설정 파일(`…/.nereus/config.json`, 사용자 `config.json`)이고 쓰는 내용(`content`·`new_string`·`edits[].new_string`·`new_source`)을 `\uXXXX` 해제한 뒤 `reaGate` 가 있으면 차단.
   - 경로가 `pluginRoot` 안이거나, `.claude/settings*.json`·`.claude.json` 이면서 내용에 `nereus-rea` 가 있으면 차단(게이트 자체를 끄는 것).
2. **보호 명령**(항상): Bash 명령을 공백 정규화한 뒤
   - `authz init`·`parity sign` 이 있으면 차단.
   - 쓰기 표지(`>`·`>>`·`tee`·`cp`·`mv`·`rm`·`ln`·`truncate`·`dd`·`sed -i`·`install`·`python`·`node`·`perl`·`ruby`) **와 함께** `.nereus/rea/` 경로(단 `.nereus/rea/out`·`.nereus/rea/parity.json` 만 가리키는 경우 제외), `reaGate`, 또는 `nereus-rea`+`settings` 가 있으면 차단.
   - 읽기(`cat`·`jq`·`grep` 등 쓰기 표지 없음)는 막지 않는다.
3. **rea 호출 판별** — 아니면 통과.
   - MCP: `isReaTool(name)` = `^mcp__(plugin_[a-z0-9-]+_)?rea(_[a-z0-9-]+)?__`. `realtime`·`readwise` 같은 서버는 잡지 않는다.
   - Bash: `reaCommand(command)` — `&&`·`||`·`;`·`|`·줄바꿈·`(`·`)` 로 나누고, 조각마다 `VAR=값`, 래퍼(`env`·`sudo`·`timeout N`·`nice`·`time`·`command`·`exec`·`xargs`·`npx`·`bunx`·`bun x`·`pnpm dlx`·`yarn dlx`·`npm exec`와 옵션 `-y`·`--yes`·`-p X`·`--package=X`)를 벗기고, `bash -c`·`sh -c` 의 인자는 다시 판별한다. 첫 토큰 basename 이 `rea`·`rea-agents`(`@버전` 분리)이면 rea 호출. 그 밖의 위치라도 토큰이 `rea-agents` 패키지 경로를 담으면 rea 호출로 본다.
   - 관리 명령(`setup`·`doctor`·`update`·`uninstall`·`help`·`--help`·`-h`·`--version`·`-v`)은 통과.
   - `rea-agent`·`rea_agents`·`reaagents` 는 차단("공식 패키지는 rea-agents").
   - `rea-video`(JuneYaooo, 다른 프로젝트)는 대상이 아니다.
4. **기록**: 없음·파싱 실패·`validate` 실패 → 차단.
5. **버전**: Bash 분석 호출의 `@버전` 이 `latest` 이거나 7.x 가 아니면 차단("`rea-agents@7` 로 고정"). MCP 는 3단계의 표 대조가 같은 역할을 한다.
6. **도구 대조**(MCP): 표에 없으면 차단. `runtime` 이고 `record.mode ≠ runtime` 이면 차단.
7. **범위**(MCP): 입력을 깊이 훑어 키 클래스별로 판정(위 표). 하나라도 벗어나면 차단하고, 이유에 어느 키가 어느 플래그(`--target`·`--aux`·`--output`·`--origin`)로 풀리는지 낸다.
8. **범위**(Bash·PowerShell 분석 호출, 명령 안의 **모든** 호출): 하위 명령 `mcp` 는 차단(도구별 검사를 우회한다). 하위 명령을 kebab→snake 로 바꿔 표에 없거나 `runtime` 이면 `mode: runtime` 요구.
   경로처럼 보이는 인자(절대·`./`·`../`·`~`·구분자 포함)는 위치 인자·일반 옵션 값이면 `targets ∪ aux`, 출력 옵션(`-o`·`--output*`·`--save*`·`--snapshot*`) 값이면 `outputs ∪ out` 안이어야 한다.
   `scheme://` 인자는 오리진 검사. 명령에 `cd`·`pushd` 가 있으면 상대경로 인자는 위치를 알 수 없어 차단.
9. 통과.

차단 이유는 항상 다음 문장으로 시작한다: "[nereus-rea] 사람의 권한 기록이 필요한 정책 차단입니다. rea 등록·설정 문제가 아니니 복구·재설치를 시도하지 마세요." — 공식 스킬의 "클라이언트 거부 시 복구" 지시와 충돌하지 않게.

설정 `reaGate.enforce`(`block` 기본·`warn`·`off`)는 3~8단계에만 적용. 기본값 ← 사용자(`$NEREUS_HOME`, win32 `%APPDATA%\nereus`, 그 밖 `~/.config/nereus` 의 `config.json`) ← 프로젝트(`<루트>/.nereus/config.json`, **조이기만** — 받아 온 저장소가 게이트를 끄지 못하게). 깨진 JSON·알 수 없는 값은 그 층을 무시. 기록은 훅 입력의 `cwd`(없으면 `process.cwd()`)에서 위로 올라가며 가장 가까운 `.nereus/rea/authorization.json` 을 찾고, 그 디렉터리가 루트(기본 출력 `out/` 의 기준)다. `warn` 의 이유는 stdout JSON(`additionalContext`·`systemMessage`)으로 낸다 — exit 0 의 stderr 는 모델에게 보이지 않는다.

진입점: stdin 을 읽고 lib 를 **동적 import** 한다. stdin 이 JSON 이 아니면 통과(도구를 알 수 없다). import·판정 중 예외가 나면, 입력이 rea 호출이거나 보호 대상 쓰기로 보이면 차단(종료 2), 아니면 통과. 진입점은 `if (process.argv[1] && import.meta.url === …)` 형태(nda-guard 와 같다).

## 동등성 체크리스트 — `parity`

- `hashItems(items)` = 키 정렬 JSON 의 sha256. 서명의 `itemsHash` 와 다르면 서명 무효.
- 결과 값 `{status:"pass"|"fail"|"untestable", evidence?}`. **`pass` 는 `evidence`(실행 명령·출력 해시·Evidence ID 중 무엇이든 비어 있지 않은 문자열)가 있어야 통과로 센다** — 없으면 `fail`.
- `score(items, review)` = 필수 중 통과 / 필수 수. 필수 0개면 `null`. 리뷰에 없는 필수는 `fail`.
- `verdict({items, reviews, signature}) → {done, score, stalled, needsHuman[], reasons[]}`
  - `done` = 서명 유효, 필수 ≥ 1, 마지막 두 리뷰 모두 필수 전부 통과.
  - 마지막 리뷰의 `untestable` 필수 → `done=false`, `needsHuman` 에.
  - `stalled` = 리뷰 ≥ 3 이고 마지막 점수 ≤ 세 번째 전 점수(세 리뷰 동안 순증가 없음)이며 마지막 점수 < 1.
- 권고 판정이다(코어 finish 에 끼어들 확장점이 없다). 항목과 서명은 사람이 쥐고, SKILL 은 완료 보고에 `parity verdict` 출력 전문을 붙인다.

## CLI — `node plugins/nereus-rea/lib/cli.mjs <명령>`

| 명령 | 인자 | 출력 | 종료 |
|---|---|---|---|
| `authz init` | `--basis --requester --approver --reference --purpose --mode --target(반복) [--aux] [--output] [--origin] --expires [--root] [--force]` | 기록 JSON. 파일 대상은 sha256, 디렉터리는 `kind:"dir"`, URL 은 `{url}`, 없는 경로는 오류. `recordedAt` 오늘(UTC). `.gitignore` 생성 | 0 · 검증 실패·필수 누락·기존 기록(`--force` 없음) 1 |
| `authz check` | `[--root]` | `{ok, reasons}` | 0 · 1 |
| `parity verdict` | `[--root]` | verdict JSON (`parity.json` 없으면 `{done:false, reasons:["parity.json 없음"]}`) | done 0 · 아니면 1 |
| `parity sign` | `--by NAME [--root]` | `{by, at:ISO, itemsHash}` | 0 · `parity.json` 없음 1 |
| `node` | — | `{version, ok, required}` | 0 · 1 |

## 대상 분기 (SKILL 표)

| 대상 | 담당 |
|---|---|
| 배포 산출물·패키지·펌웨어·캡처·웹·런타임 | rea 공식 스킬 |
| JAR·WAR·`.class` | rea 아카이브 인벤토리 + `jadx`/`cfr` (rea 지원표에 Java 디컴파일 없음 — 한계) |
| 영상 | `nereus:montage` (rea-video 정책·비용 게이트) |
| 웹 애니메이션·모션 | reanimate (사용자 승인 뒤 프로젝트 범위, 커밋 고정) |
| UI·화면 디자인 | rea 브라우저 관찰 + `nereus:design` |
| 정지 이미지 | 모델이 직접 본다 |

## 위험과 대응

| 위험 | 대응 |
|---|---|
| 에이전트 자기 승인·게이트 끄기 | 1·2단계(항상). 인코딩·간접 실행 우회는 한계로 명시 |
| 분류표 밖 키·도구로 허용 쪽 실패 | 표에 없는 도구 차단, 경로성 키 전수 분류를 테스트로 강제 |
| 상류 버전 변경 | 표 밖 도구 차단 + Bash `@7` 고정 + 갱신 스크립트 두 개 |
| 정상 호출 오탐으로 게이트를 끄게 됨 | (도구, 키) 단위 분류, 기본 출력 위치, 이유에 풀 플래그 안내 |
| 훅 실패 시 통과 | 동적 import + rea·보호 입력이면 차단 |
| 공식 스킬의 "복구" 지시와 충돌 | 차단 문구 첫 문장 고정 |
| 비밀·제3자 코드가 근거에 남음 | `.nereus/rea/.gitignore` 생성, 보고서에 원문 비전재(safety.md), 끝나면 `reset_investigation` |
| 진입점 이중화 | 게이트는 MCP 층이라 공통. 분기·체크리스트는 우리 스킬로 들어올 때만 — 한계 |
| 모든 Bash·쓰기·MCP 호출에 훅 지연 | Node 기동 1회(수십 ms). 판정은 문자열·작은 JSON 만 — 대상 파일을 읽지 않는다 |
| Node 범위 미달 | `cli.mjs node`, SKILL §1 |

## 기각한 대안

- **`permissions.deny`/`ask`**: 기록·만료·범위·모드를 볼 수 없다. 274개 도구에 매번 사람 확인은 실용적이지 않다.
- **rea 자체 승인**: 없다("REA does not require permission grants").
- **rea MCP 를 컨테이너에서 대상만 읽기 전용 마운트**: 파일시스템으로 범위를 강제하므로 가장 강하다. 하지만 사용자 PC(macOS·Windows)에 Docker 를 요구하고, Hopper·IDA·adb·브라우저 같은 호스트 엔진·장치에 닿지 못한다. 기본으로 두지 않고, Linux 서버에서는 safety.md 에 권장 경로로 적는다(이 호스트의 실측도 그렇게 했다).
- **코어·montage 안에 두기**: 코어는 도메인을 모르고, montage 는 영상 제작 절차다.
- **대상 판별·진단·원장 구현**: rea 가 이미 하고, 버전마다 낡는다.
- **leanrea**: Evidence 보존·내보내기·누락 링크 확인이 rea MCP 에만 있다.
- **공식 스킬 사본 동봉**: 계속 바뀐다.
