# Design — design-landing-builder

관련 문서: `proposal.md`(같은 폴더), `specs/design-builders/spec.md`(규칙의 정본).

## Context
현재 흐름(`plugins/nereus/skills/design/SKILL.md`): 0 generate(ui-ux-pro-max 후보) → 1 direction → 구현(담당 에이전트) → 2 visual → finish 게이트.
빌더 선택 코드는 없다. 기존 design 스펙은 `openspec/specs/design-motion` 뿐이고, 이 변경은 새 capability `design-builders` 를 추가한다.
재사용하는 기존 코드:
- `plugins/nereus/hooks/scripts/lib/plugin-inventory.mjs` `readInventory` — 설치기록 + 사용자 settings 의 `enabledPlugins`. 읽기 실패는 빈 목록. 프로젝트 settings 는 읽지 않으므로 CLI 가 따로 합친다.
- `plugins/nereus/hooks/scripts/lib/exec.mjs` `which(cmd)` — 현재 프로세스의 PATH 탐색, 없으면 null.
- `plugins/nereus/skills/setup/scripts/companions.mjs` — 설치 명령을 id·marketplace 에서 유도하는 규약(`TASTE_INSTALL` 뒤 두 줄이 이를 따른다), `import.meta.url` CLI 진입 판별.

## 용어
- **impeccable**: 동반 플러그인. `shape`(코드 전 방향 비평), `critique`·`audit`(렌더 후 비평).
- **direction / visual 라운드**: 위 비평을 `design-feedback.mjs record` 로 기록한 것. 그 결과는 "비평 결과" 라 부른다.
- **대상**: 한 번에 만드는 페이지·화면 하나와 그 파일들.
- **종류 분류**: `pageKind` 가 대상을 landing·app·unknown 으로 나누는 것.
- **빌더 선택**: `builderFor` 가 `taste-skill` 또는 `default` 를 고르는 것. `default` 는 지금까지의 구현 방식이다.
- **폴백**: taste-skill 로 시작했다가 실행 중 실패해 `default` 로 바꾸는 것. 처음부터 `default` 가 선택된 경우는 폴백이 아니다.
- **허용 id**: `taste-skill@taste-skill`. 빌더로 인정하는 유일한 설치 이름.
- **`--kind`**: 사용자가 말한 종류로 분류를 바꾸는 CLI 옵션. 그 흔적이 signals 의 `kind-override`.
- **`envOverrides`**: 테스트용 환경변수(`NEREUS_NODE_VERSION`·`NEREUS_CHROME_PATH`)가 쓰였다는 표시.
- **router**: `plugins/nereus/hooks/scripts/lib/router.mjs` — 프롬프트마다 "이 요청은 nereus:X 대상" 한 줄을 주입한다. 지목만 하고 실행을 막지 않는다.
- **dealt moment(연출 순간)**: taste-skill SKILL.md 가 페이지마다 요구하는 연출 장면.

## Proposed Architecture

```text
대상의 브리프·파일
  └─ page-kind.mjs main()
       ├─ pageKind      → kind, signals            (종류 분류)
       ├─ tasteState    ← readInventory + 활성 맵 3개
       ├─ readiness     ← Node 버전, findChrome
       ├─ builderFor    → builder, install|enable, notReady   (빌더 선택)
       └─ builder-log.jsonl 에 한 줄
  ▼
builder=taste-skill: 0단계 건너뜀 → 1 direction(브리프 직접) → taste-skill:design-taste-frontend → 2 visual → finish
builder=default:     0단계 → 1 direction → 기존 구현(taste-skill 부르지 않음)       → 2 visual → finish
```

### 순서와 규칙
아래는 design SKILL.md 문구로 에이전트에게 지시한다. 함수 테스트 대상이 아니며, docs 테스트는 문구가 있는지만 확인한다.
- **분류 시점**: 0단계(design SKILL.md `## 3단계` 안의 `### 0. generate`)보다 먼저, 대상마다 한 번.
- **분류 실패**: `page-kind.mjs` 가 0 이 아닌 코드로 끝나거나 출력이 JSON 이 아니면 그 대상은 default 로 만들고 사용자에게 한 줄로 알린다.
- **0단계**: taste-skill 이면 ui-ux-pro-max 후보 생성은 건너뛰고 direction 브리프를 직접 쓴다(기존 SKILL.md "생성기가 없으면 브리프를 직접 쓴다" 와 같다). 0단계 파일이 이미 있으면 그것을 쓴다.
- **사용자에게 알림**: kind 가 `unknown`·`app` 이면 kind 와 signals 를 한 줄로 알린다. 사용자가 종류를 말하면 `--kind` 로 다시 부른다.
- **섞인 요청**: 한 요청에 랜딩과 앱 화면이 같이 있으면 대상마다 그 대상만 설명하는 브리프와 파일 목록으로 따로 부른다. 나눌 수 없으면 app 이다.
- **완료 조건**: taste-skill `scripts/gate.mjs` 통과는 완료 조건이 아니다. 완료는 visual 라운드와 nereus finish 게이트가 정한다.
- **비평 충돌**: `gate.mjs` 결과와 impeccable 비평 결과가 다르면 impeccable 기준으로 고친다. 한 대상의 visual 이 연속 두 번 REVISE 이면 `--fallback "visual 연속 REVISE"` 로 기록하고 그 대상은 default 로 고친다.
- **폴백**: taste-skill 을 부를 수 없거나 도중 오류로 멈추면 `page-kind.mjs "브리프" --files … --fallback "사유"` 로 기록하고, 이미 만들어진 파일로 곧바로 visual 라운드를 받은 뒤 default 로 고친다.

### 종류 분류의 근거 (규칙은 spec)
- 일반어(폼·form·로그인·회원가입·결제·설정·table)는 랜딩에도 흔하다. `form` 은 `platform` 같은 부분 문자열 오탐도 낸다.
- `editor` 는 "photo editor app landing" 같은 제품 랜딩 브리프에 흔해서 영어 신호에서 뺐다. 한국어 "편집기" 는 남겼다.
- 파일 신호에서 `marketing` 단독은 `src/lib/marketing/` 같은 앱 내부 코드에 걸려서 뺐다.
- 기준 표는 위 시나리오에서만 검증됐다. 실제 브리프 표본으로 잰 정확도는 없다 — Risks.

### 실행 요건의 근거
- 상류 SKILL.md [28행](https://github.com/Leonxlnx/taste-skill/blob/952435f63acece7d2fcb4b4d3c1786c1c43603e0/skills/taste-skill/SKILL.md?plain=1#L28): "It needs Node 22+ and Chrome, Edge or Chromium". 빌드 첫 단계부터 그 스크립트를 쓴다 — 172행 `gate.mjs --start`, 200–201행 `start.mjs deal`·`css`. 그래서 요건은 검증만이 아니라 빌드에 필요하다.
- Node 는 `process.version` 이다. taste-skill 스크립트도 같은 PATH 의 `node` 로 돈다고 가정한다.
- 브라우저 탐색 순서는 Nereus 가 정했다(상류 탐색 로직은 확인하지 않았다). Playwright 가 내려받은 Chromium 은 PATH 에 없어 `no-chrome` 이 될 수 있다 — `CHROME_PATH` 로 지정한다.

## Alternatives Considered
| 대안 | 기각·채택 사유 |
|---|---|
| taste-skill 을 모든 대상에 쓴다 | 상류 SKILL.md 7–8·44–45행이 모든 페이지에 히어로 진입과 dealt moment 를 지시한다. 히어로가 없는 대시보드·폼에도 그 연출을 넣도록 요구하게 된다 |
| 에이전트(LLM)가 매번 분류 | 같은 입력에도 결과가 달라질 수 있어 테스트로 고정할 수 없다. 결정적 분류 + `--kind` 로 대신한다 |
| taste-skill description 을 좁힌 포크 | 상류 갱신을 받으려면 포크를 계속 맞춰야 한다 |
| SKILL 문구만("랜딩이면 taste-skill") | 판단이 에이전트마다 달라 테스트로 고정할 수 없고, 설치·활성·실행 요건 확인이 빠진다 |
| 사용자가 매번 빌더를 고름 | design 작업마다 질문이 하나 늘어난다. 결정적 분류로 기본값을 정하고, 틀리면 사용자가 종류를 말해 `--kind` 로 바꾼다 |
| 라우터로 자동 분기 | 라우터는 지목만 하고 실행을 막지 못한다. 문구만 더한다 |
| 사용자 범위(`--scope user`) 설치 | **기각, 프로젝트 범위 채택.** 사용자 범위면 모든 프로젝트에서 description 이 걸린다. 프로젝트 범위는 랜딩 저장소에만 켜져 자동 호출 위험이 그 저장소로 줄어든다 |
| 이미 있는 `hallmark` 스킬을 랜딩 빌더로 | 이 호스트의 사용자 스킬일 뿐 Nereus 동반 플러그인이 아니어서 다른 PC 에서 있다고 볼 수 없다. 동반 플러그인으로 들이는 것은 별도 변경이다 |

## Risks & Mitigations
| 위험 | 영향 | 대응 |
|---|---|---|
| taste-skill 이 nereus:design 밖에서 자동 호출 | 앱 화면에 히어로·dealt moment 지시 | 차단은 하지 않는다. 아래 목록 참고 |
| 키워드 오분류(양방향) | 랜딩을 놓치거나 앱에 랜딩 규칙 | 기준 표·반례 시나리오, `unknown`·`app` 이면 사용자에게 알리고 `--kind`, visual 라운드가 최종 |
| 서드파티 스킬 설치(고정 불가) | 상류 변경이 그대로 들어온다. `claude plugin install` 에 버전·커밋 고정 옵션이 없다(Claude Code 2.1.335 `--help`, 2026-12-03) | 설치 안내 첫 단계가 `nereus:skill-audit`, 허용 id 정확 일치, 버전이 2.5.1 이 아니거나 모르면 `versionNote` |
| 프로젝트 범위 설치의 탐지 | `readInventory` 는 첫 설치기록만 보고 범위를 보지 않는다 | CLI 가 설치기록의 `scope`·`projectPath` 로 이 cwd 에 적용되는 기록만 설치로 본다(Claude Code 2.1.335 본체의 적용 판정 확인, 리뷰에서 발견). 활성 맵은 cwd 의 프로젝트 settings 를 읽으므로 하위 폴더에서 부르면 프로젝트 활성 설정을 놓칠 수 있다 — 남은 한계 |
| PATH 가 다른 셸(nvm 등) | readiness 오판 | 가정 문서화, 실패 시 폴백 |
| 폴백 시 taste-skill 이 만든 부분 산출물 | 히어로 연출이 남은 채 default 로 이어짐 | 폴백 직후 그 파일로 visual 라운드를 먼저 받는다 |
| taste-skill 규칙과 impeccable 지적이 반복 충돌 | 라운드가 끝나지 않음 | 연속 두 번 REVISE 면 `--fallback` 으로 기록하고 그 대상은 default 로 고친다 |
| 기록에 브리프 전문이 남음 | 민감한 문구가 로컬 파일에 쌓임 | 앞 200자만 남긴다. `.nereus/` 는 git 제외 대상이다 |
| 테스트용 환경변수가 운영에서 설정됨 | readiness 가 바뀜 | 출력 `envOverrides` 로 드러난다 |
| 상류가 스킬 이름·id 를 바꿈 | 없는 스킬 지목 | 이름·id 는 확인 커밋 기준 가정이다. 실행 실패는 폴백 |

자동 호출 위험의 대응:
- 확인한 것: `plugin-curated.mjs` 머리말이 "스킬은 permissions.deny 로 가릴 수 없다" 고 기록한다.
- 확인하지 않은 것: 현재 Claude Code 버전의 다른 차단 수단.
- 알림: doctor `trigger-overlap` 경고, 라우터 문구, SKILL "builder 가 default 면 taste-skill 을 부르지 않는다".
- 관측: `builder-log.jsonl` 은 빌더 선택과 폴백만 남긴다. 실제로 어느 스킬이 불렸는지는 기록하지 않으므로, 대조는 사람이 세션 기록으로 한다.
- 범위 축소: 프로젝트 범위 설치.
