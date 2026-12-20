// Read source as data only. A test reference never constitutes execution evidence.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { lintTasks } from "./lint-tasks.mjs";

const ignored = new Set(["node_modules", "dist", "build", "coverage", "target", "vendor", "out"]);
function* files(root, dir = "") {
  for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (item.name.startsWith(".") || ignored.has(item.name)) continue;
    const file = dir ? dir + "/" + item.name : item.name;
    if (item.isDirectory()) yield* files(root, file);
    else if (item.isFile() && /\.(?:[cm]?[jt]sx?|dart|java|kt|py)$/.test(file)) yield file;
  }
}

// One literal declaration per match. Keep HTTP methods distinct on shared paths.
const route = /(?:\b(?:app|router|server)\.(get|post|put|patch|delete)\s*\(\s*|@(Get|Post|Put|Patch|Delete)Mapping\(\s*(?:value\s*=\s*)?|\bpath\s*[:=]\s*|\b(?:initialRoute|homeRoute)\s*:\s*|^\s*(?=["']\/)(?=["'][^"']+["']\s*:))["'](\/[\w/:.{}-]*)["']/gi;
function discover(root) {
  const entries = [], routes = new Map(), references = new Map();
  for (const file of [...files(root)].sort()) {
    const full = path.join(root, file);
    if (fs.statSync(full).size > 1024 * 1024) continue;
    const test = /(?:^|\/)(?:__tests__|tests?|e2e|integration_test|cypress|spec)\/|(?:[._](?:test|spec|cy)|Test)\.|(?:^|\/)test_/i.test(file);
    const entry = /(?:^|\/)(?:main|index|app|server|[^/]+Application)\./i.test(file);
    if (!test && entry) entries.push(file + ":1");
    const lines = fs.readFileSync(full, "utf8").split("\n");
    for (const [i, line] of lines.entries()) {
      if (/^\s*(?:\/\/|#|\*)/.test(line)) continue;
      const at = file + ":" + (i + 1);
      if (test) {
        for (const m of line.matchAll(/(?:\b(get|post|put|patch|delete)\s*\(\s*)?["'](\/[^"'\s?#]*)["'?#]/gi)) {
          const key = (m[1]?.toUpperCase() ?? "*") + " " + m[2];
          if (!references.has(key)) references.set(key, new Set());
          references.get(key).add(at);
        }
        continue;
      }
      for (const m of line.matchAll(route)) {
        const id = (m[1] ?? m[2] ?? "UI").toUpperCase() + " " + m[3];
        if (!routes.has(id)) routes.set(id, new Set());
        routes.get(id).add(at);
      }
    }
  }
  const candidates = [...routes].map(([id, sources]) => {
    const tests = [...new Set([...(references.get(id) ?? []), ...(references.get("* " + id.split(" ")[1]) ?? [])])];
    return { id, sources: [...sources], tests, gaps: tests.length ? [] : ["no-test-reference"] };
  });
  return { entries, candidates };
}

function register(root, candidate, { tasks, steps, expect }) {
  if (!candidate || !steps?.trim() || !expect?.trim()) throw Error("Select a known id and supply --steps and --expect");
  const file = path.resolve(root, tasks);
  if (!/^(tasks|TASKS)\.md$/.test(path.basename(file)) || !file.startsWith(root + path.sep)
      || fs.realpathSync(file) !== file || !fs.statSync(file).isFile()) throw Error("Expected existing project tasks.md");
  const old = fs.readFileSync(file, "utf8");
  const { id, sources, tests } = candidate;
  const locations = [...sources, ...tests].join(", ");
  for (const value of [locations, steps, expect]) {
    if (/[\x00-\x1f`]|\[(?:flow|wave:)/i.test(value)) throw Error("Unsafe task text");
  }
  const lines = old.split(/(?<=\n)/);
  let fenced = false, offset = 0, insert = old.length;
  const nl = old.includes("\r\n") ? "\r\n" : "\n";
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (!fenced && /^-\s*\[[ xX]\]/.test(line) && /\[\s*flow\s*\]/i.test(line)
        && (" " + line.replace(/\[\s*flow\s*\]/ig, " ") + " ").includes(" " + id + " ")) return false;
    if (!fenced && /^#{1,6}\s+Global Constraints\b/i.test(line)) insert = Math.min(insert, offset);
    offset += raw.length;
  }
  const block = [
    "- [ ] E2E " + id + " [flow]",
    "  - Files: " + locations,
    "  - Interfaces: " + id,
    "  - Steps: Run: " + steps + " · Expected: " + expect,
    "  - Grade: 중 — 사용자 흐름 검증",
    "  - Done when: " + expect + " · nereus:e2e 실행 증거 기록",
    "", "",
  ].join(nl);
  if (!lintTasks(block).pass) throw Error("Generated task failed lint");
  const prefix = old.slice(0, insert);
  fs.writeFileSync(file, prefix + (prefix && !prefix.endsWith("\n") ? nl : "") + block + old.slice(insert));
  return true;
}

try {
  const options = Object.fromEntries(["tasks", "select", "steps", "expect"].map(k => [k, { type: "string" }]));
  const { values, positionals } = parseArgs({ options, allowPositionals: true });
  if (positionals.length !== 1) throw Error("Provide one project root");
  const root = fs.realpathSync(positionals[0]);
  const report = discover(root);
  if (Object.keys(values).length) {
    report.added = register(root, report.candidates.find(c => c.id === values.select), values);
  }
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
