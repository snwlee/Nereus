---
name: research
description: "Market and technology research procedure: gh search → web → last30days → Agent-Reach, producing a report + PDF under docs/research/. 트리거: \"조사\", \"리서치\", \"비교\"."
---

# research

nereus:common 규칙. 담당: researcher.

## 1. 질문 분해
요청을 3~6개 하위 질문으로 나누고 사용자에게 한 번 보여준다(수정 기회). 각 질문에 "어떤 근거가 답이 되는가"를 적는다.

## 2. 수집 순서 (앞 단계로 충분하면 뒤는 생략)
1. `gh search repos "<키워드>" --sort stars --limit 20 --json fullName,stargazersCount,pushedAt,description,license` / `gh search code`. 구현·라이브러리 질문은 여기서 대부분 끝난다.
2. WebSearch → 상위 결과 WebFetch. 공식 문서·1차 자료 우선. 날짜를 기록.
3. `last30days` 스킬(설치 시): Reddit/X/YouTube/HN 최근 30일 반응. 사용자 불만·실사용 후기용.
4. **Agent Reach**: 플랫폼 원문(트윗·영상 자막·스레드·RSS)이 필요할 때. **먼저 무엇이 살아 있는지 묻는다:**
   ```bash
   agent-reach doctor          # 채널별 현재 상태와 지금 쓰는 백엔드
   ```
   **백엔드를 여기 적지 않는다** — 상류가 주기적으로 갈아치운다(2026-03·2026-06 에 실제로 교체됐다).
   `doctor` 가 알려주는 경로를 그대로 쓴다. 미설치면 `/nereus:setup` 이 설치법을 낸다.
   **미설치를 "자료 없음"으로 읽지 않는다** — 채널이 없는 것이지 결과가 0인 게 아니다.
   무료로 바로 되는 것: 웹페이지 전문(Jina Reader), YouTube 자막, RSS/Atom.
   Twitter·Reddit·Instagram 등은 사용자의 기존 브라우저 세션이 필요하다 — 사용자가 직접 붙인다.

## 2.1 차단에 막혔을 때만 — Scrapling

WebFetch 가 403·캡차·Cloudflare 로 막혀 **1차 자료를 못 읽을 때만** 쓴다. 안 막혔으면 쓰지 않는다.

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/research/scripts/scrape.mjs" <URL>   # 결과: .nereus/research/scraped/*.md
```
가벼운 것부터 올린다 — `get`(브라우저 없이 크롬 TLS 흉내, 1~2초) → 막히면 `fetch`(스텔스 브라우저 + Cloudflare 풀이, 10~70초).
본문은 `--ai-targeted` 로 본문만 골라 정리한 Markdown 이다.

- **종료 코드가 아니라 내용으로 판정한다.** scrapling 은 차단 화면을 받아도 0 으로 끝난다. `scrape.mjs` 가 차단 화면·너무 짧은 응답을 걸러 `ok: false` 로 낸다 — 그 파일을 자료로 쓰지 않는다.
- `ok: false` 면 `tried` 의 이유를 보고서에 적고 다른 1차 자료를 찾는다. DataDome·Akamai 보호 사이트(예: g2·coupang)는 두 단계 모두 못 뚫었다(2026-11-12).
- 미설치면 `fix` 가 설치 명령을 준다(nereus:setup 의 scrapling 행).

근거 — 2026-11-12 스파이크(일반 요청이 403 인 사이트 6곳, 헤드리스, 사이트당 1~2회):
Scrapling `fetch` 4/6(재실행 동일), `get` 1/6, 이전 경로 CloakBrowser 2~3/6(glassdoor 재실행 시 차단).
CloakBrowser 가 뚫고 Scrapling 이 못 뚫은 곳은 없었다. CloakBrowser 는 무료 빌드 고정(v146)도 따로 지켜야 해서 뺐다.

**쓰지 않는 곳**: 우리 앱의 E2E · design 스크린샷 · SEO/Lighthouse. 전부 agent-browser·Lighthouse 가 한다. 자기 사이트에 봇 탐지를 우회할 이유가 없다.
MCP 서버(`scrapling mcp`)는 붙이지 않는다 — 세션마다 상주한다. CLI 로만 쓴다.

**판단은 사용자가 한다**: 이건 남의 사이트 안티봇 우회다. 대상 사이트 ToS 문제이며
하네스는 그것을 판정하지 않는다. 쓰기로 했으면 보고서에 어떤 자료를 이 경로로(어느 단계로) 받았는지 적는다 —
일반 경로로 받은 것과 구분되지 않으면 재현할 수 없다.

## 2.2 받은 문서 읽기 — anydoc

사용자가 준 Word·PowerPoint·Excel·PDF·EPUB 는 Read 로 열지 않는다. 텍스트를 뽑아 Markdown 으로 읽는다:
```bash
anydoc report.docx -o .nereus/research/docs/report.md      # 미설치면 /nereus:setup 의 anydoc 행
```
로컬 변환이고 문서가 밖으로 나가지 않는다. 스캔 PDF 는 `NeedsOcr` 로 실패한다 — `--ocr hosted` 는
문서 **전체**를 Firecrawl 로 보내므로 사용자 승인 없이 쓰지 않는다. 승인이 없으면 페이지를 이미지로
떠서 읽거나, 못 읽은 페이지를 보고서에 적는다.
README 의 벤치마크(anydoc 81점, markitdown 65점)는 **Firecrawl 이 직접 잰 것**이다 — 독립 검증이 아니다.

## 3. 검증
- 주장마다 출처 URL + 확인 날짜. 두 출처가 상충하면 둘 다 적고 판단 근거를 쓴다.
- 오픈소스 비교표 필수 열: 마지막 커밋일, 라이선스, 스타, 우리 스택(Flutter/Spring/TS) 적합성, Windows 지원.
- 숫자는 원문 그대로. 추정치는 "추정"이라고 표시.

## 4. 출력
`docs/research/<YYYY-MM-DD>-<slug>.md`:
1. 요약(3줄) 2. 질문과 답 3. 비교표 4. 추천 하나 + 이유 + 리스크 5. 출처 목록.
그 다음 `nereus:pdf --template research`로 같은 이름의 PDF.

## 5. 옵트인 — 출처를 NotebookLM 노트북에 넣기 (선택)

보고서를 쓴 **뒤에** 사용자가 원할 때만 한다("노트북에 넣어줘", "오디오 개요도"). 묻지 않고 하지 않는다 — 출처가 Google 로 올라가는 외부 행동이다.
도구는 `notebooklm-py`(MIT, 오픈소스, **비공식 API**). MCP 서버는 붙이지 않고 CLI 만 쓴다.

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/research/scripts/notebooklm.mjs" status      # 설치·로그인 확인
node "${CLAUDE_PLUGIN_ROOT}/skills/research/scripts/notebooklm.mjs" push --title "<조사 제목>" \
  --source <URL> --source <URL> ... [--audio docs/research/<slug>.m4a]          # --audio 는 오디오 개요까지(옵트인 안의 옵트인)
```
`--source` 는 보고서 출처 목록의 공개 URL 과 로컬 파일이다. 결과 JSON 의 `notebookId`·`added`·`failed` 를 보고서 끝에 한 줄로 적는다.

- **건너뛰기가 기본 안전판이다.** CLI 미설치면 `skipped:true` 와 `fix`(설치 명령), 로그인 전이면 `fix`(`notebooklm login`)가 나온다.
  그대로 사용자에게 알리고 **보고서는 계속 쓴다**. 로그인은 브라우저에서 사용자가 한 번 해야 한다(2FA 포함) — 대신 해주지 않는다.
- **비공식 API 라 깨질 수 있다.** 구글이 내부 RPC 를 바꾸면 노트북 생성·소스 추가가 실패한다. 실패(`ok:false`)는 이유와 함께 알리고 넘어간다 — 리서치 결과를 이 단계에 의존시키지 않는다.
- **무료 한도(Standard, 2026-07-09 문서 기준)**: 노트북 100개 · 노트북당 소스 **50** · 채팅(질의) **50/일** · 오디오 개요 **3/일** · Deep Research 10/월. 유료는 더 크다. 한도를 넘는 출처는 스크립트가 잘라 `rejected` 로 낸다.
- 쿠키·토큰은 CLI 가 `~/.notebooklm/profiles/*/storage_state.json`(0600)에 둔다. 읽거나 출력하지 않는다. 출력은 `redact` 를 거친다.
- 내부 주소(사설·CGNAT·IPv6 ULA·단일 라벨)·`file://`·존재하지 않는 경로는 소스로 넣지 않는다(CLI 는 없는 경로를 텍스트로 넣는다). 로컬 파일은 문서·오디오·이미지 확장자의 일반 파일만, 점파일·키·`~/.notebooklm` 은 거부한다. URL 의 쿼리 문자열은 결과에 싣지 않는다.
- **백그라운드로 돌린다**(`run_in_background`). 최악 20분 이상 걸릴 수 있어 일반 Bash 제한(2~10분)에 끊긴다. 결과는 `.nereus/research/notebooklm-last.json` 에도 남는다(노트북 id 포함). 소스 추가는 전체 5분 예산, 오디오는 그 뒤 남은 시간이 있을 때만 만든다.
- 오디오 저장 경로는 프로젝트 안의 상대 경로(.m4a/.mp3/.wav)이고 이미 있는 파일은 덮어쓰지 않는다. 로컬 파일은 프로젝트 루트 안(심볼릭 링크는 실경로로 판정)만, URL 은 자격증명·토큰·서명 쿼리가 없는 공개 URL 만 받는다.
- (옛) 소스 추가 예산: 넘으면 남은 출처는 `failed` 로 보고하고 멈춘다. 종료 코드는 건너뜀(`skipped`)도 0 이다 — JSON 의 `ok`·`skipped` 로 판단하고, 어느 쪽이든 보고서 작성은 계속한다.
- 이후 질의(`notebooklm ask -n <id> "…"`)·슬라이드(`generate slide-deck`)는 사용자가 요청할 때 CLI 로 직접 한다.
