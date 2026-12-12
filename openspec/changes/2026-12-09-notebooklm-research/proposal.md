# 조사 출처를 NotebookLM 노트북으로 (notebooklm-research)

## Problem
research 는 보고서·PDF 로 끝난다. 모은 출처를 질의·오디오 개요로 다시 쓰려면 사람이 출처를 하나씩 NotebookLM 에 붙여야 한다.
공식 API 는 Enterprise 전용이라 쓰지 않기로 했다(오너 결정, 아이템 392).

## Goals
- research 끝에 **옵트인** 단계: 출처 URL·파일을 새 노트북에 넣고, 원하면 오디오 개요를 만들어 받는다.
- CLI 없음·로그인 없음·API 변경·한도 초과 어느 경우에도 리서치는 계속된다(`skipped`/`ok:false` + 안내).
- 무료 한도와 "비공식 API" 를 문서에 명시한다.

## Non-Goals
- MCP 서버 상주(55개 도구가 컨텍스트를 먹는다). 질의·슬라이드 자동화(사용자가 CLI 로 직접).

## 선택: teng-lin/notebooklm-py (MIT) — 근거
| | notebooklm-py | notebooklm-mcp-cli (nlm) | tmc/nlm |
|---|---|---|---|
| 라이선스 | MIT | MIT | (명시 없음, GitHub 라이선스 미검출) |
| 스타 / 최근 push (2026-12-09) | 20.5k / 12-08 | 6.7k / 12-08 | 394 / 12-04 |
| 최신 릴리스 | v0.8.7 | v0.16.10 | 없음 |
| 노트북·소스(URL·파일·텍스트·YouTube·Drive) | O | O | 일부 |
| 질의 | `ask` | `nlm notebook query` | O |
| 오디오 개요 생성·mp3/m4a 다운로드 | O (`generate audio` / `download audio`) | O (`nlm audio create`) | 제한적 |
| 슬라이드(PDF·PPTX)·비디오·퀴즈 등 | O (+슬라이드 개별 수정) | O | X |
| 인증 | Playwright 로그인 / 기존 브라우저 쿠키 가져오기 / master-token | 전용 브라우저 프로필 쿠키 추출, **OS 키체인 보호 저장 옵션** | 브라우저 쿠키 |
| 쿠키 저장 | `~/.notebooklm/profiles/*/storage_state.json` 0600 평문 | 기본 파일, 보호 모드(암호화) 선택 | `~/.nlm` |
| Claude·Codex | CLI 우선, `skill install`·`agent show codex` 제공, MCP 는 선택 | MCP 55개 도구가 중심, CLI 병행 | CLI |
| 언어·설치 | Python, `uv tool install` | Python, `uv tool install` | Go |
- 고른 이유: 우리 하네스는 MCP 를 세션에 상주시키지 않고 CLI 로 부른다(scrapling 과 같은 정책). notebooklm-py 가 CLI 가 1급이고 `--json`·종료 코드 규약이 문서화돼 있어 Claude·Codex 어느 쪽이든 스크립트로 부를 수 있다. 스타·릴리스 활동도 가장 크다.
- 감수하는 것: 쿠키가 평문 0600 파일이다(nlm 은 키체인 보호). 전용 계정 사용을 권고하고, 우리는 그 파일을 읽지 않는다.

## 무료 한도 (Standard, notebooklm-py docs/quota-limits.md, 2026-07-09 캡처)
노트북 100 · 노트북당 소스 50 · 채팅 50/일 · 오디오 개요 3/일 · Deep Research 10/월.

## Design
`skills/research/scripts/notebooklm.mjs` — `planSources`(공개 URL·실존 파일만, 중복 제거, 50소스 상한, 내부주소·file:// 거부) · `pushToNotebook`(preflight: 설치·`auth check` → `create --json` → `source add -n <id> --json` 반복 → 선택 오디오) · `redact`(쿠키·토큰 가림). 의존성 주입, 예외를 던지지 않는다.
