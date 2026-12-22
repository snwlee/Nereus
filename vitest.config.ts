import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/guard/setup.ts"], // 테스트가 실제 ssh 를 쓰지 못하게 한다
    coverage: {
      provider: "v8",
      include: ["plugins/**/*.mjs"],
      thresholds: { lines: 80, functions: 80 },
    },
  },
});
