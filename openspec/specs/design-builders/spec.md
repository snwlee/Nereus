# design-builders Specification

## Purpose
디자인 요청의 페이지 종류를 구분해 알맞은 빌더로 연결하고, 명시적인 레퍼런스에서 얻은 스타일 근거를 방향 브리프에 전달하는 방법을 정의한다.

## Requirements

### Requirement: 대상의 페이지 종류를 기준 표로 분류한다
<!-- id: design-builders.page-kind -->
<!-- enforced: tests/skills/design-page-kind.test.ts -->

`pageKind({ brief, files })` MUST `{ kind, signals }` 를 반환한다. `kind` 는 `landing`·`app`·`unknown` 이다.
- 분류: app 신호가 하나라도 있으면 `app`, landing 신호만 있으면 `landing`, 둘 다 없으면 `unknown`.
- 브리프 매칭: 브리프를 소문자로 바꾼다. 한글이 든 신호는 부분 문자열, 그 밖의 신호는 정규식 이스케이프 후 `\b신호s?\b` 로 찾는다(영어 복수형 허용).
- 파일 매칭: 경로를 `/`·`\` 로 나눈 세그먼트를 소문자로 바꾸고, 마지막 세그먼트는 확장자를 뗀 이름으로도 비교한다. 정확 일치만 본다. `files` 가 없으면 빈 배열.
- `signals` 순서: landing 브리프 신호(기준 표 순서) → landing 파일 신호(`file:` + 세그먼트, files 순서) → app 브리프 → app 파일. 중복 없음.

기준 표:

| 종류 | 출처 | 신호 |
|---|---|---|
| landing | 브리프 | 랜딩, 마케팅 페이지, 마케팅 사이트, 회사 소개, 홈페이지, 웹사이트, 프로모션 페이지, 제품 소개 페이지, 브랜드 사이트, 포트폴리오 사이트, landing, landing page, marketing page, marketing site, homepage, website, company site |
| app | 브리프 | 대시보드, 관리자, 관리 화면, 관리 페이지, 어드민, 백오피스, 편집기, 앱 화면, 설정 화면, dashboard, admin, back office, backoffice, settings page |
| landing | 파일 | landing, (landing), (marketing) |
| app | 파일 | admin, dashboard, settings, (admin), (dashboard), (app) |

폼·form·로그인·회원가입·결제·설정·table·editor 는 신호가 아니다.

#### Scenario: 파일 없는 신규 랜딩
- **WHEN** 브리프 "카페 랜딩페이지 만들어줘", 파일 없음
- **THEN** `{ kind: "landing", signals: ["랜딩"] }`

#### Scenario: 회사 웹사이트
- **WHEN** 브리프 "Build our company website"
- **THEN** `kind` 는 `landing`

#### Scenario: 복수형
- **WHEN** 브리프 "three marketing pages for the launch"
- **THEN** `kind` 는 `landing`

#### Scenario: 문의 폼이 있는 랜딩
- **WHEN** 브리프 "문의 폼과 회원가입 버튼이 있는 랜딩"
- **THEN** `kind` 는 `landing`

#### Scenario: 한 대상에 랜딩과 대시보드
- **WHEN** 브리프 "마케팅 사이트와 관리자 대시보드"
- **THEN** `kind` 는 `app`

#### Scenario: 관리 화면 반례
- **WHEN** 브리프 "프로모션 페이지 관리 화면"
- **THEN** `kind` 는 `app`

#### Scenario: 알려진 오분류(landing → app)
- **WHEN** 브리프 "대시보드 미리보기 섹션이 있는 SaaS 랜딩"
- **THEN** `kind` 는 `app` (사용자가 종류를 말하면 CLI `--kind` 로 바꾼다)

#### Scenario: 단어 경계 — administration 은 admin 이 아니다
- **WHEN** 브리프 "Administration platform landing page"
- **THEN** `kind` 는 `landing`

#### Scenario: 앱 내부 marketing 폴더
- **WHEN** 브리프 없음, 파일 `src/lib/marketing/sync.ts`
- **THEN** `kind` 는 `unknown`

#### Scenario: 확장자를 뗀 파일 이름
- **WHEN** 브리프 없음, 파일 `src/pages/Landing.tsx`
- **THEN** `{ kind: "landing", signals: ["file:landing"] }`

#### Scenario: 브리프는 랜딩, 파일은 앱
- **WHEN** 브리프 "랜딩", 파일 `src/admin/Users.tsx`
- **THEN** `kind` 는 `app`

#### Scenario: Windows 경로 구분자의 라우트 그룹
- **WHEN** 파일 `src\app\(marketing)\page.tsx`
- **THEN** `{ kind: "landing", signals: ["file:(marketing)"] }`

#### Scenario: signals 순서와 중복 제거
- **WHEN** 브리프 "랜딩 랜딩 대시보드", 파일 `src/landing/a.tsx`
- **THEN** `signals` 는 `["랜딩", "file:landing", "대시보드"]`

#### Scenario: 신호 없음
- **WHEN** 브리프 "버튼 색 바꿔줘"
- **THEN** `{ kind: "unknown", signals: [] }`

### Requirement: 허용 id 가 활성이고 실행 가능할 때만 taste-skill 을 빌더로 고른다
<!-- id: design-builders.builder -->
<!-- enforced: tests/skills/design-page-kind.test.ts -->

- `tasteState(inventory, enabledMaps)` MUST 이름이 정확히 `taste-skill@taste-skill` 인 인벤토리 항목만 본다. `installed` 는 항목이 있으면 true. `enabled` 는 `enabledMaps`(뒤가 앞을 덮는 `enabledPlugins` 맵 배열) 를 차례로 적용한 최종값이 `true` 일 때 true, 맵에 값이 없으면 항목의 `enabled`. `version` 은 항목의 `version ?? null`. 항목이 없으면 `{ installed: false, enabled: false, version: null }`.
- `readiness({ nodeVersion, chromePath })` MUST `{ ok, notReady }` 를 낸다. `/^v?(\d+)/` 로 뽑은 주 버전이 22 미만이거나 뽑을 수 없으면 `node<22`, `chromePath` 가 `null`·`undefined`·`""` 이면 `no-chrome`, 이 순서.
- `builderFor(kind, { taste, ready })` MUST 아래 표를 위에서부터 처음 맞는 행으로 고른다. 결과에 값이 없는 키는 넣지 않는다.

| 조건 | 결과 |
|---|---|
| kind 가 landing 이 아님 | `{ builder: "default" }` |
| `!taste.installed` | `{ builder: "default", install: TASTE_INSTALL, notReady? }` |
| `!taste.enabled` | `{ builder: "default", enable: TASTE_ENABLE, notReady? }` |
| `!ready.ok` | `{ builder: "default", notReady }` |
| 그 밖 | `{ builder: "taste-skill", skill: "taste-skill:design-taste-frontend" }` |

  `notReady?` 는 `ready.ok` 가 false 일 때만 넣는다.
- `TASTE_INSTALL` MUST `["nereus:skill-audit 로 Leonxlnx/taste-skill 점검", "claude plugin marketplace add Leonxlnx/taste-skill", "claude plugin install taste-skill@taste-skill --scope project"]`, `TASTE_ENABLE` MUST `["claude plugin enable taste-skill@taste-skill --scope project"]` 이다.
- `versionNote(taste)` MUST 설치돼 있고 `version` 이 `"2.5.1"` 이 아니면 문자열을 낸다: 버전이 있으면 `"taste-skill <version> 은 Nereus 가 기준으로 삼은 2.5.1 과 다르다 — skill-audit 로 다시 점검"`, 없으면 `"taste-skill 버전을 알 수 없다 — skill-audit 로 다시 점검"`. 그 밖은 `null`.

#### Scenario: 실행 가능한 랜딩
- **WHEN** landing, 설치·활성, 요건 충족
- **THEN** `{ builder: "taste-skill", skill: "taste-skill:design-taste-frontend" }`

#### Scenario: 앱 대상
- **WHEN** app, 설치·활성, 요건 충족
- **THEN** `{ builder: "default" }`

#### Scenario: 미설치이면서 요건 미충족
- **WHEN** landing, 미설치, `ready` 는 `{ ok: false, notReady: ["node<22"] }`
- **THEN** `{ builder: "default", install: TASTE_INSTALL, notReady: ["node<22"] }`

#### Scenario: 설치됐지만 비활성
- **WHEN** landing, 설치·비활성, 요건 충족
- **THEN** `{ builder: "default", enable: TASTE_ENABLE }`

#### Scenario: 프로젝트 설정이 켠다
- **WHEN** 항목 `enabled: false`, `enabledMaps` 가 `[{}, { "taste-skill@taste-skill": true }]`
- **THEN** `tasteState` 의 `enabled` 는 true

#### Scenario: 사본 마켓
- **WHEN** 인벤토리에 `taste-skill@copycat` 만 있음
- **THEN** `{ installed: false, enabled: false, version: null }`

#### Scenario: Node 20 호스트, 브라우저 없음
- **WHEN** `readiness({ nodeVersion: "v20.20.2", chromePath: "" })`
- **THEN** `{ ok: false, notReady: ["node<22", "no-chrome"] }`

#### Scenario: 버전 불명
- **WHEN** `versionNote({ installed: true, enabled: true, version: null })`
- **THEN** `"taste-skill 버전을 알 수 없다 — skill-audit 로 다시 점검"`

### Requirement: CLI 는 대상 하나의 빌더 선택을 JSON 한 줄로 내고 기록한다
<!-- id: design-builders.cli -->
<!-- enforced: tests/skills/design-page-kind-cli.test.ts -->

`main({ argv, env, cwd, home, platform, out, err })` MUST 종료코드를 반환한다. 파일 끝의 진입부는 `process` 값으로 이를 부르고 그 코드로 끝낸다.

인자:
1. `util.parseArgs({ args: argv, allowPositionals: true, strict: true, options: { files: { type: "string" }, kind: { type: "string" }, fallback: { type: "string" }, setup: { type: "boolean" } } })`. 첫 위치 인자가 브리프(없으면 `""`). 파싱 예외는 `err` 에 이유를 쓰고 2.
2. `--files` 는 쉼표로 나누고 앞뒤 공백을 지운 뒤 빈 항목을 버린다.
3. `--kind` 는 `landing`·`app` 만 받는다. 종류를 그 값으로 바꾸고 `signals` 끝에 `kind-override` 를 더한다. 그 밖의 값은 2.
4. `--fallback` 이 있으면 빈 문자열이면 2. 아니면 빌더 선택 없이 기록만 하고 0.
5. 검사 순서는 1 → 3 → 4 다. 두 번째부터의 위치 인자는 무시한다.
6. `--setup` 은 1 바로 뒤에 본다. `--kind`·`--fallback` 과 함께면 2. 아니면 기록 없이 `out` 에 `{ taste, next?, notReady?, versionNote?, envOverrides? }` 한 줄을 내고 0. `next` 는 미설치면 `TASTE_INSTALL`, 설치·비활성이면 `TASTE_ENABLE`, 그 밖은 없음. 설치·활성·요건 판정은 빌더 선택과 같다. setup SKILL 이 이 출력으로 진단하고 `next` 를 사용자 승인 뒤 실행한다.

빌더 선택 출력: `out` 에 `{ kind, signals, builder, skill?, install?, enable?, notReady?, versionNote?, installShown?, envOverrides? }` 한 줄. 값이 없는 키는 넣지 않는다. 종료코드 0.
- 인벤토리: `readInventory({ pluginsFile: home/.claude/plugins/installed_plugins.json, settingsFile: home/.claude/settings.json })`. 활성 맵: `home/.claude/settings.json`, `cwd/.claude/settings.json`, `cwd/.claude/settings.local.json` 의 `enabledPlugins` 를 이 순서로(읽지 못한 파일은 `{}`).
- 설치 범위: `installed_plugins.json` 의 `taste-skill@taste-skill` 기록 중 이 `cwd` 에 적용되는 첫 기록만 설치로 본다 — `scope` 가 없거나 `user`·`managed` 면 적용, `project`·`local` 은 `cwd` 가 `projectPath` 이거나 그 하위일 때만. 적용되는 기록이 없으면 미설치. `version` 은 그 기록의 값.
- `versionNote` 는 kind 가 landing 일 때만 넣는다.
- `installShown`: `install` 이 나올 차례인데 이 `cwd` 의 기록에 이미 `install` 이 있는 줄이 있으면, `install` 대신 `installShown: true` 를 넣는다.
- Node: `env.NEREUS_NODE_VERSION` 이 정의돼 있으면 그 값, 아니면 `process.version`. 브라우저: `env.NEREUS_CHROME_PATH` 가 정의돼 있으면 그 값, 아니면 `findChrome({ env, platform })`. 정의돼 있던 변수 이름은(값이 빈 문자열이어도) `envOverrides` 에 담는다.

기록: `cwd/.nereus/design/builder-log.jsonl` 에 한 줄을 덧붙인다. 디렉터리가 없으면 만든다. 실패하면 `err` 에 경고만 쓰고 종료코드는 바꾸지 않는다.
- 빌더 선택: `{ at, brief, files, ...출력 }`
- 폴백: `{ at, brief, files, fallback }`
- `at` 은 `new Date().toISOString()`. `brief` 는 앞 200자만 남긴다(`.nereus/` 는 이미 git 제외 대상이다).

`findChrome({ env, which, exists, platform })`:
1. `env.CHROME_PATH` 가 있고 `exists` 면 그 값.
2. `which` 로 `google-chrome`·`google-chrome-stable`·`chromium`·`chromium-browser`·`microsoft-edge`·`msedge` 중 처음 찾은 것.
3. `platform === "darwin"` 일 때만 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`·`/Applications/Chromium.app/Contents/MacOS/Chromium`·`/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge` 중 존재하는 첫 것.
4. `platform === "win32"` 일 때만 `ProgramFiles`(기본 `C:\Program Files`) 아래 `Google\Chrome\Application\chrome.exe`, `ProgramFiles(x86)`(기본 `C:\Program Files (x86)`) 아래 `Microsoft\Edge\Application\msedge.exe` 중 존재하는 첫 것.
5. 없으면 `null`.

#### Scenario: 설치 기록 없음
- **WHEN** 빈 home, 브리프 "카페 랜딩"
- **THEN** `builder` 는 `default`, `install` 길이 3, 기록 한 줄에 `brief` 가 있다

#### Scenario: 설치 안내는 프로젝트당 한 번
- **WHEN** 같은 cwd 에서 위 호출을 두 번
- **THEN** 두 번째 출력에는 `install` 대신 `installShown: true`

#### Scenario: Node 20 호스트
- **WHEN** 허용 id 설치·활성, `env` 에 `NEREUS_NODE_VERSION=v20.20.2`, `NEREUS_CHROME_PATH=""`
- **THEN** `notReady` 는 `["node<22", "no-chrome"]`, `envOverrides` 는 두 이름

#### Scenario: 실행 가능
- **WHEN** 허용 id 설치·활성(2.5.1), `NEREUS_NODE_VERSION=v24.0.0`, `NEREUS_CHROME_PATH=/usr/bin/chromium`
- **THEN** `builder` 는 `taste-skill`, `versionNote` 키 없음

#### Scenario: 프로젝트 settings.local 로 켬
- **WHEN** 사용자 settings 는 false, `cwd/.claude/settings.local.json` 은 true
- **THEN** `enable` 키 없음

#### Scenario: --kind 로 바꿈
- **WHEN** 브리프 "대시보드", `--kind landing`
- **THEN** `kind` 는 `landing`, `signals` 마지막은 `kind-override`

#### Scenario: --files
- **WHEN** `--files "src/admin/a.tsx, src/landing/b.tsx,"`
- **THEN** `kind` 는 `app`

#### Scenario: 잘못된 인자
- **WHEN** `--kind unknown` · `--kind` 값 없음 · `--nope` · `--fallback ""`
- **THEN** 각각 종료코드 2

#### Scenario: setup 진단
- **WHEN** 미설치 home, `--setup`
- **THEN** `next` 는 `TASTE_INSTALL`, 기록 파일은 생기지 않는다

#### Scenario: 폴백 기록
- **WHEN** 브리프 "카페 랜딩", `--fallback "gate.mjs 실행 오류"`
- **THEN** 기록 마지막 줄은 `brief` 와 `fallback` 을 담고, `out` 에는 쓰지 않는다

#### Scenario: 다른 프로젝트에만 설치
- **WHEN** 기록이 `{ scope: "project", projectPath: 다른 경로 }` 하나
- **THEN** `install` 길이 3, `enable` 키 없음

#### Scenario: 이 프로젝트 하위 폴더
- **WHEN** 기록 `{ scope: "project", projectPath: R }`, `cwd` 는 `R/web`
- **THEN** `builder` 는 `taste-skill`

#### Scenario: 긴 브리프
- **WHEN** 브리프 300자
- **THEN** 기록의 `brief` 길이는 200

#### Scenario: 기록 실패
- **WHEN** `cwd/.nereus` 가 파일이라 디렉터리를 만들 수 없음
- **THEN** 종료코드 0, `out` 에 빌더 선택 한 줄, `err` 에 경고

#### Scenario: findChrome 플랫폼 구분
- **WHEN** `platform: "linux"`, Windows 경로만 존재
- **THEN** `null`

### Requirement: SKILL 문서가 호출 금지·재분류·설치 안내를 적는다
<!-- id: design-builders.docs -->
<!-- enforced: tests/skills/design-builders-docs.test.ts -->

- design SKILL.md MUST 다음 문자열을 담는다: `node "${CLAUDE_PLUGIN_ROOT}/skills/design/scripts/page-kind.mjs"`, "builder 가 default 면 taste-skill 을 부르지 않는다", "taste-skill `gate.mjs` 통과는 완료 조건이 아니다", `--fallback`, "builder-log.jsonl", "kind 와 signals 를 한 줄로 알린다", "page-kind.mjs 가 실패하면 default".
- setup SKILL.md MUST 다음을 담는다: `claude plugin marketplace add Leonxlnx/taste-skill`, `claude plugin install taste-skill@taste-skill --scope project`, "Node 22+".
- doctor SKILL.md 의 description MUST "trigger-overlap" 을 담는다.

#### Scenario: design 문구
- **WHEN** design SKILL.md 를 읽는다
- **THEN** 일곱 문자열이 모두 있다

#### Scenario: setup·doctor 문구
- **WHEN** setup·doctor SKILL.md 를 읽는다
- **THEN** 위 문자열이 있다

### Requirement: nereus 매니페스트 버전이 일치하고 올라간다
<!-- id: design-builders.version -->
<!-- enforced: tests/skills/design-builders-docs.test.ts -->

`plugins/nereus/.claude-plugin/plugin.json` 과 `.claude-plugin/marketplace.json` 의 nereus 버전 MUST 같고, `0.32.5` 가 아니다.

#### Scenario: 버전 비교
- **WHEN** 두 파일의 nereus 버전을 읽는다
- **THEN** 같고 `0.32.5` 가 아니다

### Requirement: doctor 와 라우터가 트리거 겹침을 알린다
<!-- id: design-builders.notice -->
<!-- enforced: tests/skills/design-builders-docs.test.ts, tests/lib/plugin-curated.test.ts -->

- `CURATED` MUST `pair: ["taste-skill", "nereus"]`, `kind: "trigger-overlap"` 항목을 가진다. 매칭은 기존 `curatedConflicts` 의 마켓 접미 제거 방식이라 사본 마켓의 taste-skill 도 경고 대상이다 — 빌더로는 고르지 않지만 같은 이름의 스킬이 같은 요청에 걸릴 수 있다.
- `ROUTES` 의 nereus:design `why` MUST "taste-skill 은 랜딩일 때만" 을 담는다.

#### Scenario: 정본과 nereus 가 활성
- **WHEN** `taste-skill@taste-skill`·`nereus@nereus` 활성 인벤토리로 `curatedConflicts`
- **THEN** `trigger-overlap` 충돌 하나, severity 는 기존 `curatedConflicts` 의 고정값 `MEDIUM`

#### Scenario: 사본 마켓도 경고
- **WHEN** `taste-skill@copycat`·`nereus@nereus` 활성
- **THEN** `trigger-overlap` 충돌 하나

#### Scenario: 라우터 문구
- **WHEN** `ROUTES` 에서 nereus:design 을 찾는다
- **THEN** `why` 에 "taste-skill 은 랜딩일 때만" 이 있다

### Requirement: 명시적 레퍼런스에 한해 direction 전에 스타일 규칙을 추출한다

디자인 요청에 사용할 레퍼런스가 명시된 경우 선택형 추출 절차를 사용할 수 있다. 이 절차를 사용하면 기존 디자인 경로에 CSS 토큰과 수치 규칙, 대상에 맞는 새 컴포넌트 또는 장면 하나를 담은 편집 가능한 HTML을 저장하고 direction 브리프에 연결해야 한다(MUST). 증거는 측정·추정·미관찰로 표시한다.

#### Scenario: 스크린샷 한 장을 제공한다

- **WHEN** 사용자가 디자인 레퍼런스로 스크린샷을 준다
- **THEN** 눈에 보이는 값을 근거로 기록하고 프레임에서 볼 수 없는 상태와 모션을 미관찰로 표시한다
- **AND** 원본 자산·이름·문구를 옮기지 않은 HTML과 적용할 규칙을 shape 브리프에 연결한다

#### Scenario: URL 또는 기존 조사 결과를 제공한다

- **WHEN** 사용자 요청의 레퍼런스가 URL 또는 이미 수집된 자료다
- **THEN** 현재 요청과 출처·관찰 조건이 일치하는 근거를 재사용하고, 현재 화면을 렌더링해 관찰하거나 사이트를 조작할 때는 Orca 기본 프로필을 사용한 뒤 연 탭을 닫는다
- **AND** 해당 경로를 사용할 수 없으면 확인할 수 있는 자료만 기록하고 나머지는 미관찰로 표시한다
- **AND** 모션 타이밍은 관찰 근거가 있는 경우에만 규칙으로 전달한다

#### Scenario: 레퍼런스가 없다

- **WHEN** 사용자가 참조할 레퍼런스를 명시하지 않는다
- **THEN** 추출 없이 기존 빌더와 direction·visual 흐름으로 진행한다
