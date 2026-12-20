---
name: e2e
description: "E2E for [flow] tasks: Playwright on web, Patrol on Flutter, REST Assured on Spring. Run by qa right before review. 트리거: \"E2E\", \"사용자 흐름 테스트\"."
---

# e2e

nereus:common 규칙을 따른다. 담당: qa.

## 1. 대상 선정
tasks 파일에서 `[flow]` 태그가 있고 이번 작업 단위에 포함된 태스크만. 그 외는 유닛/통합 테스트가 담당한다.

spec의 discover-flows로 새로 등록한 태스크는 [사례 생성기](scripts/flow-cases.mjs)의 `registeredFlowCases(tasksText, id, risks)`로 연결한다. 현재 작업의 미완료 제목 `- [ ] E2E POST /drafts [flow]`에서 선택한 ID는 `POST /drafts`다. 기존 수동 태스크는 `flowCases`로 실행한다.

### 정상 경로와 예상 밖 행동

각 흐름에서 기존 정상 테스트를 확인하고 없으면 만든다. 스펙의 완료 조건과 실제 상태 전이를 읽고 아래 위험을 **각각** 판단한다. 적용되는 것은 모두 독립 테스트로 작성해 정상 경로와 함께 §2 러너로 실행한다. 테스트 이름은 `<태스크 ID와 흐름> / <normal 또는 위험 ID>`로 고정한다. 기존 정상 테스트는 리포트에서 이름을 대응시켜 재사용한다.

| 위험 ID | 적용 조건과 재현 순서 | 검증 예 |
|---|---|---|
| rapid-submit | 한 번만 처리할 동작에서 첫 응답을 보류하고 같은 버튼을 즉시 다시 누른 뒤 응답 해제 | 같은 의도의 영속 결과와 후속 이벤트가 각각 한 건 |
| leave | 저장 중 화면 이동 가능 시 요청 접수 → 뒤로 가기 → 응답 해제 → 다시 진입 | 취소·완료 정책에 맞는 값, 남은 로딩 없음 |
| restart | 영속 상태가 있으면 저장 접수 → 앱 종료 → 응답 해제 → 같은 저장소로 재기동 | 복원된 값과 재처리 횟수 |
| reconnect | 원격 의존 시 오프라인 → 실행 → 대기열 또는 오류 확인 → 온라인 → 필요 시 명시적 재시도 | 동기화 완료, 유실·중복 없음 |

- 먼저 로컬 테스트 계정·초기 데이터·가짜 외부 서비스로 격리한다. 실제 결제·발송은 금지한다. 외부 부작용을 차단할 수 없으면 실행하지 않고 차단 사유를 기록한다.
- [사례 생성기와 적용법](references/flow-cases.md)에 따라 실제 앱 조작과 관찰 가능한 단언을 러너에 구현한다. 매 시도마다 새 상태로 시작하고 실패해도 연결·보류 요청·데이터를 복구한다. 정상 경로가 실패해도 나머지 안전한 사례를 실행한다.

## 2. 스택별 실행

| 스택 | 도구 | 위치 | 명령 |
|---|---|---|---|
| 웹 | Playwright | `e2e/*.spec.ts` | `npx playwright test` |
| Flutter | integration_test + Patrol | `integration_test/*_test.dart` | `patrol test` (권한·알림 필요 시), 아니면 `flutter test integration_test` |
| Spring | REST Assured + Testcontainers | `src/test/java/**/*E2ETest.java` | `./gradlew test --tests '*E2ETest'` |

세팅이 없으면 `references/<도구>.md`대로 한 번 제안하고 승인 시 적용한다. 웹은 공식 `webapp-testing` 스킬의 Playwright 지침을 우선 참고한다.

**회귀 스위트는 Playwright, 손으로 따라가는 확인·증거 수집은 `agent-browser`** 다. 브라우저는 `agent-browser` CLI 가 1순위다 — 처음 쓰기 전에 `agent-browser skills get core` 를 읽고 따른다(`open` → `snapshot -i` → `@eN` 으로 조작 → 다시 읽어 확인 → `close`).
- 흐름 재현: `agent-browser open <url>` → `snapshot -i` → `click @e3`·`fill @e5 "값"` → `get url`·`snapshot` 으로 결과 확인. 가려지거나 비활성인 대상은 성공으로 보고하지 않고 실패한다.
- 증거: `agent-browser screenshot .nereus/e2e-artifacts/<흐름>.png`, 콘솔은 `agent-browser console`·페이지 에러는 `agent-browser errors`, 녹화는 `agent-browser record start <경로>`.
- 로그인된 내 Chrome 에 붙는 `--auto-connect`·`--cdp` 는 **사용자가 그 세션을 쓰라고 한 때만** 쓴다. 실계정에서 저장·전송·결제는 승인 없이 하지 않는다.

## 3. 규칙
- 대기는 결정적으로(요소 상태, 응답 완료). `sleep`·고정 타임아웃 금지.
- 실패 시 2회 재시도. 3회 모두 실패 → 게이트 차단, build로 돌려보낸다(테스트 통과를 위해 제품 코드를 여기서 고치지 않는다).
- 간헐 실패(성공·실패 혼재)는 `.nereus/e2e-quarantine.json`에 `{test, reason, since}`로 격리하고 사용자에게 알린다. 삭제하지 않는다.
- 스크린샷·트레이스는 `.nereus/e2e-artifacts/`에.

## 4. 출력
`.nereus/e2e-report.md`: 흐름별 통과/실패/격리, 아티팩트 경로, 게이트 판정. 아래 표에 정상과 위험을 별도 행으로 기록한다.

| 흐름 | 사례 ID | 초기 상태·재현 순서 | 기대값과 실제값 | 시도별 결과 | 테스트 경로·재실행 명령·증거 |
|---|---|---|---|---|---|

§3 재시도와 격리는 사례별로 적용한다. 해당 없는 위험은 제외 근거를 남기고 환경 부족이나 격리 불가로 못 돌린 사례는 미실행으로 구분한다. 적용 대상이 미실행이면 통과로 판정하지 않는다. 정상 성공으로 위험 실패를 덮지 않는다. 통과면 nereus:review.
