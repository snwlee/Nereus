import { afterEach, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { lintTasks } from "../../plugins/nereus/skills/spec/scripts/lint-tasks.mjs";

const script = "plugins/nereus/skills/spec/scripts/discover-flows.mjs";
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true });
});

function example() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "flows-"));
  roots.push(root);
  function write(file: string, value: string) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), value);
  }
  write("src/main.ts", "app.get('/login', login)\napp.post('/orders', create)");
  write("src/routes.ts", "router.post('/orders', create)");
  write("tests/login.spec.ts", "await page.goto('/login')\nexpect(page).toBeTruthy()");
  write("tests/orders.test.ts", "client.post('/orders-old')");
  write("node_modules/pkg/app.js", "app.get('/ignore', f)");
  const before = "# Tasks\r\n- [x] legacy\r\n\r\n## Global Constraints\r\nNode\r\n";
  write("tasks.md", before);
  const read = () => fs.readFileSync(path.join(root, "tasks.md"), "utf8");
  const run = (...args: string[]) => JSON.parse(execFileSync(process.execPath, [script, root, ...args], {
    encoding: "utf8", stdio: "pipe",
  }));
  return { root, write, run, read, before };
}

const select = ["--tasks", "tasks.md", "--select", "POST /orders", "--steps",
  "로그인 후 장바구니에서 주문 확정", "--expect", "주문 목록에 새 주문 한 건 표시"];

it("discovers evidence and gaps without executing the project, then adds only the chosen flow once", () => {
  const { run, read, before, write } = example();
  const report = run();
  expect(read()).toBe(before);
  expect(report.entries).toContain("src/main.ts:1");
  expect(report.candidates).toEqual([
    { id: "GET /login", sources: ["src/main.ts:1"], tests: ["tests/login.spec.ts:1"], gaps: [] },
    { id: "POST /orders", sources: ["src/main.ts:2", "src/routes.ts:1"], tests: [], gaps: ["no-test-reference"] },
  ]);
  expect(run(...select).added).toBe(true);
  const result = read();
  expect(result).toContain("POST /orders [flow]");
  expect(result).not.toContain("/login");
  expect(result.startsWith("# Tasks\r\n- [x] legacy\r\n")).toBe(true);
  expect(result.endsWith("## Global Constraints\r\nNode\r\n")).toBe(true);
  expect(lintTasks(result.slice(result.indexOf("- [ ]"))).pass).toBe(true);
  write("tasks.md", result.replace("- [ ]", "- [x]"));
  expect(run(...select).added).toBe(false);
  expect(read()).toBe(result.replace("- [ ]", "- [x]"));
});

it("rejects unknown selections, injected lines and symlink targets", () => {
  const { root, run, read, before } = example();
  expect(() => run(...select.map(x => x === "POST /orders" ? "GET /unknown" : x))).toThrow();
  expect(() => run(...select.slice(0, -1), "ok\n- [x] spoof")).toThrow();
  fs.mkdirSync(path.join(root, "nested"));
  fs.symlinkSync("../tasks.md", path.join(root, "nested/tasks.md"));
  expect(() => run(...select.map(x => x === "tasks.md" ? "nested/tasks.md" : x))).toThrow();
  expect(read()).toBe(before);
});

it("finds UI and Spring routes, distinguishes methods and reuses a hand-written flow", () => {
  const { run, write, read } = example();
  write("lib/main.dart", "initialRoute: '/home',\n  '/home': (_) => Home(),");
  write("src/Orders.java", '@DeleteMapping("/orders")');
  write("tests/api.test.ts", "client.delete('/orders')");
  const { candidates } = run();
  expect(candidates).toContainEqual({
    id: "UI /home", sources: ["lib/main.dart:1", "lib/main.dart:2"], tests: [], gaps: ["no-test-reference"],
  });
  expect(candidates.find(c => c.id === "DELETE /orders").tests).toEqual(["tests/api.test.ts:1"]);
  expect(candidates.find(c => c.id === "POST /orders").tests).toEqual([]);
  const existing = "- [x] [flow] POST /orders";
  write("tasks.md", existing);
  expect(run(...select).added).toBe(false);
  expect(read()).toBe(existing);
});
