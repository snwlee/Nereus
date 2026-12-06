## 작업

- [x] T1. 기존 두 direction 진입에 선택 절차 연결
  - Files: Modify `plugins/nereus/skills/design/SKILL.md`, `plugins/nereus/skills/spec/SKILL.md` · Test `tests/skills/design-reference-style.test.ts`
  - Interfaces: 명시적 레퍼런스 → 공통 절차 → 기존 shape 브리프
  - Steps:
    - [x] Vitest에서 design 분기가 direction 전에 있고 spec에서 같은 참조 절차를 연결하는지 단언한다.
    - [x] Run: `npm test -- tests/skills/design-reference-style.test.ts` · Expected: FAIL (분기와 연결 없음)
    - [x] 두 문서에 선택 분기를 연결하고 레퍼런스 없는 진입은 기존 경로로 보낸다.
    - [x] Run: `npm test -- tests/skills/design-reference-style.test.ts tests/skills/design-builders-docs.test.ts` · Expected: PASS
  - Grade: 중 — 기존 두 진입의 문서 계약
  - Done when: 선택 분기가 두 진입에서 direction 앞에 있고 기존 빌더 문서 테스트가 통과한다.

- [x] T2. 공통 절차와 독립 HTML 예제 제공
  - Files: Create `plugins/nereus/skills/design/references/reference-style.md`와 `docs/design/reference-style-demo-*` 예제·브리프·규칙·캡처
  - Interfaces: 스크린샷·URL·기존 조사 → 측정·추정·미관찰 토큰과 HTML → direction 브리프
  - Steps:
    - [x] 공통 절차에 근거 기록, 출처 취급, 예제와 브리프 저장 규약을 쓴다.
    - [x] 직접 만든 시간표 근거로 Nereus 디자인 리뷰 상태 패널을 작성하고 Orca에서 작은 폭 및 키보드 토글을 확인한다.
    - [x] Run: `node plugins/nereus/skills/design/scripts/design-feedback.mjs prompt direction --brief docs/design/reference-style-demo-brief.md` · Expected: PASS
    - [x] Run: `npm test` · Expected: PASS. 스킬 정적 검사 결과를 확인한다. 최신 PR 체크는 푸시 후 확인한다.
  - Grade: 중 — 추출 산출물과 direction 연결 실증
  - Done when: 편집 가능한 예제에서 토큰을 사용하고 브리프가 근거와 상태 한계를 전달한다.

## Global Constraints

원본 스킬이나 실행 파일을 설치·실행·번들링하지 않는다. 공유 가능한 자체 제작 증거만 커밋한다. 게이트와 빌더 런타임을 유지한다.
