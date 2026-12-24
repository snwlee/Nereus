# tasks — gate-skipped-files

- [x] T1. 건너뛰던 파일 검사 [wave:1]
  - Files: Create `plugins/nereus/skills/finish/scripts/gate-diff.mjs` · Modify `plugins/nereus/skills/finish/scripts/gate.mjs`, `plugins/nereus/hooks/scripts/lib/exec.mjs` · Test `tests/skills/gate-skipped-files.test.ts`
  - Interfaces: Produces `trackedDiff(cwd, ranges, unscanned)`, `untrackedAsDiff(cwd, files, readFile, unscanned)`
  - Steps:
    - [x] Run `npx vitest run tests/skills/gate-skipped-files.test.ts --maxWorkers=1` · Expected: 변경 전 FAIL, 변경 후 PASS
  - Grade: 중 — 일반 버그 수정
  - Done when: 세 경우가 검출되고 전체 테스트 통과

Global Constraints: 새 의존성 없음. `integrity.mjs` 규칙 불변.
