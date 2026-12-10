# tasks — security-scan-tools

완료 조건은 "기준선에 없던 실패 0" + CI skill-quality 통과.

- [x] T1. 안내 문구를 고정하는 테스트
  - Files: Create `tests/skills/security-tools.test.ts`
  - Steps:
    - [x] 실패 확인: Run `npx vitest run tests/skills/security-tools.test.ts` · Expected: FAIL
  - Done when: 새 문구가 없어서 실패한다

- [x] T2. security 에이전트·setup 문서·detect 한 줄
  - Files: Modify `plugins/nereus/agents/security.md`, `plugins/nereus/skills/setup/SKILL.md`, `plugins/nereus/skills/setup/scripts/detect.mjs`
  - Steps:
    - [x] 작성
    - [x] 통과 확인: Run `npx vitest run tests/skills/security-tools.test.ts tests/skills/no-pipe-install.test.ts tests/skills/setup-detect.test.ts` · Expected: PASS
  - Done when: 전체 스위트에서 기준선에 없던 실패 0

- [x] T3. 버전 0.36.0, SkillSpector 로컬 스캔
  - Files: Modify `plugins/nereus/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` (필요하면 `.github/skillspector/baselines/nereus/setup.yaml`)
  - Steps:
    - [x] `.github/skillspector/scan-all.sh` (v2.13.7) · Expected: 새 CRITICAL/HIGH 0
  - Done when: setup 스킬 스캔 통과
