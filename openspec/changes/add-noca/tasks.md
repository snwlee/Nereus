## 1. Optional QA
- [x] 1.1 명시 요청 라우팅 [flow]
  - Files: plugins/nereus/hooks/scripts/lib/router.mjs, plugins/nereus/skills/noca/SKILL.md, tests/skills/noca.test.ts
  - Interfaces: routePrompt(text) → skill matches
  - Steps: Assert explicit NOCA selection and ordinary E2E exclusion, add route and skill.
  - Done when: vitest run tests/lib/router.test.ts tests/skills/noca.test.ts passes.
- [x] 1.2 단일 VM 실행 제어
  - Files: plugins/nereus/skills/noca/scripts/noca.mjs, tests/skills/noca.test.ts
  - Interfaces: execute(args, spawn) → status string
  - Steps: Mock version, binding, service and receipt responses. Validate before dispatch.
  - Done when: vitest run tests/skills/noca.test.ts blocks unsafe inputs and keeps receipts unverified.
- [x] 1.3 기존 QA 양식 연결
  - Files: plugins/nereus/skills/computer-use/SKILL.md, plugins/nereus/skills/e2e/SKILL.md, plugins/nereus/skills/e2e/references/scenario.md
  - Interfaces: shared Markdown scenario record
  - Steps: Link both skills, document normal and unexpected cases and inspect evidence rules.
  - Done when: both links resolve and vitest run tests/skills/computer-use.test.ts passes.
## Global Constraints
Node built-ins only. Mock CLI only. No raw logs or automatic approval.
