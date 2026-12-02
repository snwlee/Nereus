import { describe, expect, it, vi } from "vitest";
import {
  redactSecrets, secretPaths, classifyFailure, runCross, runWithFallback, logLine,
} from "../../plugins/nereus/skills/goldfish/scripts/cross-reviewer.mjs";
import {
  planBackends, resolveBackends,
} from "../../plugins/nereus/skills/goldfish/scripts/reviewer-backends.mjs";

const ok = (stdout = "[]") => ({ ok: true, status: 0, stdout, stderr: "" });
const fail = (stderr: string, status: number | null = 1) => ({ ok: false, status, stdout: "", stderr });
const present = () => true;

describe("비밀값 보호", () => {
  it("프롬프트의 키·토큰·비밀번호 값을 지운다", () => {
    const out = redactSecrets("key sk-abcdefghijklmnopqrstuv and password=hunter22x and ghp_abcdefghijklmnopqrstuvwx");
    expect(out).not.toMatch(/sk-abcdef|hunter22x|ghp_abcdef/);
    expect(out).toMatch(/password=\[REDACTED\]/);
  });

  it("비밀 파일 경로를 지목한 프롬프트는 교차 실행처로 보내지 않는다", () => {
    expect(secretPaths("Target: /repo/.env.local lines 1-5")).toEqual(["/repo/.env.local"]);
    const invoke = vi.fn();
    const r = runCross("agy", "Review /repo/.env", { invoke, exists: present });
    expect(r).toMatchObject({ ok: false, reason: "secret-path" });
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("실패 분류", () => {
  it.each([
    [{ stderr: "not found: agy" }, "missing"],
    [{ stderr: "ERROR: You've hit your usage limit." }, "limit"],
    [{ stderr: "Quota exceeded 429" }, "limit"],
    [{ stderr: "Please sign in to continue" }, "login"],
    [{ stderr: "Error: spawnSync ETIMEDOUT", status: null }, "timeout"],
    [{ stderr: "boom" }, "error"],
  ])("%j → %s", (r, reason) => {
    expect(classifyFailure({ stdout: "", status: 1, ...r })).toBe(reason);
  });
});

describe("runCross", () => {
  it("codex 는 stdin 으로 읽기 전용 샌드박스에서 돈다", () => {
    const invoke = vi.fn(() => ok("review"));
    const r = runCross("codex", "Review A.md", { invoke, exists: present });
    expect(r).toEqual({ ok: true, output: "review" });
    expect(invoke).toHaveBeenCalledExactlyOnceWith(
      "codex", ["exec", "--sandbox", "read-only", "--skip-git-repo-check", "-"], { input: "Review A.md", timeoutMs: 300_000 },
    );
  });

  it("agy 는 plan 모드 headless 로 돈다 — 쓰기 모드와 권한 우회를 쓰지 않는다", () => {
    const invoke = vi.fn(() => ok("review"));
    runCross("agy", "Review A.md", { invoke, exists: present });
    const [cmd, args] = invoke.mock.calls[0] as unknown as [string, string[]];
    expect(cmd).toBe("agy");
    expect(args).toContain("plan");
    expect(args.join(" ")).not.toMatch(/dangerously|accept-edits/);
    expect(args.some((a) => a.startsWith("--print=Review A.md"))).toBe(true);
  });

  it("CLI 가 없으면 실행하지 않고 missing 이다", () => {
    const invoke = vi.fn();
    expect(runCross("agy", "x", { invoke, exists: () => false })).toMatchObject({ ok: false, reason: "missing" });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("한도·로그인·시간 초과·빈 응답을 사유로 돌려준다", () => {
    expect(runCross("codex", "x", { invoke: () => fail("You've hit your usage limit"), exists: present })).toMatchObject({ reason: "limit" });
    expect(runCross("agy", "x", { invoke: () => fail("please sign in"), exists: present })).toMatchObject({ reason: "login" });
    expect(runCross("agy", "x", { invoke: () => fail("ETIMEDOUT", null), exists: present })).toMatchObject({ reason: "timeout" });
    expect(runCross("agy", "x", { invoke: () => ok("  "), exists: present })).toMatchObject({ reason: "error" });
  });

  it("실패 사유 상세에도 비밀값이 남지 않는다", () => {
    const r = runCross("agy", "x", { invoke: () => fail("token=abcdefgh12345 rejected"), exists: present });
    expect(JSON.stringify(r)).not.toContain("abcdefgh12345");
  });
});

describe("runWithFallback", () => {
  it("claude 요청은 그대로 claude 다(호출자가 Agent 로 돈다)", () => {
    const r = runWithFallback("claude", "x");
    expect(r).toMatchObject({ used: "claude", requested: "claude", fallback: true });
  });

  it("교차 성공이면 그 출력을 쓰고 대체하지 않는다", () => {
    const r = runWithFallback("codex", "Review A.md", { invoke: () => ok("cross"), exists: present });
    expect(r).toMatchObject({ used: "codex", output: "cross", record: { requested: "codex", used: "codex" } });
  });

  it.each([
    ["없음", () => ({ exists: () => false }), "missing"],
    ["한도", () => ({ invoke: () => fail("usage limit reached"), exists: present }), "limit"],
  ])("교차 %s 이면 claude 로 대체하고 사유를 남긴다 (claude 러너 포함)", (_n, mk, reason) => {
    const claudeRun = vi.fn(() => ok("claude-out"));
    const r = runWithFallback("agy", "Review A.md", { ...(mk() as object), claudeModel: "sonnet", claudeRun });
    expect(r).toMatchObject({ used: "claude", requested: "agy", output: "claude-out", record: { reason } });
    expect(claudeRun).toHaveBeenCalledTimes(1);
  });

  it("claude 러너를 주지 않으면 fallback 표시만 하고 사유를 돌려준다", () => {
    const r = runWithFallback("codex", "x", { invoke: () => fail("sign in"), exists: present });
    expect(r).toMatchObject({ fallback: true, requested: "codex", record: { reason: "login" } });
  });

  it("기록 한 줄은 JSON 이고 시각이 붙는다", () => {
    const line = logLine({ requested: "agy", used: "claude", reason: "limit" }, new Date("2026-12-03T00:00:00Z"));
    expect(JSON.parse(line)).toEqual({ at: "2026-12-03T00:00:00.000Z", requested: "agy", used: "claude", reason: "limit" });
  });
});

describe("설정 → 리뷰어별 실행처", () => {
  it("기본은 전부 claude 다", () => {
    expect(resolveBackends({}, ["a", "b"])).toEqual({ a: "claude", b: "claude" });
  });

  it("reviewerBackend 는 전체를 바꾼다", () => {
    expect(resolveBackends({ reviewerBackend: "codex" }, ["a", "b"])).toEqual({ a: "codex", b: "codex" });
  });

  it("crossModel 은 리뷰어 1명만 다른 계열로 돌린다 (crossReviewer 로 지정, 없으면 마지막)", () => {
    expect(resolveBackends({ crossModel: "agy" }, ["codebase_details", "design_critic"])).toEqual({ codebase_details: "claude", design_critic: "agy" });
    expect(resolveBackends({ crossModel: "agy", crossReviewer: "codebase_details" }, ["codebase_details", "design_critic"])).toEqual({ codebase_details: "agy", design_critic: "claude" });
    expect(resolveBackends({ crossModel: "codex" }, ["x", "y", "z"])).toEqual({ x: "claude", y: "claude", z: "codex" });
  });

  it("모르는 값은 claude 로 읽는다 — 조용히 리뷰를 끄지 않는다", () => {
    expect(resolveBackends({ reviewerBackend: "gpt", crossModel: "nope" }, ["a"])).toEqual({ a: "claude" });
  });

  it("planBackends 는 CLI 가 없으면 계획 단계에서 claude 로 내리고 사유를 적는다", () => {
    const p = planBackends({ crossModel: "agy" }, ["a", "b"], (bin: string) => bin !== "agy");
    expect(p.backends).toEqual({ a: "claude", b: "claude" });
    expect(p.fallbacks).toEqual([{ reviewer: "b", requested: "agy", used: "claude", reason: "missing" }]);
  });
});

import { planReview } from "../../plugins/nereus/skills/goldfish/scripts/goldfish.mjs";
import { reviewOutput } from "../../plugins/nereus/skills/review/scripts/review.mjs";
import { DEFAULTS } from "../../plugins/nereus/hooks/scripts/lib/config.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("계획 출력에 실행처가 실린다", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xr-"));
  const doc = path.join(dir, "spec.md");
  fs.writeFileSync(doc, "# Spec\n\nFeature text.\n");

  it("기본 설정은 claude 이고 설정 키가 기본값에 있다", () => {
    expect(DEFAULTS.reviewerBackend).toBe("claude");
    expect(DEFAULTS.crossModel).toBeNull();
    const plan = planReview(doc, { cwd: dir, mode: "feature" });
    const all = plan.stages.flatMap((s: any) => s.reviewers.map((r: any) => r.backend));
    expect(new Set(all)).toEqual(new Set(["claude"]));
    expect(plan.crossFallbacks).toBeUndefined();
  });

  it("crossModel 은 단계마다 리뷰어 1명만 바꾸고, CLI 가 없으면 claude 로 내린 사유를 싣는다", () => {
    const plan = planReview(doc, { cwd: dir, mode: "feature", config: { crossModel: "agy" }, exists: () => true });
    for (const s of plan.stages as any[]) {
      expect(s.reviewers.filter((r: any) => r.backend === "agy")).toHaveLength(1);
    }
    const down = planReview(doc, { cwd: dir, mode: "feature", config: { crossModel: "agy" }, exists: () => false });
    expect((down.stages as any[]).every((s) => s.reviewers.every((r: any) => r.backend === "claude"))).toBe(true);
    expect((down.crossFallbacks as any[])[0]).toMatchObject({ requested: "agy", used: "claude", reason: "missing" });
  });

  it("review 계획: EGM 페르소나 중 1명만 교차 실행처로 돈다", () => {
    const out: any = reviewOutput({ mode: "egm", runners: { ocr: true, egm: true, codex: false, skipped: [] }, config: { crossModel: "codex" }, exists: () => true });
    expect(Object.values(out.egmBackends).filter((b) => b === "codex")).toHaveLength(1);
    expect(out.crossRunner).toMatch(/cross-reviewer\.mjs$/);
    const base: any = reviewOutput({ mode: "egm", runners: { ocr: true, egm: true, codex: false, skipped: [] } });
    expect(Object.values(base.egmBackends)).toEqual(["claude", "claude"]);
  });
});
