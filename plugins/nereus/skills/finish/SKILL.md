---
name: finish
description: "Completion gate (evidence + integrity) → commit, archive, check off tasks. Runs right after review. 트리거: \"마무리\", \"커밋하고 정리\"."
---

# finish

nereus:common 규칙을 따른다. 담당 에이전트: writer(문서·아카이브), 커밋은 이 세션이 직접.

1. **게이트**: 기존 작업을 마무리하는 세션이면 common의 `claim`으로 해당 작업을 등록한다. 완료 게이트를 돌린다.
    ```bash
    node "${CLAUDE_PLUGIN_ROOT}/skills/finish/scripts/gate.mjs"          # 미커밋 변경 기준
    node "${CLAUDE_PLUGIN_ROOT}/skills/finish/scripts/gate.mjs" --base main
    ```
    게이트를 돌리기 전에 철칙을 확인한다 (출처: superpowers `verification-before-completion`):

    ```
    FRESH한 검증 증거 없이 완료를 주장하지 않는다.
    ```
    > **Iron Law — NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION.**
    > FRESH한 검증 증거 없이 완료를 주장하지 않는다.
    주장→명령→출력→판정 순서를 지킨다. 명령을 직접 실행하고, 전체 출력을 읽고, 종료 코드와 실패 수를 센 뒤에야 주장한다. 단계를 건너뛰면 검증이 아니라 거짓말이다. 아래는 전부 미검증이다: "될 거야", 이전 실행 결과, "자신 있다", 부분 확인, 에이전트 성공 보고, 린터 통과로 빌드됐다고 extrapolate하기.
    네 가지를 본다. (a) **테스트 evidence**가 FRESH이고 통과인가 — MISSING/STALE이면 `run-tests.mjs`로 다시 돌린다. (b) **완료 무결성** — diff에 TODO/FIXME, TBD, 건너뛴 테스트, 스텁, 테스트 없는 가드 제거, **조용한 실패**(빈 catch·삼킴 fallback·except-pass)가 있으면 차단. (c) **연결 검사** — 새 실행 스크립트를 아무 데서도 호출하지 않으면(`unwired`) 차단한다. 테스트가 import 하는 것은 연결이 아니다. (d) **디자인 피드백** — 디자인 표면을 만졌는데 impeccable 비평 라운드가 없거나(`design_feedback_missing`), 비평 후 파일이 바뀌었거나(`design_feedback_stale`), REVISE 를 반영하지 않았으면(`design_feedback_unaddressed`) 차단한다. `nereus:design` 으로 라운드를 돌린다. 각 항목을 고치거나, 정당한 이유가 있으면 common의 Ruling 형식으로 커밋 메시지 본문(또는 세션 작업 폴더의 `review.md`)에 이유를 적고 사용자에게 확인받는다. 조용히 넘기지 않는다.
   오탐이 확인되면 `.nereus/config.json` 의 `gate.exclude` 로 선언한다. 문자열 glob 은 그 파일의 **모든 범주**를 빼고, `{ "glob", "category" }` 는 그 범주만 뺀다. 가능하면 뒤의 것을 파일 경로로 좁혀 쓴다. 범주 이름은 게이트 출력의 `[...]` 값이다. 모양이 틀린 항목은 아무것도 빼지 않는다.
   ```json
   { "gate": { "exclude": [{ "glob": "docs/research/data/comments.json", "category": "placeholder" }] } }
   ```
   미추적 파일의 본문 검사를 건너뛰는 것은 알려진 바이너리 확장자이면서 앞 8,000바이트에 NUL 이 있는 경우뿐이다. staged·`--base` 에서는 git 이 바이너리로 보는 파일 중 알려진 바이너리 확장자가 아닌 것을 `--text` 로 검사한다. 미추적 텍스트가 파일당 10MB·합계 50MB 를 넘거나(문서 확장자 제외), 파일을 못 읽거나, git 이 실패하거나(없는 `--base` 등), diff 헤더에서 인용되는 이름이면 `unscanned` 로 차단한다. 확인한 파일은 `{ "glob", "category": "unscanned" }` 로 선언한다.
   common의 `current`로 확인한 tasks 파일에 이 작업 단위의 태스크가 전부 체크됐는지 확인한다. 아니면 build로 돌려보낸다.
2. **커밋**: `git status`, `git diff --stat`을 보고 conventional commit 메시지를 만든다. 이번 작업의 경로만 스테이징하고 커밋한다. 시크릿·`.env`·빌드 산출물이 스테이징되지 않았는지 확인한다.
3. **스펙 정리**: 등록된 작업이 OpenSpec change면 아래 명령으로 아카이브한다. 성공 후 해당 아카이브와 반영된 스펙을 경로를 지정해 커밋한다. 다음 아카이브는 이 작업이 커밋되고 등록이 해제된 뒤 시작할 수 있다. 아카이브 뒤 중단됐다면 저장소 상태에서 변경을 확인하고 커밋부터 재개한다. spec-kit이면 `/speckit.converge`로 남은 작업이 없는지 확인한다. 작업 단위의 정리가 완료된 뒤 common의 `release`를 실행한다. 충돌이나 실패가 남아 있으면 등록을 유지한다.

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/skills/spec/scripts/session-work.mjs" archive "$SESSION_ID"
   ```
4. **문서**: 사용자에게 보이는 동작이 바뀌었으면 README나 docs를 갱신한다. 설계 결정이 있었으면 `docs/adr/`에 ADR 한 장(writer가 archify로 다이어그램을 붙일 수 있다).
5. **브랜치**: main이 아닌 브랜치면 "푸시할까요? PR을 만들까요? 브랜치를 유지할까요?"를 한 번 묻는다. 묻지 않고 푸시하지 않는다.
6. **메모리**: claude-mem이 있으면 세션 요약은 자동이다. 없으면 세션을 넘는 기록은 커밋, tasks 파일, 세션 작업 폴더의 `review.md`에 남는다.

마지막 메시지는 이 세션을 보지 않은 사람이 읽어도 되게: 무엇을 했고, 무엇이 검증됐고, 무엇이 남았는지 세 줄.
