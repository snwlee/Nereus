import { describe, it, expect } from "vitest";
import { protectedLocation, commandViolation, inputViolation } from "../../plugins/nereus-rea/lib/protect.mjs";

const ctx = { cwd: "/p", pluginRoot: "/plug/nereus-rea", userConfig: "/u/cfg/config.json", home: "/h" };
describe("보호 위치", () => {
  it("분류", () => {
    expect(protectedLocation("/p/.nereus/rea/authorization.json", ctx)?.why).toBe("record");
    expect(protectedLocation("/p/.nereus/rea/out/x.json", ctx)).toBe(null);
    expect(protectedLocation("/p/.nereus/rea/parity.json", ctx)).toBe(null);
    expect(protectedLocation("/p/.nereus/evidence.json", ctx)).toBe(null);
    expect(protectedLocation("/p/.nereus", ctx)?.kind).toBe("dir");
    expect(protectedLocation("/u/cfg", ctx)?.why).toBe("config");
    expect(protectedLocation("/h/.claude/settings.local.json", ctx)?.why).toBe("settings");
    expect(protectedLocation("/h/.claude/projects/x.md", ctx)).toBe(null);
    expect(protectedLocation("/plug/nereus-rea/lib/a.mjs", ctx)?.why).toBe("plugin");
  });
});
describe("명령", () => {
  it("읽기 허용 목록은 통과, 그 밖은 차단", () => {
    expect(commandViolation("sha256sum .nereus/rea/authorization.json", ctx)).toBe(null);
    expect(commandViolation("git diff -- .nereus/rea", ctx)).toBe(null);
    expect(commandViolation("find .nereus/rea -name '*.json'", ctx)).toBe(null);
    expect(commandViolation("find .nereus/rea -delete", ctx)).toMatch(/사람만/);
    expect(commandViolation("tar -tf b.tar -C .nereus/rea", ctx)).toBe(null);
    expect(commandViolation("touch .nereus/rea/authorization.json", ctx)).toMatch(/사람만/);
    expect(commandViolation("cp $HOME/x $CLAUDE_PLUGIN_ROOT/lib/a.mjs", ctx)).toMatch(/플러그인/);
    expect(commandViolation("cp /x $NEREUS_HOME/config.json", ctx)).toMatch(/게이트 설정/);
  });
  it("cli 는 읽기 하위 명령만", () => {
    expect(commandViolation("node /plug/nereus-rea/lib/cli.mjs parity verdict", ctx)).toBe(null);
    expect(commandViolation("node /plug/nereus-rea/lib/cli.mjs node", ctx)).toBe(null);
    expect(commandViolation("node lib/cli.mjs parity sign --by me", ctx)).toMatch(/사람만/);
  });
});
describe("MCP 입력", () => {
  it("깊은 문자열의 보호 위치", () => {
    expect(inputViolation({ a: [{ b: "/p/.nereus/rea/authorization.json" }] }, ctx)).toMatch(/사람만/);
    expect(inputViolation({ a: "/p/src/x.ts", n: 3 }, ctx)).toBe(null);
  });
});
