- [x] T1. 근거 수집 및 선택 등록
  - Files: plugins/nereus/skills/spec/scripts/discover-flows.mjs, plugins/nereus/skills/spec/SKILL.md, tests/skills/discover-flows.test.ts
  - Interfaces: 프로젝트 경로 → 후보 JSON, 선택 → tasks.md
  - Steps: Run: npm test -- tests/skills/discover-flows.test.ts · Expected: FAIL → 라우트 분석과 선택 등록 구현 → 같은 명령 PASS
  - Grade: 중 — 기존 검증 절차 확장
  - Done when: 예제에서 선택 전 무변경, 반복 등록 후 한 건과 lint 통과

## Global Constraints
Node 표준 라이브러리, 기존 훅 유지
