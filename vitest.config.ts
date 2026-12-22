import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // 실행한 사람의 Claude 프로필(CLAUDE_CONFIG_DIR)이 테스트로 새지 않게 비운다.
    env: { CLAUDE_CONFIG_DIR: "" },
    // node 자식 프로세스를 띄우는 테스트가 많아 부하가 걸리면 기본 5초를 넘긴다.
    testTimeout: 20_000,
    setupFiles: ["tests/guard/setup.ts"], // 테스트가 실제 ssh 를 쓰지 못하게 한다
    coverage: {
      provider: "v8",
      include: ["plugins/**/*.mjs"],
      thresholds: { lines: 80, functions: 80 },
    },
  },
});
