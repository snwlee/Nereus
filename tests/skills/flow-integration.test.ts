import { expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { lintTasks } from "../../plugins/nereus/skills/spec/scripts/lint-tasks.mjs";

import { registeredFlowCases } from "../../plugins/nereus/skills/e2e/scripts/flow-cases.mjs";

const skills = path.resolve("plugins/nereus/skills");
const app = `
export function draftApp(fault) {
  const routes = new Map(), rows = new Map(), requests = [];
  const app = { post: (path, handler) => routes.set("POST " + path, handler) };
  app.post("/drafts", id => rows.set(id, "draft"));
  app.post("/other", () => { throw Error("unselected"); });
  let pending, offline = false, mounted = true, view = [];
  function release() {
    for (const commit of requests.splice(0)) commit();
    if (mounted) { pending = undefined; view = [...rows.values()]; }
  }
  return {
    submit(route) {
      if (pending && fault !== "double") return;
      pending = () => routes.get(route)(rows.size + 1);
      if (!offline) requests.push(pending);
    },
    pending() { if (requests.length !== 1) throw Error("no request"); },
    leave() { mounted = false; if (fault === "cancel") requests.length = 0; },
    returnToFlow() { mounted = true; release(); },
    stop() { mounted = false; view = []; },
    restart() { mounted = true; if (fault === "replay") requests.push(pending); release(); },
    offline() { offline = true; },
    queued() { if (!pending || requests.length) throw Error("not queued"); },
    online() { offline = false; if (fault !== "drop") requests.push(pending); },
    release, read: () => view, cleanup() { rows.clear(); requests.length = 0; }
  };
}
`;

const suite = `
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { draftApp } from "./app.mjs";
import { registeredFlowCases } from "./flow-cases.mjs";
const tasks = fs.readFileSync("tasks.md", "utf8");
const faults = { "rapid-submit": "double", leave: "cancel", restart: "replay", reconnect: "drop" };
for (const c of registeredFlowCases(tasks, "POST /drafts", Object.keys(faults))) {
  test(c.name, async () => {
    const app = draftApp(process.argv[2] === "broken" && faults[c.risk]);
    await c.run({ ...app, submit: () => app.submit(c.flow), verify() {
      assert.deepEqual(app.read(), ["draft"]);
    } });
  });
}
`;

it("runs only registered flows and reports a passing regression that masks four faults", () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "nereus-flow-"));
  try {
    const write = (file: string, body: string) => fs.writeFileSync(path.join(cwd, file), body);
    const git = (...args: string[]) => execFileSync("git", args, { cwd });
    const discover = (...args: string[]) => JSON.parse(execFileSync(process.execPath,
      [path.join(skills, "spec/scripts/discover-flows.mjs"), cwd, ...args], { cwd, encoding: "utf8" }));
    write(".gitignore", ".nereus/\n");
    write("app.mjs", app);
    write("tasks.md", "# Tasks\n");
    write("draft.spec.mjs", suite);
    fs.copyFileSync(path.join(skills, "e2e/scripts/flow-cases.mjs"), path.join(cwd, "flow-cases.mjs"));
    const { candidates } = discover();
    expect(candidates.map(c => c.id)).toEqual(["POST /drafts", "POST /other"]);
    expect(discover("--select", candidates[0].id, "--tasks", "tasks.md", "--steps", "Save draft",
      "--expect", "One draft").added).toBe(true);
    const tasks = fs.readFileSync(path.join(cwd, "tasks.md"), "utf8");
    expect(lintTasks(tasks).pass).toBe(true);
    expect(tasks).not.toContain("/other");
    git("init", "-q");
    git("add", ".");
    git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "baseline");
    checkRegression(cwd);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}, 20000);

function checkRegression(cwd: string) {
  const run = (mode: string) => cli(cwd, "build/scripts/run-tests.mjs", "--cmd", "node draft.spec.mjs " + mode);
  const gate = () => cli(cwd, "finish/scripts/gate.mjs");
  const good = run("fixed");
  expect(good.status, good.stdout + good.stderr).toBe(0);
  expect(gate().stdout).toContain("판정: 통과");
  const broken = run("broken");
  expect(broken.status).toBe(1);
  for (const risk of ["rapid-submit", "leave", "restart", "reconnect"]) {
    expect(good.stdout).toContain("POST /drafts / " + risk);
    expect(broken.stdout).toMatch(new RegExp("(?:not ok|✖).*POST /drafts / " + risk));
  }
  expect(broken.stdout).toMatch(/(?:^ok|✔).*POST \/drafts \/ normal/m);
  expect(gate().status).toBe(1);
  fs.writeFileSync(path.join(cwd, "draft.spec.mjs"), suite.replace('assert.deepEqual(app.read(), ["draft"])', "assert.ok(app.read())"));
  expect(gate().stdout).toContain("STALE");
  expect(run("broken").status).toBe(0);
  const report = gate();
  expect(report.status).toBe(0);
  for (const part of ["FRESH", "별도 리뷰", "draft.spec.mjs", "검증 완화", "assert.deepEqual", "assert.ok"]) {
    expect(report.stdout).toContain(part);
  }
}

function cli(cwd: string, script: string, ...args: string[]) {
  return spawnSync(process.execPath, [path.join(skills, script), ...args], { cwd, encoding: "utf8" });
}

it("rejects an unselected, completed or example task", () => {
  const title = "- [ ] E2E POST /drafts [flow]";
  for (const text of [title.replace("/drafts", "/other"), title.replace("[ ]", "[x]"),
    ["```", title, "```"].join("\n")]) {
    expect(() => registeredFlowCases(text, "POST /drafts", [])).toThrow("Missing open");
  }
});
