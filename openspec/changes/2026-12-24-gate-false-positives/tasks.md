# tasks — gate-false-positives

- [x] T1. 미추적 바이너리 판별
  - Files: Modify `plugins/nereus/skills/finish/scripts/gate.mjs` · Test `tests/skills/gate.test.ts`
  - Interfaces: Produces `untrackedAsDiff(cwd, files, readFile): string`
  - Steps:
    - [x] Run `npx vitest run tests/skills/gate.test.ts --maxWorkers=1` · Expected: 변경 전 새 테스트 FAIL, 변경 후 PASS
  - Grade: 중 — 게이트 동작 수정
  - Done when: JPEG 통과, NUL 든 `.js` 와 텍스트 `.jpg` 는 계속 검출
- [x] T2. 범주 한정 `gate.exclude`
  - Files: Modify `plugins/nereus/skills/finish/scripts/gate.mjs` · Test `tests/skills/gate.test.ts`
  - Interfaces: Produces `excludeFindings(findings, entries): findings`
  - Steps:
    - [x] Run `npx vitest run tests/skills/gate.test.ts --maxWorkers=1` · Expected: 변경 전 새 테스트 FAIL, 변경 후 PASS
  - Grade: 중 — 게이트 동작 수정
  - Done when: placeholder 만 빠지고 다른 범주·다른 파일은 검출, 잘못된 항목은 무효
- [x] T3. 문서와 버전
  - Files: Modify `plugins/nereus/skills/finish/SKILL.md`, `plugins/nereus/hooks/scripts/lib/config.mjs`, 매니페스트 2개
  - Interfaces: 없음
  - Steps:
    - [x] Run `npx vitest run --maxWorkers=1` · Expected: 변경 전 새 테스트 FAIL, 변경 후 PASS
  - Grade: 하 — 문구·버전
  - Done when: 전체 스위트 통과

Global Constraints: 새 의존성 없음. `integrity.mjs` 규칙 불변.
