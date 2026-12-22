<p align="center">
  <img src="docs/assets/nereus-social-oldman.png" alt="Nereus — hold fast for the truth" width="900">
</p>

<p align="center"><strong>Claude Code를 위한 개발 하네스.</strong></p>

<p align="center">
  <a href="https://github.com/snwlee/Nereus/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/snwlee/Nereus/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Version" src="https://img.shields.io/github/v/tag/snwlee/Nereus?label=version&color=1f4e79">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/macOS%20%7C%20Windows-lightgrey">
</p>

<p align="center"><a href="README.md">English</a> · <b>한국어</b></p>

---

인터뷰로 시작한다. 코드보다 스펙이 먼저다. TDD는 훅이 강제한다. 리뷰어 셋이 병렬로 본다. 컨텍스트가 차기 전에 다음 세션에 넘긴다.

## 설치

```
/plugin marketplace add snwlee/Nereus
/plugin install nereus@nereus
/nereus:setup
```

Node 22 이상과 Git이 필요하다. `setup`이 외부 도구를 감지하고, 승인한 것만 설치하고, 설정 파일을 만든다.

### 플러그인

코어가 워크플로 자체다. 도메인 팩은 스킬과 전문가 에이전트 하나씩을 더하고, 필요한 것만 설치한다. 코어를 고치지 않고 데이터만 있는 `nereus-extension.json` 으로 붙는다.

| 플러그인 | 버전 | 더하는 것 |
|---|---|---|
| `nereus` | 0.27.1 | 워크플로 본체: 스킬 26종, 전문가 에이전트 10종, Node 훅, 50% 자동 압축, setup·doctor |
| `nereus-game` | 0.3.0 | 게임 개발: 로블록스·Unity(폰)·Switch·Flutter/Flame 어댑터와 레벨·밸런스·내러티브·사운드·라이브옵스·규정 준수 스킬 |
| `nereus-ads` | 0.1.0 | AdMob 운영: 계정을 살려두는 정책 게이트, 배치 설계, 수익 레버 |
| `nereus-l10n` | 0.1.0 | 현지화: 소스 문자열·스토어 등재·ASO, 그리고 로케일 하나를 통째로 깨뜨리는 진짜 제약인 폰트 커버리지 |
| `nereus-3d` | 0.1.0 | three.js: 불완전한 `dispose`, 배선되지 않은 dispose 헬퍼, `renderer.info` 계측 부재, 드로우콜 예산과 GPU 누수 |

```
/plugin install nereus-game@nereus     # nereus-ads, nereus-l10n, nereus-3d 도 같은 방식
/nereus:doctor                         # 무엇이든 설치한 뒤에는 가려진 MCP·라우트 충돌을 본다
```

각 팩은 자기 고유 어휘로만 좁게 라우팅한다. `/nereus:doctor` 는 충돌을 보고할 뿐 아무것도 지우지 않는다.

## 흐름

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/nereus-flow-dark.png">
    <img src="docs/assets/nereus-flow-light.png" alt="Nereus 워크플로: intake → spec → build → e2e → review → finish, 그리고 50% 자동 압축" width="900">
  </picture>
</p>

각 단계는 **자기 게이트를 통과했을 때만** 다음 단계를 부른다. 평소에는 `/nereus:intake` 만 치면 된다.

컨텍스트는 Claude Code 자체 자동 압축이 맡는다. 임계값은 컨텍스트 50%(`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50`, `/nereus:setup` 이 설정)다. 압축 직전 PreCompact 훅이 요약에 다섯 섹션 — 원문 요청·최종 목표·완료한 작업·남은 작업·MUST NOT — 을 남기라고 지시해 실패한 접근이 요약 뒤에도 살아남게 한다. 대화형 세션에는 handoff 파일이나 `/clear` 순환이 없다. handoff 파일로 상태를 넘기는 것은 `/nereus:loop` 반복뿐이다.

<sub><a href="https://github.com/tt-a1i/archify">archify</a>(MIT)로 저장소에 들어 있는 JSON IR 에서 생성했다 — 손으로 그리지 않았다: <a href="docs/diagrams/nereus-flow.workflow.json"><code>docs/diagrams/nereus-flow.workflow.json</code></a>. 재생성은 <code>archify deliver workflow docs/diagrams/nereus-flow.workflow.json out.html --quality showcase</code>.</sub>

## 커맨드

| 커맨드 | 역할 |
|---|---|
| `/nereus:setup` | 도구 감지·설치, 설정 파일 생성, MCP 상주 비용 진단 |
| `/nereus:intake [--quick]` | 요구사항이 명확해질 때까지 인터뷰 |
| `/nereus:spec` | 스펙과 태스크 생성 (신규/기존 자동 판별) |
| `/nereus:build` | TDD로 태스크 구현 |
| `/nereus:e2e` | `[flow]` 태스크의 엔드투엔드 검증 |
| `/nereus:debug` | 버그·실패의 근본 원인 조사 4단계 (수정 전 필수) |
| `/nereus:design` | 디자인·UI·UX 작업 3단계 — 방향 후보 생성(ui-ux-pro-max) → 방향 비평 → 렌더 비평. finish 하드 게이트 |
| `/nereus:goldfish` | 대화 맥락 없는 새 서브에이전트가 설계 문서를 5단계로 리뷰 (Elephant-Goldfish Model). 연속 2회 clean 이면 수렴, medium/large 는 spec 끝에서 자동 |
| `/nereus:review` | 병렬 리뷰, 심각도 게이트 |
| `/nereus:drift` | 체크인된 스펙·README 와 코드의 어긋남 보고 |
| `/nereus:finish` | 완료 게이트(테스트 evidence + 무결성 검사 + 디자인 피드백) → 커밋, 아카이브 |
| `/nereus:loop "목표" --max N` | 반복마다 새 세션으로 도는 자율 루프 |
| `/nereus:continue on\|off` | 같은 세션에서 남은 태스크 자동 계속 (기본 꺼짐, 컨텍스트는 자동 압축이 맡는다) |
| `/nereus:learn` | 훅이 모은 학습 후보를 검토·승인. 승인된 규칙만 다음 세션에 주입 |
| `/nereus:hud` | 한 줄 상태: 태스크 진행률, 검증 상태, 컨텍스트 % |
| `/nereus:doctor` | 다른 하네스 플러그인과의 충돌 보고 — 가려진 MCP 서버, 중복된 에이전트·스킬 이름, 공유 훅 지점. 보고만 하고 절대 지우지 않는다 |
| `/nereus:pdf`, `/nereus:image`, `/nereus:research`, `/nereus:seo`, `/nereus:phone`, `/nereus:sfx` | 단독 스킬 |

## 스킬 자동 호출

압축된 description 만으로는 모델이 스킬을 떠올리지 못한다. 두 지점에서 심는다.
- **SessionStart**: 스킬 맵(트리거 → 스킬)을 새 컨텍스트마다 한 번 주입.
- **UserPromptSubmit**: 요청을 정규식으로 보고 해당 스킬을 한 줄로 지목(`hooks/scripts/lib/router.mjs`). 같은 스킬은 세션당 한 번만. LLM 호출 없음.

프로세스 스킬(`debug`·`intake`)이 구현 스킬보다 먼저다.

## 에이전트

코어: `architect` `backend` `frontend` `app` `researcher` `seo` `reviewer` `security` `qa` `writer`

도메인 팩이 전문가를 하나씩 더한다: `gameplay-engineer` `level-designer` `economy-designer` `narrative-writer` `art-director` `game-ux`(게임) · `ads-engineer` · `l10n-engineer` · `graphics-engineer`(3D).

에이전트는 페르소나, 허용 도구 목록, 출력 계약으로 이루어진다. 에이전트끼리 직접 부르지 않고 워크플로 스킬이 조율한다. 도메인 에이전트는 TDD 절차를 다시 정의하지 않고 `nereus:build` 것을 그대로 쓴다.

## 훅

| 이벤트 | 동작 |
|---|---|
| UserPromptSubmit | `learn-watch`: 교정을 관찰에 남기고 세션당 한 번만 안내 |
| PreToolUse | `pre-tool-guard`: 규칙(regex)에 걸리는 명령·편집 차단(`--no-verify`, force push, 시크릿 파일). `git commit` 시 스테이징의 시크릿·`.env` 는 차단, 디버그 로그는 경고만 |
| SessionStart | 신뢰도 높은 학습 규칙과 스킬 맵 주입, 미설치 도구 알림. `/nereus:loop` 반복 안에서는 최신 handoff 도 주입 |
| PostToolUse | `tdd-guard`: 테스트보다 소스를 먼저 고치면 경고. `observe`: 판정 없이 관찰만 적재 |
| PostToolUseFailure | `observe`: 실패한 셸 명령을 적재(실패→통과 학습 신호) |
| PreCompact | 압축 요약에 다섯 섹션(원문 요청·목표·완료·남은 작업·MUST NOT)을 남기라고 지시 |
| Stop | `/nereus:continue` 가 켜져 있으면 다음 태스크로 이어감. 아니면 미커밋 변경·evidence 상태 알림 |

훅은 전부 Node 스크립트다. bash 없음, 런타임 의존성 0, macOS와 Windows에서 동일.

## 설정

`~/.config/nereus/config.json` (Windows: `%APPDATA%\nereus\config.json`). 프로젝트의 `.nereus/config.json`이 우선한다.

```json
{
  "secondOpinion": "egm",
  "tdd": { "exclude": ["**/migrations/**", "**/*.config.*", "**/generated/**"] },
  "design": { "enforce": "block", "widths": [320, 768, 1440] },
  "commitQuality": { "block": ["secret", "env_file"], "warn": ["debug_log"] },
  "pdf": { "engine": "typst", "font": "Noto Sans KR" },
  "image": { "backend": "auto" }
}
```

`secondOpinion`은 코드 리뷰어를 고른다. `"egm"`(기본)은 OCR과 독립 EGM 리뷰를 실행한다. `"codex"`는 Codex Review를 추가하고, `"none"`은 OCR만 실행한다. `["ocr", "egm"]` 같은 배열로도 지정할 수 있다.

Codex에서 `nereus:review`와 `nereus:goldfish`는 별도 Claude CLI 세션에 독립 검토를 요청한다. Claude Code를 설치하고 로그인하면 사용할 수 있다.

`design.enforce` 는 기본이 `"block"` 이다. 디자인 표면을 만지고 Gemini 비평 라운드를 돌리지 않으면 `finish` 가 막힌다. 게이트 없이 경고만 받으려면 `"warn"` 으로 낮춘다.

### 태스크 등급 (태스크별 서브에이전트 모델)

`nereus:spec` 이 태스크마다 `상`/`중`/`하` 등급과 이유 한 줄을 매긴다(`- Grade: 하 — 문구 수정`). `nereus:build`·`nereus:loop` 는 그 등급의 모델·effort 로 서브에이전트를 띄운다. 등급이 없는 태스크와 기존 스펙은 지금처럼 에이전트 frontmatter 모델 그대로다.

| 등급 | 기준 | Claude | Codex |
|---|---|---|---|
| 상 | 설계·보안·원인 모를 버그·큰 리팩터 | opus / high | gpt-6.2-astra / high |
| 중 | 일반 구현·리뷰·조사 | sonnet / medium | gpt-6.2-sol / medium |
| 하 | 문구·설정·단순 수정·조회 | haiku / low | gpt-6-luna / low |

에이전트 frontmatter 모델은 **상한**이다. `grades.allowRaise` 가 `true` 가 아니면 등급이 서브에이전트를 그 위로 올리지 않고, opus 고정 에이전트(`security`·`architect`·`gameplay-engineer`)는 내리지 않는다. 런타임이 서브에이전트 모델 지정을 지원하지 않으면 경고 한 줄을 남기고 기본 모델로 진행한다. 매핑은 런타임별로 덮어쓴다:

```json
{ "grades": { "enabled": true, "allowRaise": false,
  "models": { "claude": { "하": { "model": "sonnet", "effort": "low" } } } } }
```

상한·고정 규칙은 **build**(frontmatter 모델이 있는 서브에이전트)에만 적용된다. **loop** 서브세션은 에이전트 상한이 없는 `claude -p` 라서 `allowRaise` 가 효과가 없다 — `상` 태스크는 항상 매핑된 모델(기본 opus)로 돈다. `grades` 값이 잘못되면 경고 한 줄을 남기고 그 항목은 무시한 채 기본 매핑으로 진행한다.

한 태스크를 직접 확인: `node plugins/nereus/skills/spec/scripts/grade-models.mjs --grade 하 --agent nereus/backend`


## 개발

```bash
npm ci && npm test
claude plugin validate .
```

설계 문서: [`docs/specs/2026-09-05-nereus-harness-design.md`](docs/specs/2026-09-05-nereus-harness-design.md)

## 라이선스

[MIT](LICENSE)
