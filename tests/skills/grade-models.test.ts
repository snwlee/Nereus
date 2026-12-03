import { describe, it, expect, vi } from "vitest";
import { DEFAULT_GRADE_MODELS, parseGrade, gradeOfTask, resolveTaskModel, validateGrades } from "../../plugins/nereus/skills/spec/scripts/grade-models.mjs";
import { DEFAULTS, mergeConfig } from "../../plugins/nereus/hooks/scripts/lib/config.mjs";

const cfg = DEFAULTS;

describe("grade → model mapping (claude)", () => {
  it("maps 상/중/하 to opus-high / sonnet-medium / haiku-low", () => {
    expect(resolveTaskModel({ grade: "상", agent: "nereus/backend", agentModel: "opus", config: cfg })).toMatchObject({ model: "opus", effort: "high", source: "grade" });
    expect(resolveTaskModel({ grade: "중", agent: "nereus/backend", agentModel: "sonnet", config: cfg })).toMatchObject({ model: "sonnet", effort: "medium", source: "grade" });
    expect(resolveTaskModel({ grade: "하", agent: "nereus/backend", agentModel: "sonnet", config: cfg })).toMatchObject({ model: "haiku", effort: "low", source: "grade" });
  });
  it("codex mapping uses its own models", () => {
    expect(DEFAULT_GRADE_MODELS.codex.상).toEqual({ model: "gpt-6.2-astra", effort: "high" });
    expect(resolveTaskModel({ grade: "중", runtime: "codex", config: cfg })).toMatchObject({ model: "gpt-6.2-sol", effort: "medium" });
    expect(resolveTaskModel({ grade: "하", runtime: "codex", config: cfg })).toMatchObject({ model: "gpt-6-luna", effort: "low" });
  });
});

describe("fallback without a grade", () => {
  it("keeps the agent frontmatter model when grade is missing or invalid", () => {
    for (const grade of [undefined, null, "", "최상", "high"]) {
      expect(resolveTaskModel({ grade, agent: "nereus/backend", agentModel: "sonnet", config: cfg })).toEqual({ model: "sonnet", effort: null, source: "default", warning: null });
    }
  });
  it("is a no-op when grades.enabled is false", () => {
    const c = mergeConfig(DEFAULTS, { grades: { enabled: false } });
    expect(resolveTaskModel({ grade: "하", agentModel: "sonnet", config: c }).source).toBe("default");
  });
});

describe("agent model is a ceiling", () => {
  it("does not raise above the agent model unless allowRaise", () => {
    const r = resolveTaskModel({ grade: "상", agent: "nereus/backend", agentModel: "sonnet", config: cfg });
    expect(r).toMatchObject({ model: "sonnet", source: "capped" });
    const raised = resolveTaskModel({ grade: "상", agent: "nereus/backend", agentModel: "sonnet", config: mergeConfig(DEFAULTS, { grades: { allowRaise: true } }) });
    expect(raised).toMatchObject({ model: "opus", effort: "high", source: "grade" });
  });
  it("never lowers opus-pinned agents", () => {
    for (const agent of ["nereus/security", "nereus/architect", "nereus-game/gameplay-engineer"]) {
      const r = resolveTaskModel({ grade: "하", agent, agentModel: "opus", config: cfg });
      expect(r).toMatchObject({ model: "opus", source: "pinned" });
    }
    expect(resolveTaskModel({ grade: "하", agent: "nereus/security", agentModel: "opus", config: cfg }).effort).toBe("high");
  });
});

describe("config override", () => {
  it("lets the owner replace a mapping entry", () => {
    const c = mergeConfig(DEFAULTS, { grades: { models: { claude: { 하: { model: "sonnet", effort: "low" } } } } });
    expect(resolveTaskModel({ grade: "하", agentModel: "sonnet", config: c })).toMatchObject({ model: "sonnet", effort: "low" });
    expect(resolveTaskModel({ grade: "중", agentModel: "sonnet", config: c })).toMatchObject({ model: "sonnet", effort: "medium" });
  });
  it("ignores malformed overrides", () => {
    const c = mergeConfig(DEFAULTS, { grades: { models: { claude: { 하: "haiku" } } } });
    expect(resolveTaskModel({ grade: "하", agentModel: "sonnet", config: c }).model).toBe("haiku");
  });
});

describe("unsupported runtime", () => {
  it("warns once and keeps the default model", () => {
    const r = resolveTaskModel({ grade: "하", agentModel: "sonnet", runtime: "none", config: cfg });
    expect(r).toMatchObject({ model: "sonnet", source: "default" });
    expect(r.warning).toMatch(/모델 지정/);
  });
});

describe("task grade parsing", () => {
  it("parses grade and reason", () => {
    expect(parseGrade("Grade: 하 — 문구 수정")).toEqual({ grade: "하", reason: "문구 수정" });
    expect(parseGrade("등급: 상 - 보안")).toEqual({ grade: "상", reason: "보안" });
    expect(parseGrade("Grade: 하")).toEqual({ grade: "하", reason: "" });
    expect(parseGrade("Files: x")).toBeNull();
  });
  it("finds the grade under a task header only", () => {
    const md = ["- [ ] T1. a", "  - Grade: 상 — 설계", "  - Files: x", "- [ ] T2. b", "  - Grade: 하 — 문구", "- [ ] T3. c", "  - Files: y"].join("\n");
    expect(gradeOfTask(md, "T1. a")).toBe("상");
    expect(gradeOfTask(md, "T2. b")).toBe("하");
    expect(gradeOfTask(md, "T3. c")).toBeNull();
  });
});

import { claudeArgs, taskModel, runWave, runLoop } from "../../plugins/nereus/skills/baton/scripts/loop-runner.mjs";
import { lintTasks } from "../../plugins/nereus/skills/spec/scripts/lint-tasks.mjs";

const TASKS = ["- [ ] T1. 문구 수정", "  - Files: a", "  - Grade: 하 — 문구", "- [ ] T2. 설계", "  - Files: b", "  - Grade: 상 — 설계", "- [ ] T3. 등급 없음", "  - Files: c"].join("\n");

describe("loop integration", () => {
  it("claudeArgs adds --model/--effort only when given", () => {
    expect(claudeArgs("p", { model: { model: "haiku", effort: "low" } })).toEqual(expect.arrayContaining(["--model", "haiku", "--effort", "low"]));
    expect(claudeArgs("p")).not.toContain("--model");
    expect(claudeArgs("p", { model: null })).not.toContain("--effort");
  });
  it("taskModel resolves a graded task and returns null otherwise", () => {
    const logs: string[] = [];
    const ctx = { readTasks: () => TASKS, config: () => DEFAULTS, log: (m: string) => logs.push(m) };
    expect(taskModel({ text: "T1. 문구 수정" }, ctx)).toEqual({ model: "haiku", effort: "low" });
    expect(logs[0]).toMatch(/등급 하 → model=haiku/);
    expect(taskModel({ text: "T2. 설계" }, ctx)).toEqual({ model: "opus", effort: "high" });
    expect(taskModel({ text: "T3. 등급 없음" }, ctx)).toBeNull();
    expect(taskModel({ text: "T1. 문구 수정" }, { ...ctx, readTasks: () => { throw new Error("x"); } })).toBeNull();
  });
  it("runWave hands the grade model to the runner, nothing for ungraded tasks", async () => {
    const calls: unknown[] = [];
    const runClaude = async (_p: string, _c: string, model: unknown) => { calls.push(model); return { ok: true }; };
    const opts = { root: "/r", paths: { tasks: "t.md" }, goal: "g" };
    const deps = { runClaude, readTasks: () => TASKS, config: () => DEFAULTS };
    await runWave([{ text: "T1. 문구 수정", done: false }], opts, deps);
    await runWave([{ text: "T3. 등급 없음", done: false }], opts, deps);
    expect(calls).toEqual([{ model: "haiku", effort: "low" }, null]);
  });
});

describe("runLoop logs the chosen model", () => {
  it("surfaces the grade line through the loop log", async () => {
    const logs: string[] = [];
    const spy = vi.spyOn(process.stderr, "write").mockImplementation((m: any) => { logs.push(String(m)); return true; });
    let md = TASKS.replace("- [ ] T2", "- [x] T2").replace("- [ ] T3", "- [x] T3");
    const runClaude = async () => { md = md.replace("- [ ] T1", "- [x] T1"); return { ok: true }; };
    await runLoop({ goal: "g", paths: { tasks: "t.md" }, max: 1, cwd: "/r" }, {
      runClaude, readTasks: () => md, config: () => DEFAULTS,
      gitDirty: () => false, commit: () => {}, evaluate: async () => ({ pass: true }), gate: async () => ({ pass: true }),
    });
    spy.mockRestore();
    expect(logs.some((m) => /등급 하 → model=haiku effort=low/.test(m))).toBe(true);
  });
});

describe("lint-tasks Grade line", () => {
  const body = (grade: string) => ["- [ ] T1. a", "  - Files: x", "  - Interfaces: y", grade, "  - Steps:", "    - [ ] s", "  - Done when: ok"].join("\n");
  it("stays optional (old specs pass)", () => { expect(lintTasks(body("")).findings.filter((f: any) => f.category === "grade")).toEqual([]); });
  it("accepts 상/중/하 with a reason", () => { expect(lintTasks(body("  - Grade: 하 — 문구 수정")).findings.filter((f: any) => f.category === "grade")).toEqual([]); });
  it("rejects an unknown grade or a missing reason", () => {
    expect(lintTasks(body("  - Grade: 최상 — x")).findings.some((f: any) => f.category === "grade")).toBe(true);
    expect(lintTasks(body("  - Grade: 하")).findings.some((f: any) => f.category === "grade")).toBe(true);
  });
});

describe("validateGrades", () => {
  it("accepts the defaults and an empty config", () => {
    expect(validateGrades(DEFAULTS.grades)).toEqual([]);
    expect(validateGrades(undefined)).toEqual([]);
  });
  it("names the bad key, its value and why", () => {
    const p = validateGrades({ enabled: "yes", allowRaise: 1, models: { claude: { 하: "haiku", 최상: { model: "opus", effort: "high" } }, gemini: {} } });
    expect(p.join("\n")).toMatch(/grades\.enabled.*"yes".*true\/false/);
    expect(p.join("\n")).toMatch(/grades\.allowRaise.*1/);
    expect(p.join("\n")).toMatch(/grades\.models\.claude\.하.*"haiku".*\{ model, effort \}/);
    expect(p.join("\n")).toMatch(/grades\.models\.claude\.최상.*상·중·하/);
    expect(p.join("\n")).toMatch(/grades\.models\.gemini.*claude\/codex/);
  });
});

describe("taskModel warns instead of swallowing", () => {
  const warn = (ctx: object) => { const logs: string[] = []; const r = taskModel({ text: "T1. 문구 수정" }, { readTasks: () => TASKS, config: () => DEFAULTS, log: (m: string) => logs.push(m), ...ctx }); return { r, logs }; };
  it("one warning line for a malformed grades config, then proceeds with the default mapping", () => {
    const bad = mergeConfig(DEFAULTS, { grades: { models: { claude: { 하: "haiku" } } } });
    const { r, logs } = warn({ config: () => bad });
    expect(r).toEqual({ model: "haiku", effort: "low" });
    const w = logs.filter((m) => /grades 설정/.test(m));
    expect(w).toHaveLength(1);
    expect(w[0]).toMatch(/grades\.models\.claude\.하.*"haiku".*기본 매핑/);
  });
  it("warns with the cause when the tasks file cannot be read", () => {
    const { r, logs } = warn({ readTasks: () => { throw new Error("ENOENT t.md"); } });
    expect(r).toBeNull();
    expect(logs.join("\n")).toMatch(/tasks.*ENOENT t\.md/);
  });
  it("warns when resolving throws", () => {
    const { r, logs } = warn({ config: () => { throw new Error("bad cfg"); } });
    expect(r).toBeNull();
    expect(logs.join("\n")).toMatch(/bad cfg/);
  });
});
