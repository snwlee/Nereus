import { it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { main, findChrome } from "../../plugins/nereus/skills/design/scripts/page-kind.mjs";
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "pk-"));
const writeJson = (p: string, v: unknown) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v)); };
const homeWith = (enabled: boolean, version = "2.5.1") => {
  const h = tmp();
  writeJson(path.join(h, ".claude/plugins/installed_plugins.json"), { plugins: { "taste-skill@taste-skill": [{ installPath: h, version }] } });
  writeJson(path.join(h, ".claude/settings.json"), { enabledPlugins: { "taste-skill@taste-skill": enabled } });
  return h;
};
const call = (argv: string[], { home = tmp(), cwd = tmp(), env = {} as Record<string, string> } = {}) => {
  const o: string[] = []; const e: string[] = [];
  const code = main({ argv, env, cwd, home, platform: "linux", out: (s: string) => o.push(s), err: (s: string) => e.push(s) });
  return { code, json: o.length ? JSON.parse(o.join("")) : null, err: e.join(""), cwd };
};
const log = (cwd: string) => fs.readFileSync(path.join(cwd, ".nereus/design/builder-log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const ready = { NEREUS_NODE_VERSION: "v24.0.0", NEREUS_CHROME_PATH: "/usr/bin/chromium" };
it("설치 기록 없음 + 기록", () => {
  const r = call(["카페 랜딩"]);
  expect(r.code).toBe(0); expect(r.json).toMatchObject({ kind: "landing", builder: "default" }); expect(r.json.install).toHaveLength(3);
  expect(log(r.cwd)[0]).toMatchObject({ brief: "카페 랜딩", files: [], builder: "default" });
});
it("설치 안내는 프로젝트당 한 번", () => {
  const cwd = tmp(); call(["카페 랜딩"], { cwd }); const r = call(["카페 랜딩"], { cwd });
  expect(r.json.install).toBeUndefined(); expect(r.json.installShown).toBe(true);
});
it("손상된 설치 기록은 미설치", () => {
  const h = tmp(); fs.mkdirSync(path.join(h, ".claude/plugins"), { recursive: true });
  fs.writeFileSync(path.join(h, ".claude/plugins/installed_plugins.json"), "{깨짐");
  expect(call(["카페 랜딩"], { home: h }).json.builder).toBe("default");
});
it("Node 20 호스트", () => {
  const r = call(["카페 랜딩"], { home: homeWith(true), env: { NEREUS_NODE_VERSION: "v20.20.2", NEREUS_CHROME_PATH: "" } });
  expect(r.json.notReady).toEqual(["node<22", "no-chrome"]); expect(r.json.envOverrides).toEqual(["NEREUS_NODE_VERSION", "NEREUS_CHROME_PATH"]);
});
it("실행 가능", () => {
  const r = call(["카페 랜딩"], { home: homeWith(true), env: ready });
  expect(r.json).toMatchObject({ builder: "taste-skill", skill: "taste-skill:design-taste-frontend" }); expect(r.json).not.toHaveProperty("versionNote");
});
it("envOverrides 는 변수가 없으면 키 없음", () => expect(call(["버튼"]).json).not.toHaveProperty("envOverrides"));
it("버전 불명은 versionNote", () => {
  const h = tmp();
  writeJson(path.join(h, ".claude/plugins/installed_plugins.json"), { plugins: { "taste-skill@taste-skill": [{ installPath: h }] } });
  writeJson(path.join(h, ".claude/settings.json"), { enabledPlugins: { "taste-skill@taste-skill": true } });
  expect(call(["카페 랜딩"], { home: h, env: ready }).json.versionNote).toBe("taste-skill 버전을 알 수 없다 — skill-audit 로 다시 점검");
});
it("프로젝트 settings.local 로 켬", () => {
  const cwd = tmp(); writeJson(path.join(cwd, ".claude/settings.local.json"), { enabledPlugins: { "taste-skill@taste-skill": true } });
  const r = call(["카페 랜딩"], { home: homeWith(false), cwd, env: ready });
  expect(r.json).not.toHaveProperty("enable"); expect(r.json.builder).toBe("taste-skill");
});
it("--kind 로 바꿈", () => { const r = call(["대시보드", "--kind", "landing"]); expect(r.json.kind).toBe("landing"); expect(r.json.signals.at(-1)).toBe("kind-override"); });
it("--kind landing 뒤 kind 로 versionNote", () => expect(call(["대시보드", "--kind", "landing"], { home: homeWith(true, "2.6.0"), env: ready }).json.versionNote).toContain("2.6.0"));
it("검사 순서: --kind 가 먼저", () => { const r = call(["x", "--kind", "unknown", "--fallback", ""]); expect(r.code).toBe(2); expect(r.err).toContain("--kind"); });
it("기록의 files 는 파싱된 배열", () => { const r = call(["카페 랜딩", "--files", "a.tsx, b.tsx"]); expect(log(r.cwd)[0].files).toEqual(["a.tsx", "b.tsx"]); });
it("--kind app", () => expect(call(["카페 랜딩", "--kind", "app"], { home: homeWith(true), env: ready }).json.builder).toBe("default"));
it("--files 공백·빈 항목", () => expect(call(["--files", "src/admin/a.tsx, src/landing/b.tsx,"]).json.kind).toBe("app"));
it("잘못된 인자는 2", () => {
  expect(call(["x", "--kind", "unknown"]).code).toBe(2);
  expect(call(["x", "--kind"]).code).toBe(2);
  expect(call(["x", "--nope"]).code).toBe(2);
  expect(call(["x", "--fallback", ""]).code).toBe(2);
});
it("폴백 기록", () => {
  const r = call(["카페 랜딩", "--fallback", "gate.mjs 실행 오류"]);
  expect(r.code).toBe(0); expect(r.json).toBeNull();
  expect(log(r.cwd).at(-1)).toMatchObject({ brief: "카페 랜딩", fallback: "gate.mjs 실행 오류" });
});
it("긴 브리프는 200자", () => { const r = call(["랜".repeat(300)]); expect(log(r.cwd)[0].brief).toHaveLength(200); });
it("기록 실패는 경고만", () => {
  const cwd = tmp(); fs.writeFileSync(path.join(cwd, ".nereus"), "파일");
  const r = call(["카페 랜딩"], { cwd });
  expect(r.code).toBe(0); expect(r.json.builder).toBe("default"); expect(r.err).not.toBe("");
});
it("앱이면 versionNote 없음", () => expect(call(["대시보드"], { home: homeWith(true, "2.6.0"), env: ready }).json).not.toHaveProperty("versionNote"));
it("두 번째 위치 인자는 무시", () => expect(call(["카페 랜딩", "대시보드"]).json.kind).toBe("landing"));
it("손상된 프로젝트 settings 는 빈 맵", () => {
  const cwd = tmp(); fs.mkdirSync(path.join(cwd, ".claude")); fs.writeFileSync(path.join(cwd, ".claude/settings.json"), "[1]");
  expect(call(["카페 랜딩"], { home: homeWith(true), cwd, env: ready }).json.builder).toBe("taste-skill");
});
const homeScoped = (records: object[]) => {
  const h = tmp();
  writeJson(path.join(h, ".claude/plugins/installed_plugins.json"), { plugins: { "taste-skill@taste-skill": records } });
  writeJson(path.join(h, ".claude/settings.json"), { enabledPlugins: { "taste-skill@taste-skill": true } });
  return h;
};
it("다른 프로젝트에만 설치된 project 범위는 미설치", () => {
  const r = call(["카페 랜딩"], { home: homeScoped([{ scope: "project", projectPath: tmp(), version: "2.5.1" }]), env: ready });
  expect(r.json.builder).toBe("default"); expect(r.json.install).toHaveLength(3); expect(r.json).not.toHaveProperty("enable");
});
it("이 프로젝트(하위 폴더 포함)의 project 범위는 설치", () => {
  const root = tmp(); const cwd = path.join(root, "web"); fs.mkdirSync(cwd);
  const r = call(["카페 랜딩"], { home: homeScoped([{ scope: "project", projectPath: "/elsewhere", version: "1.0.0" }, { scope: "project", projectPath: root, version: "2.5.1" }]), cwd, env: ready });
  expect(r.json.builder).toBe("taste-skill"); expect(r.json).not.toHaveProperty("versionNote");
});
it("user 범위는 어디서나 설치", () => {
  expect(call(["카페 랜딩"], { home: homeScoped([{ scope: "user", version: "2.5.1" }]), env: ready }).json.builder).toBe("taste-skill");
});
it("--setup 미설치: 설치 명령, 기록 없음", () => {
  const r = call(["--setup"], { env: ready });
  expect(r.code).toBe(0);
  expect(r.json).toEqual({ taste: { installed: false, enabled: false, version: null }, next: ["nereus:skill-audit 로 Leonxlnx/taste-skill 점검", "claude plugin marketplace add Leonxlnx/taste-skill", "claude plugin install taste-skill@taste-skill --scope project"], envOverrides: ["NEREUS_NODE_VERSION", "NEREUS_CHROME_PATH"] });
  expect(fs.existsSync(path.join(r.cwd, ".nereus"))).toBe(false);
});
it("--setup 비활성·요건 미충족", () => {
  const r = call(["--setup"], { home: homeWith(false), env: { NEREUS_NODE_VERSION: "v20.20.2", NEREUS_CHROME_PATH: "" } });
  expect(r.json.next).toEqual(["claude plugin enable taste-skill@taste-skill --scope project"]);
  expect(r.json.notReady).toEqual(["node<22", "no-chrome"]);
});
it("--setup 준비 완료면 next 없음, 버전 다르면 versionNote", () => {
  expect(call(["--setup"], { home: homeWith(true), env: ready }).json).not.toHaveProperty("next");
  expect(call(["--setup"], { home: homeWith(true, "2.6.0"), env: ready }).json.versionNote).toContain("2.6.0");
});
it("--setup 은 --fallback·--kind 와 함께 쓸 수 없다", () => {
  expect(call(["--setup", "--fallback", "x"]).code).toBe(2);
  expect(call(["--setup", "--kind", "landing"]).code).toBe(2);
});
it("findChrome", () => {
  expect(findChrome({ env: { CHROME_PATH: "/opt/c" }, which: () => null, exists: (p: string) => p === "/opt/c", platform: "linux" })).toBe("/opt/c");
  expect(findChrome({ env: { CHROME_PATH: "/gone" }, which: (n: string) => (n === "chromium" ? "/usr/bin/chromium" : null), exists: () => false, platform: "linux" })).toBe("/usr/bin/chromium");
  expect(findChrome({ env: {}, which: () => null, exists: (p: string) => p.includes("Chromium.app"), platform: "darwin" })).toContain("Chromium.app");
  expect(findChrome({ env: { ProgramFiles: "C:\\PF" }, which: () => null, exists: (p: string) => p.startsWith("C:\\PF"), platform: "win32" })).toBe("C:\\PF\\Google\\Chrome\\Application\\chrome.exe");
  expect(findChrome({ env: {}, which: () => null, exists: (p: string) => p.endsWith("msedge.exe"), platform: "win32" })).toBe("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe");
  expect(findChrome({ env: {}, which: () => null, exists: (p: string) => p.endsWith(".exe"), platform: "linux" })).toBeNull();
});
it("진입부 스모크", () => {
  const cli = path.join(process.cwd(), "plugins/nereus/skills/design/scripts/page-kind.mjs");
  const env = { ...process.env, HOME: tmp(), USERPROFILE: tmp() };
  delete (env as any).NEREUS_NODE_VERSION; delete (env as any).NEREUS_CHROME_PATH; delete (env as any).CHROME_PATH;
  const r = spawnSync(process.execPath, [cli, "카페 랜딩"], { cwd: tmp(), encoding: "utf8", env });
  expect(r.status).toBe(0); expect(JSON.parse(r.stdout).kind).toBe("landing");
});
